import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Marionette, reservePort, withDeadline } from './installed-marionette.mjs';
import { FIXTURE_HOSTS, SYNTHETIC } from './fixtures/installed-pages.mjs';

const require = createRequire(import.meta.url);
const { chromium, firefox } = require('playwright');
export const playwrightVersion = require('playwright/package.json').version;
const NETWORK_PROBE = 'https://app.vaultkeepr.xyz/__installed_extension_network_guard__';

// Evaluated ONLY in a real extension service worker or real extension page.
// The production message listeners, content scripts and background stay intact.
async function seedRealSession(entries) {
  const api = globalThis.browser || globalThis.chrome;
  if (!api?.runtime?.id || !api.storage?.session) throw new Error('Native extension storage.session capability missing');
  await api.storage.session.set({ vaultEntries: entries, vaultLocked: false });
  return { runtimeId: api.runtime.id, stored: await api.storage.session.get(['vaultEntries', 'vaultLocked']) };
}
function assertSeed(value, entries) {
  assert.ok(value?.runtimeId, 'No real installed runtime identifier');
  assert.equal(value.stored?.vaultLocked, false, 'Synthetic session is not unlocked');
  assert.deepEqual(value.stored.vaultEntries, entries, 'Real session seed readback differs');
}
function assertMessage(value, entries) {
  assert.equal(value?.locked, false, 'Production GET_VAULT_ENTRIES did not return an unlocked session');
  assert.deepEqual(value?.entries, entries, 'Production background messaging did not return the exact synthetic entries');
}

// Used only for this loader's unique private profile after a close deadline.
// Exact argv matching and /proc start-time readback prevent broad process kills.
export async function forceCloseOwnedBrowser(profile) {
  assert.ok(path.isAbsolute(profile) && profile !== path.parse(profile).root, 'Cleanup requires an exact private profile path');
  if (process.platform !== 'linux') throw new Error('Forced owned-profile cleanup requires Linux /proc; normal Playwright close remains bounded');
  const readStat = async pid => {
    const text = await fs.readFile(`/proc/${pid}/stat`, 'utf8');
    const fields = text.slice(text.lastIndexOf(')') + 2).trim().split(/\s+/);
    return { pid, state: fields[0], parent: Number(fields[1]), started: fields[19] };
  };
  const processes = (await Promise.all((await fs.readdir('/proc')).filter(value => /^\d+$/.test(value)).map(async value => {
    const pid = Number(value);
    try {
      const args = (await fs.readFile(`/proc/${pid}/cmdline`, 'utf8')).split('\0');
      const owns = args.includes(`--user-data-dir=${profile}`) || args.some((argument, index) => argument === '-profile' && args[index + 1] === profile);
      return { ...await readStat(pid), owns };
    } catch (error) { if (['ENOENT', 'EACCES', 'ESRCH'].includes(error.code)) return null; throw error; }
  }))).filter(Boolean);
  const owned = new Set(processes.filter(item => item.owns && item.pid !== process.pid).map(item => item.pid));
  let previous;
  do {
    previous = owned.size;
    for (const item of processes) if (owned.has(item.parent) && item.pid !== process.pid) owned.add(item.pid);
  } while (previous !== owned.size);
  const selected = processes.filter(item => owned.has(item.pid));
  const live = async item => {
    try { const current = await readStat(item.pid); return current.started === item.started && !['Z', 'X'].includes(current.state); }
    catch (error) { if (['ENOENT', 'ESRCH'].includes(error.code)) return false; throw error; }
  };
  const signaledPids = [];
  for (const item of selected) if (await live(item)) {
    try { process.kill(item.pid, 'SIGTERM'); signaledPids.push(item.pid); }
    catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
  if (signaledPids.length) await new Promise(resolve => setTimeout(resolve, 100));
  for (const item of selected) if (await live(item)) {
    try { process.kill(item.pid, 'SIGKILL'); }
    catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
  if (signaledPids.length) await new Promise(resolve => setTimeout(resolve, 100));
  const remainingLivePids = [];
  for (const item of selected) if (await live(item)) remainingLivePids.push(item.pid);
  assert.equal(remainingLivePids.length, 0, `Owned browser cleanup left live processes: ${remainingLivePids}`);
  return { profile, signaledPids, remainingLivePids };
}

export async function startInstalledBrowser({ name, artifact, manifest, profile, firewall, timeout, setupTimeout = 60_000, cleanupTimeout = 5_000, headed, result }) {
  const entries = Object.values(SYNTHETIC);
  const common = {
    headless: !headed, viewport: { width: 1440, height: 1100 }, timeout: Math.min(setupTimeout, 30_000),
    proxy: { server: firewall.proxy, bypass: '' },
  };
  let context;
  let native;
  let extensionPage;
  let worker;
  let workerErrors;
  let readSession;
  let readMessage;
  const controller = new AbortController();
  result.operations ||= [];
  const op = (operation, action, budget = timeout) => withDeadline(`${name}:${operation}`, budget, action, {
    journal: result.operations, signal: controller.signal, onTimeout: error => controller.abort(error),
  });
  const command = (method, parameters) => op(`native.${method}`, () => native.command(method, parameters));
  const script = (body, args, asynchronous) => op(`native.script.${asynchronous ? 'async' : 'sync'}`, () => native.script(body, args, asynchronous));
  const close = async () => {
    native?.close();
    if (!context) {
      const forced = await withDeadline(`${name}:partial-launch-owned-profile-close`, cleanupTimeout, () => forceCloseOwnedBrowser(profile), { journal: result.operations });
      result.cleanup = { status: forced.signaledPids.length ? 'forced' : 'not-launched', ...forced };
      return;
    }
    try {
      await withDeadline(`${name}:context.close`, cleanupTimeout, () => context.close(), { journal: result.operations });
      result.cleanup = { status: 'passed' };
    } catch (error) {
      const forced = await withDeadline(`${name}:force-owned-profile-close`, cleanupTimeout, () => forceCloseOwnedBrowser(profile), { journal: result.operations });
      result.cleanup = { status: 'forced', cause: error.message, ...forced };
      throw error;
    }
  };
  const acceptContext = async launched => {
    context = launched;
    context.setDefaultTimeout(timeout);
    context.setDefaultNavigationTimeout(timeout);
    result.version = context.browser().version();
    if (controller.signal.aborted) { await close().catch(() => {}); throw controller.signal.reason; }
    return context;
  };
  const setup = async () => {
    if (name === 'chromium') {
      assert.ok(manifest.background?.service_worker, 'Chromium artifact lacks its native MV3 service worker');
      context = await op('browser.launchPersistentContext', () => chromium.launchPersistentContext(profile, {
        ...common, channel: 'chromium',
        args: [
          `--disable-extensions-except=${artifact}`, `--load-extension=${artifact}`,
          '--proxy-bypass-list=<-loopback>', '--disable-background-networking', '--disable-quic',
          '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
          '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        ],
      }).then(acceptContext), common.timeout);
    } else {
      assert.ok(Array.isArray(manifest.background?.scripts) && manifest.background.scripts.length,
        'Firefox artifact lacks native background.scripts; supply EXTENSION_PATH_FIREFOX (do not rewrite a Chromium manifest)');
      const port = await op('native.reservePort', () => reservePort());
      const prefs = {
        'marionette.port': port,
        'network.proxy.type': 1, 'network.proxy.http': '127.0.0.1', 'network.proxy.http_port': firewall.port,
        'network.proxy.ssl': '127.0.0.1', 'network.proxy.ssl_port': firewall.port,
        'network.proxy.share_proxy_settings': true, 'network.proxy.no_proxies_on': '',
        'network.proxy.allow_hijacking_localhost': true, 'network.proxy.failover_direct': false,
        'network.trr.mode': 5, 'network.http.http3.enable': false, 'media.peerconnection.enabled': false,
      };
      context = await op('browser.launchPersistentContext', () => firefox.launchPersistentContext(profile, {
        ...common, args: ['--marionette', '--remote-allow-system-access'], firefoxUserPrefs: prefs,
        // Native Marionette starts before Juggler applies firefoxUserPrefs.
        // Mozilla EnvironmentPrefs uses full preference names, not {port: ...}.
        env: { ...process.env, MOZ_MARIONETTE: '1', MOZ_MARIONETTE_PREF_STATE_ACROSS_RESTARTS: JSON.stringify(prefs) },
      }).then(acceptContext), common.timeout);
      await op('native.connect', async () => {
        native = await Marionette.connect(port, timeout);
        if (controller.signal.aborted) { native.close(); throw controller.signal.reason; }
      });
      const session = await command('WebDriver:NewSession', { acceptInsecureCerts: false, strictFileInteractability: true });
      assert.equal(path.resolve(session.capabilities['moz:profile']), path.resolve(profile), 'Marionette attached to a different profile');
      await command('WebDriver:SetTimeouts', { script: timeout, pageLoad: timeout, implicit: 0 });
      const installed = await command('Addon:Install', { path: artifact, temporary: true, allowPrivateBrowsing: false });
      const id = installed?.value;
      assert.ok(id, 'Native Addon:Install returned no addon ID');
      const expectedId = manifest.browser_specific_settings?.gecko?.id;
      if (expectedId) assert.equal(id, expectedId, 'Native installed addon ID mismatch');
      await command('Marionette:SetContext', { value: 'chrome' });
      const policy = await script(`
        const { ExtensionParent } = ChromeUtils.importESModule('resource://gre/modules/ExtensionParent.sys.mjs');
        const p = WebExtensionPolicy.getByID(arguments[0]);
        const e = ExtensionParent.GlobalManager.getExtension(arguments[0]);
        return p && { id: p.id, origin: p.getURL('').slice(0, -1), active: p.active, backgroundState: e.backgroundState };
      `, [id]);
      assert.equal(policy?.active, true, 'Native Firefox addon is inactive');
      assert.equal(policy.backgroundState, 'running', 'Normal Firefox extension background is not running');
      const origins = [...FIXTURE_HOSTS].map(host => `http://${host}/*`);
      const permissionResult = await script(`
        const [id, origins, done] = arguments;
        const { ExtensionPermissions } = ChromeUtils.importESModule('resource://gre/modules/ExtensionPermissions.sys.mjs');
        ExtensionPermissions.add(id, { permissions: [], origins }).then(() => done({ ok: true }), error => done({ error: String(error) }));
      `, [id, origins], true);
      assert.equal(permissionResult?.ok, true, `Native Firefox fixture host grant failed: ${permissionResult?.error}`);
      result.capabilities.nativeInstall = { method: 'Marionette Addon:Install', temporary: true, id };
      result.capabilities.nativeBackground = { type: 'Firefox MV3 event page', state: policy.backgroundState };
      result.capabilities.hostGrant = { method: 'Gecko ExtensionPermissions.add', origins };
      result.extensionOrigin = policy.origin;
      // Juggler does not reliably navigate moz-extension pages. Marionette's
      // native navigation and extension-page API evaluation do; fixture UI
      // interaction below is still real Playwright mouse/keyboard automation.
      await command('Marionette:SetContext', { value: 'content' });
      const popup = manifest.action?.default_popup || manifest.browser_action?.default_popup;
      assert.ok(popup, 'Firefox artifact has no native extension page for session seeding');
      const extensionURL = `${policy.origin}/${popup}`;
      const windowHandle = (await command('WebDriver:GetWindowHandle')).value;
      assert.ok(windowHandle, 'Native Firefox seed tab has no window handle');
      await command('WebDriver:Navigate', { url: extensionURL });
      const invoke = async (body, args = []) => {
        const value = await script(`
          const done = arguments[arguments.length - 1];
          const w = window.wrappedJSObject || window;
          const api = w.browser || w.chrome;
          (async () => { ${body} })().then(value => done({ value }), error => done({ error: String(error) }));
        `, args, true);
        if (value?.error) throw new Error(`Native Firefox extension-page capability failed: ${value.error}`);
        return value?.value;
      };
      const seed = await invoke(`
        if (!api?.runtime?.id || !api.storage?.session) throw new Error('Native extension storage.session missing');
        await api.storage.session.set({ vaultEntries: arguments[0], vaultLocked: false });
        return { runtimeId: api.runtime.id, stored: await api.storage.session.get(['vaultEntries', 'vaultLocked']) };
      `, [entries]);
      assertSeed(seed, entries);
      assertMessage(await invoke("return await api.runtime.sendMessage({ type: 'GET_VAULT_ENTRIES' });"), entries);
      const networkResult = await invoke(`
        try { const response = await w.fetch(arguments[0]); return { unexpectedlyReached: true, status: response.status }; }
        catch (error) { return { blocked: true, error: String(error) }; }
      `, [NETWORK_PROBE]);
      assert.equal(networkResult.blocked, true, 'Firefox extension egress was not denied');
      result.capabilities.networkProbe = networkResult;
      result.capabilities.sessionSeed = { area: 'real extension storage.session', execution: 'Marionette extension page', ids: entries.map(entry => entry.id), verified: true };
      // Leaving Marionette's tab on moz-extension:// poisons Juggler's actor:
      // tracing.start then waits forever while enabling page instrumentation.
      // Keep that tab on about:blank during tracing and fixture interactions.
      await command('WebDriver:Navigate', { url: 'about:blank' });
      const inNativeExtensionPage = async body => {
        await command('Marionette:SetContext', { value: 'content' });
        await command('WebDriver:SwitchToWindow', { handle: windowHandle });
        await command('WebDriver:Navigate', { url: extensionURL });
        try { return await invoke(body); }
        finally { await command('WebDriver:Navigate', { url: 'about:blank' }); }
      };
      readSession = () => inNativeExtensionPage("return await api.storage.session.get(['vaultEntries', 'vaultLocked']);");
      readMessage = () => inNativeExtensionPage("return await api.runtime.sendMessage({ type: 'GET_VAULT_ENTRIES' });");
      result.capabilities.nativeAutomationTab = { extensionURL, windowHandle, duringFixtureTracing: 'about:blank' };
    }

    result.version = context.browser().version();
    context.setDefaultTimeout(timeout);
    context.setDefaultNavigationTimeout(timeout);
    context.on('console', message => result.console.push({ type: message.type(), text: message.text(), location: message.location() }));
    const observePage = page => {
      page.on('pageerror', error => result.errors.push({ kind: 'uncaught-pageerror', url: page.url(), message: error.message, stack: error.stack }));
      page.on('crash', () => result.errors.push({ kind: 'page-crash', url: page.url() }));
      page.on('requestfailed', request => result.requestFailures.push({ url: request.url(), error: request.failure()?.errorText }));
    };
    for (const page of context.pages()) observePage(page);
    context.on('page', observePage);

    if (name === 'chromium') {
      worker = context.serviceWorkers().find(candidate => candidate.url().startsWith('chrome-extension://')) ||
        await context.waitForEvent('serviceworker', { predicate: candidate => candidate.url().startsWith('chrome-extension://'), timeout });
      const origin = worker.url().split('/').slice(0, 3).join('/');
      result.extensionOrigin = origin;
      result.capabilities.nativeInstall = { method: 'Chromium --load-extension', persistentContext: true, id: origin.split('/')[2] };
      result.capabilities.nativeBackground = { type: 'MV3 service worker', url: worker.url() };
      const initialPage = context.pages()[0] || await op('initial-page.newPage', () => context.newPage());
      workerErrors = await op('worker-errors.newCDPSession', () => context.newCDPSession(initialPage));
      workerErrors.on('ServiceWorker.workerErrorReported', event => result.errors.push({ kind: 'uncaught-service-worker', ...event.errorMessage }));
      await op('worker-errors.ServiceWorker.enable', () => workerErrors.send('ServiceWorker.enable'));
      const popup = manifest.action?.default_popup;
      assert.ok(popup, 'Chromium artifact has no native extension page for production message verification');
      extensionPage = await op('extension-page.newPage', () => context.newPage());
      await op('extension-page.goto', () => extensionPage.goto(`${origin}/${popup}`, { waitUntil: 'domcontentloaded', timeout }));
      assertSeed(await op('native-session-seed.evaluate', () => worker.evaluate(seedRealSession, entries)), entries);
      readSession = () => op('native-session-readback.evaluate', () => worker.evaluate(() => chrome.storage.session.get(['vaultEntries', 'vaultLocked'])));
      readMessage = () => op('production-GET_VAULT_ENTRIES.evaluate', () => extensionPage.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_VAULT_ENTRIES' })));
      assertMessage(await readMessage(), entries);
      result.capabilities.hostGrant = { method: 'Manifest content-script origins (unpacked)', effective: await op('native-host-permissions.evaluate', () => extensionPage.evaluate(() => chrome.permissions.getAll())) };
      const networkResult = await op('native-network-probe.evaluate', () => worker.evaluate(async url => {
        try { const response = await fetch(url); return { unexpectedlyReached: true, status: response.status }; }
        catch (error) { return { blocked: true, error: String(error) }; }
      }, NETWORK_PROBE));
      assert.equal(networkResult.blocked, true, 'Chromium service-worker egress was not denied');
      result.capabilities.networkProbe = networkResult;
      result.capabilities.sessionSeed = { area: 'real extension storage.session', execution: 'real MV3 service worker', ids: entries.map(entry => entry.id), verified: true };
    }
    assert.ok(firewall.requests.some(request => request.method === 'CONNECT' && request.host === 'app.vaultkeepr.xyz:443' && !request.allowed),
      'Required deny proxy capability missing: extension egress probe did not reach the local firewall');
    result.capabilities.productionMessaging = { type: 'GET_VAULT_ENTRIES', ids: entries.map(entry => entry.id), verified: true };
    result.capabilities.networkGuard = { mode: 'deny-by-default browser proxy; no upstream forwarding', verified: true };

    return {
      context, close, readSession,
      async verifyFinalState() {
        assert.deepEqual(await readSession(), { vaultEntries: entries, vaultLocked: false }, 'Synthetic session changed or was lost');
        assertMessage(await readMessage(), entries);
        if (native) {
          await command('Marionette:SetContext', { value: 'chrome' });
          const errors = await script(`
            return Services.console.getMessageArray().filter(message => message.message?.includes(arguments[0])).map(message => {
              let warning = false;
              try { warning = Boolean(message.QueryInterface(Ci.nsIScriptError).flags & Ci.nsIScriptError.warningFlag); } catch {}
              return { kind: warning ? 'native-extension-warning' : 'native-extension-console', message: message.message };
            });
          `, [result.extensionOrigin]);
          result.nativeConsole = errors;
        }
      },
    };
  };
  try {
    return await withDeadline(`${name}:native-setup`, setupTimeout, setup, { journal: result.operations, onTimeout: error => controller.abort(error) });
  } catch (error) {
    await close().catch(closeError => result.errors.push({ kind: 'cleanup-error', message: closeError.message }));
    throw error;
  }
}
