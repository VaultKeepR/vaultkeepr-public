#!/usr/bin/env node
// Black-box installed-extension contracts. Never inject content.js or mock
// chrome.runtime. EXTENSION_PATH must name an already-built unpacked artifact.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createFixtureFirewall } from './installed-network.mjs';
import { startInstalledBrowser, playwrightVersion } from './installed-browser.mjs';
import { withDeadline } from './installed-marionette.mjs';
import { FIXTURE_ORIGIN, FRAME_ORIGIN, SIBLING_ORIGIN, SYNTHETIC, NEIGHBOR } from './fixtures/installed-pages.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../../..');
const DEFAULT_OUTPUT = path.join(process.env.TMPDIR || path.join(os.tmpdir(), 'vk-extension-validation'), 'vk-extension-fix/installed-recovery');
const CASES = [
  ['login-real-click', '/login', loginClick],
  ['active-form-isolation', '/two-forms', formIsolation],
  ['picker-search-preserves-anchor', '/two-forms', pickerSearch],
  ['iframe-login-routing', '/iframe', iframeRouting],
  ['react-controlled-state', '/react-login', reactControlled],
  ['spa-pushstate-popstate', '/spa/login-a', spaNavigation],
];
export const CASE_IDS = CASES.map(([id]) => id);
const describeError = error => ({ name: error.name, message: error.message, stack: error.stack, code: error.code, details: error.details });
const inside = (candidate, root) => candidate === root || candidate.startsWith(`${root}${path.sep}`);
const hash = data => createHash('sha256').update(data).digest('hex');

export function parseOptions(args) {
  let browser = 'chromium';
  let timeout = Number(process.env.INSTALLED_EXTENSION_TIMEOUT_MS || 12_000);
  let caseTimeout = 45_000;
  let setupTimeout = 60_000;
  let cleanupTimeout = 5_000;
  let headed = false;
  const selected = [];
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (argument === '--browser') browser = args[++index];
    else if (argument.startsWith('--browser=')) browser = argument.slice('--browser='.length);
    else if (argument === '--timeout') timeout = Number(args[++index]);
    else if (argument.startsWith('--timeout=')) timeout = Number(argument.slice('--timeout='.length));
    else if (argument === '--case-timeout') caseTimeout = Number(args[++index]);
    else if (argument.startsWith('--case-timeout=')) caseTimeout = Number(argument.slice('--case-timeout='.length));
    else if (argument === '--setup-timeout') setupTimeout = Number(args[++index]);
    else if (argument.startsWith('--setup-timeout=')) setupTimeout = Number(argument.slice('--setup-timeout='.length));
    else if (argument === '--cleanup-timeout') cleanupTimeout = Number(args[++index]);
    else if (argument.startsWith('--cleanup-timeout=')) cleanupTimeout = Number(argument.slice('--cleanup-timeout='.length));
    else if (argument === '--case') selected.push(args[++index]);
    else if (argument.startsWith('--case=')) selected.push(argument.slice('--case='.length));
    else if (argument === '--headed') headed = true;
    else if (argument === '--help') return { help: true };
    else throw new Error(`Unknown installed-extension option: ${argument}`);
  }
  assert.ok(['chromium', 'firefox', 'all'].includes(browser), '--browser must be chromium, firefox or all');
  assert.ok(Number.isInteger(timeout) && timeout >= 1000 && timeout <= 120_000, '--timeout must be an integer from 1000 to 120000 ms');
  for (const [label, value, maximum] of [['case-timeout', caseTimeout, 120_000], ['setup-timeout', setupTimeout, 120_000], ['cleanup-timeout', cleanupTimeout, 30_000]]) {
    assert.ok(Number.isInteger(value) && value >= 1000 && value <= maximum, `--${label} must be an integer from 1000 to ${maximum} ms`);
  }
  for (const id of selected) {
    assert.ok(typeof id === 'string' && id.length > 0, '--case must have a nonempty exact case ID');
    assert.ok(CASE_IDS.includes(id), `Unknown installed-extension case: ${id}; available: ${CASE_IDS.join(', ')}`);
  }
  assert.equal(new Set(selected).size, selected.length, 'Duplicate installed-extension case selection');
  return { browser, browsers: browser === 'all' ? ['chromium', 'firefox'] : [browser], timeout, caseTimeout, setupTimeout, cleanupTimeout, headed, caseIds: selected.length ? selected : [...CASE_IDS] };
}

export async function fingerprintArtifact(artifact) {
  const files = [];
  async function visit(directory, relative = '') {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const rel = path.join(relative, entry.name);
      const full = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Artifact must not contain symbolic links: ${rel}`);
      if (entry.isDirectory()) await visit(full, rel);
      else if (entry.isFile()) {
        const bytes = await fs.readFile(full);
        files.push({ path: rel, bytes: bytes.length, sha256: hash(bytes) });
      }
    }
  }
  await visit(artifact);
  assert.ok(files.length > 0, 'Artifact contains zero files');
  return { sha256: hash(JSON.stringify(files)), fileCount: files.length, files };
}

function perform(record, operation, action, timeoutMs = record.timeout) {
  return withDeadline(`${record.id}:${operation}`, timeoutMs, action, { journal: record.operations, signal: record.controller?.signal });
}
async function inputs(scope, record) {
  return perform(record, 'read-inputs.evaluate', () => scope.evaluate(() => Array.from(document.querySelectorAll('input')).map(field => ({
    id: field.id, name: field.name, type: field.type, value: field.value, form: field.form?.id || null,
  }))));
}
async function pair(scope, prefix, record) {
  return perform(record, `read-pair.${prefix}.evaluate`, () => scope.evaluate(prefix => {
    const username = document.getElementById(`${prefix}-username`);
    const password = document.getElementById(`${prefix}-password`);
    if (!username || !password) throw new Error(`Fixture fields missing for ${prefix}`);
    return { username: username.value, password: password.value };
  }, prefix));
}
const credentials = entry => ({ username: entry.username, password: entry.password });

async function verifyPair(scope, prefix, entry, record) {
  const expected = credentials(entry);
  try {
    await scope.waitForFunction(({ prefix, expected }) => {
      const username = document.getElementById(`${prefix}-username`);
      const password = document.getElementById(`${prefix}-password`);
      const output = document.getElementById(`${prefix}-state`);
      if (!username || !password || !output) return false;
      let state;
      try { state = JSON.parse(output.textContent); } catch { return false; }
      return username.value === expected.username && password.value === expected.password &&
        state.username === expected.username && state.password === expected.password;
    }, { prefix, expected }, { timeout: record.timeout });
  } catch (error) {
    const actual = await pair(scope, prefix, record);
    const state = await scope.locator(`#${prefix}-state`).textContent();
    record.observations.push({ stage: 'fill-timeout', prefix, expected, actual, applicationState: state });
    throw new Error(`Complete credential fill/application state failed for ${prefix}: ${JSON.stringify({ expected, actual, applicationState: state })}`, { cause: error });
  }
  const actual = await pair(scope, prefix, record);
  const state = JSON.parse(await scope.locator(`#${prefix}-state`).textContent());
  assert.deepEqual(actual, expected, 'Partial or inexact DOM fill is not success');
  assert.deepEqual(state, expected, 'Application state did not accept both credentials');
  record.observations.push({ stage: 'verified-fill', prefix, actual, applicationState: state });
}
async function verifySubmission(scope, prefix, entry, record) {
  await scope.locator(`#${prefix}-submit`).click();
  await scope.waitForFunction(({ prefix, expected }) => {
    try {
      const value = JSON.parse(document.getElementById(`${prefix}-submitted`).textContent);
      return value.username === expected.username && value.password === expected.password;
    } catch { return false; }
  }, { prefix, expected: credentials(entry) }, { timeout: record.timeout });
  const submitted = JSON.parse(await scope.locator(`#${prefix}-submitted`).textContent());
  assert.deepEqual(submitted, credentials(entry), 'Submitted application state differs from selected credential');
  record.observations.push({ stage: 'verified-application-submit', prefix, submitted });
}

async function observeTrustedUi(page, record) {
  await perform(record, 'observe-trusted-ui.evaluate', () => page.evaluate(() => {
    window.installedHarnessUiEvents = [];
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'focusin']) {
      document.addEventListener(type, event => {
        const path = event.composedPath();
        const entry = path.find(node => node instanceof Element && node.hasAttribute('data-vk-login-entry'));
        const search = path.find(node => node instanceof Element && node.hasAttribute('data-vk-login-search'));
        if (entry || search) window.installedHarnessUiEvents.push({
          type, trusted: event.isTrusted, entry: Boolean(entry), search: Boolean(search),
          index: entry?.getAttribute('data-vk-index') ?? null,
        });
      }, true);
    }
  }));
}
async function openPicker(page, scope, prefix, record) {
  await perform(record, 'prerequisite-native-content-host', () => scope.locator('[data-vk-isolated-host="1"]').waitFor({ state: 'attached', timeout: record.timeout })); // prerequisite, NEVER the acceptance oracle
  await perform(record, `focus-anchor.${prefix}.click`, () => scope.locator(`#${prefix}-username`).click({ position: { x: 12, y: 16 }, timeout: record.timeout }));
  await perform(record, 'real-picker.waitFor', () => page.locator('[data-vk-login]').waitFor({ state: 'visible', timeout: record.timeout }));
  const rows = page.locator('[data-vk-login-entry]');
  // The picker mounts its root before the background-provided entries (and
  // then their credential text) arrive; read it once settled, not mid-render.
  await perform(record, 'real-picker.entries.waitFor', () => rows.first().waitFor({ state: 'attached', timeout: record.timeout }));
  // The picker may legally close and remount right after an SPA navigation
  // (a spec anchored to a field the route swap removes self-closes; the
  // fresh field's own open remounts it ~100ms later). A single count query
  // can read that gap: poll to the exact value within the same budget
  // instead of racing the remount. The oracle stays exact — two real rows.
  const count = await perform(record, 'real-picker.count', async () => {
    const deadline = Date.now() + record.timeout;
    for (;;) {
      const seen = await rows.count();
      if (seen === 2 || Date.now() > deadline) return seen;
      await page.waitForTimeout(50);
    }
  });
  assert.equal(count, 2, 'Real picker must show both seeded entries (not merely an inert root)');
  record.observations.push({ stage: 'real-picker-visible', entries: count, anchor: `${prefix}-username` });
}
async function clickEntry(page, entry, record) {
  const row = page.locator('[data-vk-login-entry]').filter({ hasText: entry.username });
  // Credential text arrives asynchronously after the picker mounts; read the
  // picker once it has settled instead of mid-render. The oracle itself stays
  // exact: exactly one real row must carry the username.
  await perform(record, 'selected-entry.waitFor', () => row.first().waitFor({ state: 'attached', timeout: record.timeout }));
  // Same remount tolerance as real-picker.count: poll to the exact single
  // match instead of reading the close/remount gap once.
  const matched = await perform(record, 'selected-entry.count', async () => {
    const deadline = Date.now() + record.timeout;
    for (;;) {
      const seen = await row.count();
      if (seen === 1 || Date.now() > deadline) return seen;
      await page.waitForTimeout(50);
    }
  });
  assert.equal(matched, 1, `Selected synthetic username is missing/duplicated in real picker: ${entry.username}`);
  await perform(record, 'selected-entry.trusted-click', () => row.click({ timeout: record.timeout })); // actual mouse hit-testing, mousedown, focus, mouseup, click
  const events = await perform(record, 'read-trusted-ui.evaluate', () => page.evaluate(() => window.installedHarnessUiEvents || []));
  record.observations.push({ stage: 'entry-click-events', id: entry.id, events });
  assert.ok(events.some(event => event.entry && event.type === 'mousedown' && event.trusted), 'No trusted picker mousedown was delivered');
  assert.ok(events.some(event => event.entry && event.type === 'click' && event.trusted), 'No trusted picker click was delivered');
  record.trustedEntryClicks++;
  record.observations.push({ stage: 'real-entry-click', id: entry.id, events });
}
async function verifyUntouched(scope, before, allowedIds, record, label) {
  const others = values => values.filter(field => !allowedIds.includes(field.id));
  const after = await inputs(scope, record);
  assert.deepEqual(others(after), others(before), `Unrelated fields changed in ${label}`);
  const events = await perform(record, 'untouched-events.evaluate', () => scope.evaluate(() => window.fixtureEvents || []));
  assert.equal(events.filter(event => !allowedIds.includes(event.id)).length, 0, `Unrelated form received input/change events in ${label}`);
  record.observations.push({ stage: 'untouched-fields', label, fields: others(after), events });
}

async function loginClick({ page, record }) {
  const before = await inputs(page, record);
  await openPicker(page, page, 'target', record);
  await clickEntry(page, SYNTHETIC.alpha, record);
  await verifyPair(page, 'target', SYNTHETIC.alpha, record);
  await verifyUntouched(page, before, ['target-username', 'target-password'], record, 'login page');
  await verifySubmission(page, 'target', SYNTHETIC.alpha, record);
}
async function formIsolation({ page, record }) {
  const before = await inputs(page, record);
  assert.deepEqual(await pair(page, 'neighbor', record), NEIGHBOR);
  await openPicker(page, page, 'target', record); // target is the SECOND visible form
  await clickEntry(page, SYNTHETIC.alpha, record);
  await verifyPair(page, 'target', SYNTHETIC.alpha, record);
  await verifyUntouched(page, before, ['target-username', 'target-password'], record, 'neighbor-first two-form page');
  await verifySubmission(page, 'target', SYNTHETIC.alpha, record);
}
async function pickerSearch({ page, record }) {
  const before = await inputs(page, record);
  await openPicker(page, page, 'target', record);
  const popup = page.locator('[data-vk-login]');
  await perform(record, 'picker-animation.evaluate', () => popup.evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished.catch(() => {}))); }));
  const rectangleBefore = await perform(record, 'picker-anchor.before', () => popup.boundingBox());
  const anchor = await perform(record, 'target-anchor.boundingBox', () => page.locator('#target-username').boundingBox());
  assert.ok(rectangleBefore && anchor && rectangleBefore.x >= anchor.x - 12 && rectangleBefore.x <= anchor.x + anchor.width,
    'Picker is not horizontally anchored to the selected form');
  const search = page.locator('[data-vk-login-search]');
  await search.click();
  await search.fill(SYNTHETIC.beta.username); // only the extension's search UI, never a fixture credential field
  assert.equal(await search.inputValue(), SYNTHETIC.beta.username, 'Own search input lost its query');
  assert.equal(await perform(record, 'own-search-focus.evaluate', () => search.evaluate(field => field.getRootNode().activeElement === field)), true, 'Own shadow search input did not keep focus');
  // Use native locator traversal: Firefox protects extension-created shadow
  // roots from page JS even though Juggler can locate the real visible rows.
  await perform(record, 'search-second-entry.waitFor-detached', () => page.locator('[data-vk-login-entry]').nth(1).waitFor({ state: 'detached', timeout: record.timeout }));
  assert.equal(await perform(record, 'search-exact-entry-count', () => page.locator('[data-vk-login-entry]').count()), 1, 'Search did not leave exactly one real entry');
  assert.equal(await perform(record, 'own-search-picker.isVisible', () => popup.isVisible()), true, 'Own search focus dismissed the picker');
  const rectangleAfter = await perform(record, 'picker-anchor.after', () => popup.boundingBox());
  assert.ok(rectangleAfter && Math.abs(rectangleAfter.x - rectangleBefore.x) <= 5 && Math.abs(rectangleAfter.y - rectangleBefore.y) <= 5,
    `Own search focus moved/lost the page anchor: ${JSON.stringify({ rectangleBefore, rectangleAfter })}`);
  record.observations.push({ stage: 'own-search-anchor', rectangleBefore, rectangleAfter, anchor });
  await clickEntry(page, SYNTHETIC.beta, record);
  await verifyPair(page, 'target', SYNTHETIC.beta, record);
  await verifyUntouched(page, before, ['target-username', 'target-password'], record, 'search-selected target and neighbor');
  await verifySubmission(page, 'target', SYNTHETIC.beta, record);
}
async function iframeRouting({ page, record }) {
  const frame = await perform(record, 'target-iframe.contentFrame', () => page.locator('#login-frame').elementHandle().then(handle => handle.contentFrame()));
  const sibling = await perform(record, 'sibling-iframe.contentFrame', () => page.locator('#sibling-frame').elementHandle().then(handle => handle.contentFrame()));
  assert.ok(frame && sibling, 'Native iframe capability missing');
  await frame.waitForURL(`${FRAME_ORIGIN}/frame-login`);
  await sibling.waitForURL(`${SIBLING_ORIGIN}/frame-neighbor`);
  await frame.locator('#target-username').waitFor({ state: 'visible' });
  await sibling.locator('#neighbor-username').waitFor({ state: 'visible' });
  const topBefore = await inputs(page, record);
  const frameBefore = await inputs(frame, record);
  const siblingBefore = await inputs(sibling, record);
  await openPicker(page, frame, 'target', record);
  assert.equal(await perform(record, 'child-local-picker.count', () => frame.locator('[data-vk-login]').count()), 0, 'Expected a top-frame picker, not a child-local substitute');
  await clickEntry(page, SYNTHETIC.alpha, record);
  await verifyPair(frame, 'target', SYNTHETIC.alpha, record);
  await verifyUntouched(frame, frameBefore, ['target-username', 'target-password'], record, 'target iframe');
  await verifyUntouched(page, topBefore, [], record, 'top-level unrelated form');
  await verifyUntouched(sibling, siblingBefore, [], record, 'unrelated sibling iframe');
  await verifySubmission(frame, 'target', SYNTHETIC.alpha, record);
}
async function reactControlled({ page, record }) {
  const version = await page.locator('#fixture-react-version').textContent();
  assert.match(version, /^\d+\.\d+\.\d+/, 'The actual React fixture did not mount');
  record.observations.push({ stage: 'real-react-mounted', version });
  await openPicker(page, page, 'target', record);
  await clickEntry(page, SYNTHETIC.beta, record);
  await verifyPair(page, 'target', SYNTHETIC.beta, record);
  await page.locator('#target-rerender').click();
  await page.waitForFunction(() => document.getElementById('target-revision').textContent === '1', undefined, { timeout: record.timeout });
  await verifyPair(page, 'target', SYNTHETIC.beta, record);
  await verifySubmission(page, 'target', SYNTHETIC.beta, record);
}
async function spaNavigation({ page, record }) {
  await page.waitForFunction(() => typeof window.fixtureNavigate === 'function', undefined, { timeout: record.timeout });
  const oldUsername = await page.locator('#old-username').elementHandle();
  const oldPassword = await page.locator('#old-password').elementHandle();
  await openPicker(page, page, 'old', record);
  // Fixture application routing without an outside click: a dismissal listener
  // cannot accidentally stand in for the real history/navigation lifecycle.
  await perform(record, 'native-spa-pushstate.evaluate', () => page.evaluate(() => window.fixtureNavigate('/spa/login-b')));
  await page.waitForURL(`${FIXTURE_ORIGIN}/spa/login-b`);
  await page.locator('#new-username').waitFor({ state: 'visible' });
  await page.locator('[data-vk-login]').waitFor({ state: 'detached' });
  assert.deepEqual(await perform(record, 'old-username-detached.evaluate', () => oldUsername.evaluate(field => ({ connected: field.isConnected, value: field.value }))), { connected: false, value: '' });
  assert.deepEqual(await perform(record, 'old-password-detached.evaluate', () => oldPassword.evaluate(field => ({ connected: field.isConnected, value: field.value }))), { connected: false, value: '' });
  await openPicker(page, page, 'new', record);
  await clickEntry(page, SYNTHETIC.beta, record);
  await verifyPair(page, 'new', SYNTHETIC.beta, record);
  await verifySubmission(page, 'new', SYNTHETIC.beta, record);
  const newUsername = await page.locator('#new-username').elementHandle();
  const newPassword = await page.locator('#new-password').elementHandle();
  await openPicker(page, page, 'new', record);
  await page.goBack({ waitUntil: 'domcontentloaded' }); // real popstate, not dispatchEvent
  await page.locator('#old-username').waitFor({ state: 'visible' });
  await page.locator('[data-vk-login]').waitFor({ state: 'detached' });
  await openPicker(page, page, 'old', record);
  await clickEntry(page, SYNTHETIC.alpha, record);
  await verifyPair(page, 'old', SYNTHETIC.alpha, record);
  assert.deepEqual(await perform(record, 'new-username-detached.evaluate', () => newUsername.evaluate(field => ({ connected: field.isConnected, value: field.value }))), { connected: false, value: SYNTHETIC.beta.username });
  assert.deepEqual(await perform(record, 'new-password-detached.evaluate', () => newPassword.evaluate(field => ({ connected: field.isConnected, value: field.value }))), { connected: false, value: SYNTHETIC.beta.password });
  await verifySubmission(page, 'old', SYNTHETIC.alpha, record);
  record.observations.push({ stage: 'native-spa-navigation-verified', pushState: true, popstate: true, detachedFieldsUntouched: true });
}

async function saveSnapshot(page, file, timeoutMs, journal) {
  const frames = [];
  for (const frame of page.frames()) {
    try {
      frames.push(await withDeadline(`snapshot.evaluate:${frame.url()}`, timeoutMs, () => frame.evaluate(() => {
        const roots = [document];
        const shadowAccessErrors = [];
        for (let index = 0; index < roots.length; index++) for (const node of roots[index].querySelectorAll('*')) {
          try { if (node.shadowRoot) roots.push(node.shadowRoot); }
          catch (error) { shadowAccessErrors.push({ error: String(error) }); }
        }
        return {
          url: location.href, title: document.title, html: document.documentElement.outerHTML,
          shadowAccessErrors,
          shadows: roots.slice(1).map(root => ({ host: root.host.outerHTML, html: root.innerHTML })),
          inputs: [...document.querySelectorAll('input')].map(field => ({ id: field.id, value: field.value, form: field.form?.id || null })),
          outputs: [...document.querySelectorAll('output')].map(output => ({ id: output.id, text: output.textContent })),
          uiEvents: window.installedHarnessUiEvents || [], fixtureEvents: window.fixtureEvents || [],
        };
      }), { journal }));
    } catch (error) { frames.push({ url: frame.url(), error: describeError(error) }); }
  }
  await fs.writeFile(file, JSON.stringify({ complete: !frames.some(frame => frame.error || frame.shadowAccessErrors?.length), frames }, null, 2));
}

async function runBrowser(name, options, runDirectory, firewall) {
  const result = { browser: name, mode: options.headed ? 'headed-persistent-native-extension' : 'headless-persistent-native-extension', capabilities: {}, console: [], errors: [], nativeConsole: [], requestFailures: [], cases: [], operations: [] };
  const directory = path.join(runDirectory, name);
  await fs.mkdir(directory, { recursive: true });
  let runtime;
  let phase = 'setup';
  try {
    const supplied = name === 'firefox' ? (process.env.EXTENSION_PATH_FIREFOX || process.env.EXTENSION_PATH) : process.env.EXTENSION_PATH;
    assert.ok(supplied, `EXTENSION_PATH${name === 'firefox' ? ' / EXTENSION_PATH_FIREFOX' : ''} is required; no source/dist fallback or silent skip`);
    const artifact = await fs.realpath(path.resolve(supplied));
    assert.equal((await fs.stat(artifact)).isDirectory(), true, 'EXTENSION_PATH must be an unpacked artifact directory');
    assert.equal(inside(artifact, REPO), false, 'Installed tests require an artifact outside the repository');
    const manifest = JSON.parse(await fs.readFile(path.join(artifact, 'manifest.json'), 'utf8'));
    assert.equal(manifest.manifest_version, 3, 'A real Manifest V3 artifact is required');
    result.artifact = { path: artifact, version: manifest.version, name: manifest.name, fingerprint: await withDeadline(`${name}:artifact-fingerprint`, options.setupTimeout, () => fingerprintArtifact(artifact), { journal: result.operations }) };
    const requestStart = firewall.requests.length;
    runtime = await startInstalledBrowser({ name, artifact, manifest, profile: path.join(directory, 'profile'), firewall, timeout: options.timeout, setupTimeout: options.setupTimeout, cleanupTimeout: options.cleanupTimeout, headed: options.headed, result });
    result.capabilities.networkRequests = firewall.requests.slice(requestStart);
    await withDeadline(`${name}:tracing.start`, options.timeout, () => runtime.context.tracing.start({ screenshots: true, snapshots: true, sources: false }), { journal: result.operations });
    result.setup = { status: 'passed' };
    phase = 'cases';
    for (const selectedId of options.caseIds) {
      const [id, pathname, test] = CASES.find(([id]) => id === selectedId);
      const record = { id, status: 'running', timeout: options.timeout, caseTimeout: options.caseTimeout, trustedEntryClicks: 0, observations: [], artifacts: {}, operations: [] };
      const controller = new AbortController();
      Object.defineProperty(record, 'controller', { value: controller });
      result.cases.push(record);
      const started = Date.now();
      let page;
      let chunkStarted = false;
      try {
        await withDeadline(`${name}:case:${id}`, options.caseTimeout, async () => {
          await perform(record, 'tracing.startChunk', () => runtime.context.tracing.startChunk({ title: `${name}: ${id}` }));
          chunkStarted = true;
          await perform(record, 'context.newPage', async () => {
            page = await runtime.context.newPage();
            if (controller.signal.aborted) {
              await withDeadline(`${id}:late-page.close`, options.cleanupTimeout, () => page.close()).catch(() => {});
              throw controller.signal.reason;
            }
          });
          await perform(record, 'fixture.goto', () => page.goto(`${FIXTURE_ORIGIN}${pathname}`, { waitUntil: 'load', timeout: record.timeout }));
          await observeTrustedUi(page, record);
          record.behavioralStarted = true;
          await test({ page, record });
          const fatal = result.errors.filter(error => ['uncaught-pageerror', 'uncaught-service-worker', 'page-crash'].includes(error.kind));
          assert.equal(fatal.length, 0, `Uncaught runtime errors are not a passing integration: ${JSON.stringify(fatal)}`);
        }, { journal: record.operations, onTimeout: error => controller.abort(error) });
        record.status = 'passed';
      } catch (error) {
        record.status = 'failed';
        record.error = describeError(error);
        record.bodyDurationMs = Date.now() - started;
        if (page) {
          const snapshot = path.join(directory, `${id}.snapshot.json`);
          await withDeadline(`${id}:snapshot.all-frames`, options.cleanupTimeout, () => saveSnapshot(page, snapshot, Math.min(1000, options.cleanupTimeout), record.operations), { journal: record.operations }).then(() => { record.artifacts.snapshot = snapshot; }).catch(snapshotError => { record.snapshotError = describeError(snapshotError); });
        }
      } finally {
        record.bodyDurationMs ??= Date.now() - started;
        if (page) {
          const screenshot = path.join(directory, `${id}.png`);
          await withDeadline(`${id}:screenshot`, options.cleanupTimeout, () => page.screenshot({ path: screenshot, fullPage: true, timeout: options.cleanupTimeout }), { journal: record.operations }).then(() => { record.artifacts.screenshot = screenshot; }).catch(error => { record.status = 'failed'; record.screenshotError = describeError(error); });
          await withDeadline(`${id}:page.close`, options.cleanupTimeout, () => page.close(), { journal: record.operations }).catch(error => { record.status = 'failed'; result.errors.push({ kind: 'page-cleanup-error', ...describeError(error) }); });
        }
        if (chunkStarted) {
          const trace = path.join(directory, `${id}.trace.zip`);
          await withDeadline(`${id}:tracing.stopChunk`, options.cleanupTimeout, () => runtime.context.tracing.stopChunk({ path: trace }), { journal: record.operations }).then(() => { record.artifacts.trace = trace; }).catch(error => { record.status = 'failed'; record.traceError = describeError(error); });
        }
        record.durationMs = Date.now() - started;
        await fs.writeFile(path.join(directory, 'results.json'), JSON.stringify(result, null, 2));
        console.log(`${name} ${record.status.toUpperCase()} ${id}${record.error ? `: ${record.error.message.split('\n')[0]}` : ''}`);
      }
    }
    phase = 'final-verification';
    await withDeadline(`${name}:tracing.stop`, options.cleanupTimeout, () => runtime.context.tracing.stop(), { journal: result.operations });
    await withDeadline(`${name}:final-session-and-message-readback`, Math.min(options.setupTimeout, options.timeout * 3), () => runtime.verifyFinalState(), { journal: result.operations });
    assert.equal((await withDeadline(`${name}:final-artifact-fingerprint`, options.timeout, () => fingerprintArtifact(artifact), { journal: result.operations })).sha256, result.artifact.fingerprint.sha256, 'Artifact changed during installed tests');
    result.capabilities.finalSessionAndArtifactReadback = { verified: true };
    result.finalVerification = { status: 'passed' };
  } catch (error) {
    if (phase === 'setup') result.setup = { status: 'failed', error: describeError(error) };
    else result.finalVerification = { status: 'failed', phase, error: describeError(error) };
    for (const id of options.caseIds) if (!result.cases.some(record => record.id === id)) result.cases.push({ id, status: 'blocked', trustedEntryClicks: 0, error: { message: `Required installed-extension capability failed during ${phase}; see browser error` } });
  } finally {
    if (runtime) await withDeadline(`${name}:browser.close`, options.cleanupTimeout * 2, () => runtime.close(), { journal: result.operations }).catch(error => result.errors.push({ kind: 'browser-cleanup-error', ...describeError(error) }));
    result.counts = {
      expected: options.caseIds.length, attempted: result.cases.filter(record => ['passed', 'failed'].includes(record.status)).length,
      passed: result.cases.filter(record => record.status === 'passed').length,
      failed: result.cases.filter(record => record.status === 'failed').length,
      blocked: result.cases.filter(record => record.status === 'blocked').length,
      trustedEntryClicks: result.cases.reduce((sum, record) => sum + record.trustedEntryClicks, 0),
    };
    assert.equal(result.cases.length, options.caseIds.length, 'Missing selected installed regression results');
    await fs.writeFile(path.join(directory, 'results.json'), JSON.stringify(result, null, 2));
  }
  return result;
}

export async function main(args = process.argv.slice(2)) {
  let output = path.resolve(process.env.OUTPUT_DIR || DEFAULT_OUTPUT);
  if (inside(output, REPO)) output = DEFAULT_OUTPUT; // emit the configuration failure outside the repo
  await fs.mkdir(output, { recursive: true });
  output = await fs.realpath(output);
  assert.equal(inside(output, REPO), false, 'OUTPUT_DIR resolves inside the repository');
  const runDirectory = path.join(output, `run-${new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')}-${randomUUID().slice(0, 8)}`);
  await fs.mkdir(runDirectory, { recursive: true });
  const report = { schemaVersion: 2, suite: 'installed-extension', evidence: 'native installed packaged extension; synthetic pages and synthetic storage.session only', runDirectory, startedAt: new Date().toISOString(), nodeVersion: process.version, playwrightVersion, browsers: [], operations: [], limitations: ['Unpacked/temporary installation is not a store-signed or user-profile test.', 'HTTP reserved .test fixtures only; no real website, real login, or user vault.', 'Short regression run does not test MV3 idle suspension, browser restart or persistent authentication.'] };
  let firewall;
  let options;
  try {
    options = parseOptions(args);
    if (options.help) {
      console.log('EXTENSION_PATH=<outside-repo artifact dir> [EXTENSION_PATH_FIREFOX=<Firefox artifact dir>] OUTPUT_DIR=<scratch> node tests/e2e/installed-extension.spec.mjs [--browser chromium|firefox|all] [--case <exact ID> (repeatable)] [--timeout 12000] [--case-timeout 45000] [--setup-timeout 60000] [--cleanup-timeout 5000] [--headed]');
      return 0;
    }
    if (process.env.OUTPUT_DIR && inside(path.resolve(process.env.OUTPUT_DIR), REPO)) throw new Error('OUTPUT_DIR must be outside the repository');
    report.options = options;
    report.selection = { available: [...CASE_IDS], selected: options.caseIds, notSelected: CASE_IDS.filter(id => !options.caseIds.includes(id)) };
    try { report.sourceRevision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8', timeout: 5000 }).trim(); } catch { report.sourceRevision = null; }
    firewall = await withDeadline('fixture-firewall.start', options.setupTimeout, () => createFixtureFirewall({ timeout: options.setupTimeout, cleanupTimeout: options.cleanupTimeout, journal: report.operations }), { journal: report.operations });
    report.fixtures = { reactVersion: firewall.reactVersion, reactDOMVersion: firewall.reactDOMVersion, reactBundleSha256: hash(firewall.bundle), origin: FIXTURE_ORIGIN, frameOrigin: FRAME_ORIGIN, siblingOrigin: SIBLING_ORIGIN };
    for (const name of options.browsers) report.browsers.push(await runBrowser(name, options, runDirectory, firewall));
  } catch (error) {
    report.configurationError = describeError(error);
  } finally {
    if (firewall) {
      report.network = { policy: 'no upstream forwarding; all non-fixture HTTP/HTTPS/websocket egress denied', requests: firewall.requests };
      await withDeadline('fixture-firewall.close', options?.cleanupTimeout || 5000, () => firewall.close(), { journal: report.operations }).catch(error => { report.firewallCleanupError = describeError(error); });
    }
  }
  report.finishedAt = new Date().toISOString();
  const cases = report.browsers.flatMap(browser => browser.cases);
  report.counts = {
    expected: (options?.browsers?.length || 0) * (options?.caseIds?.length || 0),
    attempted: cases.filter(record => ['passed', 'failed'].includes(record.status)).length,
    passed: cases.filter(record => record.status === 'passed').length,
    failed: cases.filter(record => record.status === 'failed').length,
    blocked: cases.filter(record => record.status === 'blocked').length,
    setupFailures: report.browsers.filter(browser => browser.setup?.status !== 'passed').length,
    finalVerificationFailures: report.browsers.filter(browser => browser.finalVerification?.status === 'failed').length,
    trustedEntryClicks: cases.reduce((sum, record) => sum + record.trustedEntryClicks, 0),
  };
  const incomplete = report.counts.expected === 0 || cases.length !== report.counts.expected || report.counts.attempted !== report.counts.expected;
  report.exitCode = report.configurationError || report.counts.setupFailures || report.counts.finalVerificationFailures || incomplete ? 2 :
    (report.counts.failed || report.firewallCleanupError || report.browsers.some(browser => browser.errors.length)) ? 1 : 0;
  report.status = report.exitCode === 0 ? 'passed' : 'failed';
  await fs.writeFile(path.join(runDirectory, 'results.json'), JSON.stringify(report, null, 2));
  const latest = path.join(output, 'installed-extension-results.json');
  await fs.writeFile(latest, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, exitCode: report.exitCode, counts: report.counts, results: path.join(runDirectory, 'results.json'), latest }, null, 2));
  return report.exitCode;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const finish = code => {
    process.exitCode = code;
    // main has saved its real JSON and bounded browser/firewall cleanup. Do not
    // let a late rejected protocol call keep the CLI alive indefinitely.
    setTimeout(() => process.exit(code), 250).unref();
  };
  main().then(finish).catch(error => {
    console.error('INSTALLED_EXTENSION_FATAL', JSON.stringify(describeError(error)));
    finish(2);
  });
}
