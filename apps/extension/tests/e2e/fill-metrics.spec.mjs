/* eslint-env browser, node */
// Strict compiled-content fixture evaluation. The chrome API is mocked here;
// production service-worker/world/permissions validation is test:e2e:installed.
import { chromium } from "playwright";
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname, resolve, relative, isAbsolute, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { evaluateFill, summarizeFill } from "./validation-oracle.mjs";
import { FIXTURE_META, INLINE_FIXTURES, CI_SUBSET } from "./validation-fixtures.mjs";
import { loadContent, timeoutMs, mockExtensionAPI, snapshotFields, observeOverlay, waitForTypedOverlay, mouseClick, typedDialog, syntheticEntries, hostSelector } from "./validation-browser.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CORPUS_DIR = resolve(process.env.FILL_CORPUS_DIR || join(HERE, "corpus"));
const BASELINE_PATH = resolve(process.env.FILL_BASELINE_PATH || join(HERE, "baseline.json"));
const ACTIONS = { login: "[data-vk-login-entry]", checkout: "[data-vk-card-entry]", identity: "[data-vk-identity-entry]", changePassword: "[data-vk-change-password-entry]", signup: "[data-vk-signup-generate]", totp: "[data-vk-totp-fill]" };

function options() {
  const args = process.argv.slice(2);
  const result = { ci: false, rebaseline: false, json: false, fixtures: null, output: process.env.FILL_REPORT_PATH || (process.env.E2E_REPORT_DIR ? join(process.env.E2E_REPORT_DIR, "fill-metrics.json") : null) };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--ci") result.ci = true;
    else if (arg === "--rebaseline") result.rebaseline = true;
    else if (arg === "--json") result.json = true;
    else if (arg === "--no-retry") { /* All failures are preserved; never retry-to-green. */ }
    else if (arg === "--fixtures" || arg === "--output") {
      const value = args[++i];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${arg}`);
      if (arg === "--fixtures") result.fixtures = value.split(",");
      else result.output = value;
    } else throw new Error(`Unknown option ${arg}`);
  }
  return result;
}

async function runFixture(browser, content, baseUrl, name, meta) {
  const context = await browser.newContext();
  const entries = syntheticEntries(`${baseUrl}/*`);
  if (meta.cardExpiry) entries.find(e => e.id === "card-1").notes = JSON.stringify({ brand: "visa", last4: "1111", cardholderName: "Jane Doe", expiry: meta.cardExpiry, cvv: "123" });
  await mockExtensionAPI(context, entries);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));
  page.on("console", message => { if (message.type() === "error") errors.push(`console: ${message.text()}`); });
  let before, after, generatedValue;
  let overlay = { kind: "", visible: false, seen: false };
  let entryClicked = false;
  try {
    const response = await page.goto(`${baseUrl}/${name}`, { waitUntil: "load" });
    if (response?.status() !== 200) throw new Error(`Fixture HTTP status ${response?.status()}`);
    before = await snapshotFields(page, Object.keys(meta.expect));
    if (before.missingTargets.length) throw new Error(`Invalid fixture contract: ${JSON.stringify(before.missingTargets)}`);
    await page.addScriptTag({ content: content.code });
    // Host attachment is only a startup prerequisite, never acceptance.
    await page.locator(hostSelector).first().waitFor({ state: "attached", timeout: timeoutMs() });
    await page.waitForTimeout(Math.min(timeoutMs(), 800));
    // A real mouse focus, no el.focus()/DOM click, and no substitute filler.
    await mouseClick(page, meta.triggerField);
    if (meta.formType === "unknown") {
      await page.waitForTimeout(timeoutMs());
      overlay = await observeOverlay(page);
    } else {
      const dialog = typedDialog(meta.formType);
      await page.locator(dialog).waitFor({ state: "visible", timeout: timeoutMs() });
      overlay = await waitForTypedOverlay(page, meta.formType);
      if (overlay.kind !== meta.formType || !overlay.visible) throw new Error("Wrong or ambiguous visible overlay");
      const selection = meta.formType === "login" || meta.formType === "changePassword" ? ':has-text("user@test.com")' : meta.formType === "checkout" ? ':has-text("1111")' : meta.formType === "identity" ? ':has-text("Jane Doe")' : "";
      const action = `${dialog} ${ACTIONS[meta.formType]}${selection}`;
      entryClicked = await mouseClick(page, action);
      if (meta.formType === "signup") {
        const generator = typedDialog("generate");
        await page.locator(`${generator} [data-vk-generate-preview]`).waitFor({ state: "visible", timeout: timeoutMs() });
        generatedValue = await page.locator(`${generator} [data-vk-generate-preview]`).inputValue();
        await mouseClick(page, `${generator} [data-vk-generate-fill]`);
      }
      // Final application DOM, not an extension success boolean or toast.
      await page.waitForTimeout(1200);
    }
    after = await snapshotFields(page, Object.keys(meta.expect));
    if (meta.formType === "unknown") overlay.seen ||= after.overlaySeen;
  } catch (error) {
    errors.push(error.message);
    after = await snapshotFields(page, Object.keys(meta.expect)).catch(() => undefined);
    if (meta.formType === "unknown" && after) overlay.seen ||= after.overlaySeen;
  }
  const evaluation = evaluateFill({ formType: meta.formType, expect: meta.expect, before, after, overlay, entryClicked, generatedValue, errors });
  if (!evaluation.passed && process.env.FILL_SCREENSHOT_DIR) {
    const dir = resolve(process.env.FILL_SCREENSHOT_DIR);
    mkdirSync(dir, { recursive: true });
    try { await page.screenshot({ path: join(dir, `${name}.png`), fullPage: true }); }
    catch (error) { errors.push(`screenshot: ${error.message}`); }
  }
  const messages = await page.evaluate(() => window.__vkValidationMessages || []).catch(() => []);
  await context.close();
  return { site: name, formType: meta.formType, expected: meta.expect, ...evaluation, overlay, errors, retries: 0, before, after, generatedValue, mockedMessages: messages };
}

async function main() {
  const opts = options();
  const content = loadContent();
  const files = readdirSync(CORPUS_DIR).filter(file => file.endsWith(".html")).map(file => file.slice(0, -5));
  const names = opts.fixtures || (opts.ci ? CI_SUBSET : [...files, ...Object.keys(INLINE_FIXTURES)]);
  if (!names.length) throw new Error("Zero selected fixtures");
  if (new Set(names).size !== names.length) throw new Error("Duplicate selected fixtures");
  const fixtures = new Map();
  for (const name of names) {
    if (!FIXTURE_META[name]) throw new Error(`Missing explicit fixture expectation: ${name}`);
    const path = join(CORPUS_DIR, `${name}.html`);
    const html = INLINE_FIXTURES[name] || (existsSync(path) ? readFileSync(path, "utf8") : null);
    if (!html?.trim()) throw new Error(`Missing or empty fixture HTML: ${name}`);
    fixtures.set(name, html);
  }
  const server = createServer((req, res) => {
    if (req.url === "/favicon.ico") { res.writeHead(204); res.end(); return; }
    const name = new URL(req.url, "http://localhost").pathname.slice(1);
    if (name.startsWith("__extension-fixture/")) {
      const asset = resolve(content.artifact, decodeURIComponent(name.slice("__extension-fixture/".length)));
      const rel = relative(content.artifact, asset);
      if (rel.startsWith("..") || isAbsolute(rel) || !existsSync(asset)) { res.writeHead(404); res.end("Missing packaged resource"); return; }
      const types = { ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
      res.writeHead(200, { "Content-Type": types[extname(asset)] || "application/octet-stream" });
      res.end(readFileSync(asset)); return;
    }
    const html = fixtures.get(name);
    res.writeHead(html ? 200 : 404, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html || "Not found");
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let browser;
  const results = [];
  try {
    browser = await chromium.launch({ headless: process.env.HEADED !== "1" });
    for (const name of names) {
      const result = await runFixture(browser, content, baseUrl, name, FIXTURE_META[name]);
      results.push(result);
      if (!opts.json) {
        console.log(`${result.passed ? "PASS" : "FAIL"} ${name}: detected=${result.detected} mouseAction=${result.entryClicked} allFields=${result.filled} abstained=${result.abstained}`);
        for (const issue of result.issues) console.log(`  ! ${issue}`);
      }
    }
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
  const summary = summarizeFill(results, names.length);
  let sourceRevision = null;
  try { sourceRevision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: HERE, encoding: "utf8" }).trim(); } catch { /* recorded as missing, never invented */ }
  const report = {
    version: 2, oracle: "all-required-fields-and-abstention-v2", timestamp: new Date().toISOString(),
    runtime: "compiled-content-injection-with-mocked-extension-API", artifact: content.artifact, contentSha256: content.sha256,
    sourceRevision, ci: opts.ci, selectedFixtures: names, ...summary, results
  };
  if (opts.output) {
    const output = resolve(opts.output);
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, JSON.stringify(report, null, 2));
  }
  if (opts.rebaseline) {
    if (summary.failed) throw new Error("Refusing to bless failing results as a baseline");
    writeFileSync(BASELINE_PATH, JSON.stringify(report, null, 2));
  }
  if (opts.json) console.log(JSON.stringify(report, null, 2));
  else console.log(`Results: ${summary.matched}/${summary.total} accepted; positives ${summary.filled}/${summary.positives} complete; negatives ${summary.abstained}/${summary.negatives} abstained; ${summary.failed} failed`);
  process.exitCode = summary.failed ? 1 : 0;
}

main().catch(error => { console.error("FATAL:", error.message); process.exitCode = 1; });
