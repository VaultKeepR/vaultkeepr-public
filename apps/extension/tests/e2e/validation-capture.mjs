// Developer-only public-page capture. Uses a fresh profile, never the user's vault.
import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { homedir } from "node:os";
import { execFileSync } from "node:child_process";
import { captureSnapshotInPage, sha256, siteKey, featureHash, validateSnapshot } from "./validation-snapshot.mjs";

export function artifactProvenance(extension) {
  const manifestBytes = readFileSync(join(extension, "manifest.json"));
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const backgroundFile = manifest.background?.service_worker;
  if (manifest.manifest_version !== 3 || !backgroundFile) throw new Error("A full Chrome MV3 artifact with a service worker is required");
  const contentBytes = readFileSync(join(extension, "content.js")), backgroundBytes = readFileSync(join(extension, backgroundFile));
  if (!contentBytes.length || !backgroundBytes.length || backgroundBytes.toString("utf8").trim() === 'console.log("[VK-bg] static script loaded");') throw new Error("Empty/static background or content artifact refused");
  if (!manifest.content_scripts?.some(script => script.js?.includes("content.js"))) throw new Error("content.js is not registered in the artifact manifest");
  return { path: extension, version: manifest.version, manifestSha256: sha256(manifestBytes), contentSha256: sha256(contentBytes), backgroundSha256: sha256(backgroundBytes) };
}
export async function extractRuntimeInPage() {
  const hook = window.__vk_v3;
  if (!hook || typeof hook.classifyFields !== "function" || typeof hook.fathomPredict !== "function") throw new Error("Required dev capture hook missing (production gates do not use this hook)");
  const runtimeFields = await hook.classifyFields();
  const runtimeIntent = await hook.fathomPredict();
  if (!Array.isArray(runtimeFields) || !runtimeIntent || typeof runtimeIntent.type !== "string") throw new Error("Missing/failed runtime prediction data");
  return { hasHook: true, runtimeFields, runtimeIntent, intentScope: "page-best" };
}

export async function coherentCapture(page, site, artifact, waitMs = 5000) {
  const response = await page.goto(site.url, { waitUntil: "domcontentloaded", timeout: 40000 });
  if (!response || response.status() >= 400) throw new Error(`Capture HTTP failure: ${response?.status()}`);
  await page.waitForTimeout(waitMs);
  const inputs = page.locator('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select');
  for (let i = 0; i < await inputs.count(); i++) {
    const input = inputs.nth(i);
    if (await input.isVisible()) { await input.click({ timeout: 5000 }); break; }
  }
  await page.waitForFunction(() => typeof window.__vk_v3?.classifyFields === "function", null, { timeout: 15000 });
  for (let attempt = 0; attempt < 3; attempt++) {
    const first = await page.evaluate(captureSnapshotInPage);
    const runtime = await page.evaluate(extractRuntimeInPage);
    const second = await page.evaluate(captureSnapshotInPage);
    if (first.html !== second.html || JSON.stringify(first.forms) !== JSON.stringify(second.forms) || first.finalUrl !== second.finalUrl) continue;
    if (!first.forms.some(form => form.fields.length > 0)) throw new Error("Zero captured fields");
    if (first.unsupportedFrames.length || first.unsupportedShadowRoots.length) throw new Error("Unsupported frame/shadow scope: not a complete replay snapshot");
    const snapshotHash = sha256(first.html);
    const result = {
      url: site.url, domain: new URL(site.url).hostname, scenario: site.scenario, step: site.step, label: site.label || "", category: site.category || "",
      finalUrl: first.finalUrl, capturedAt: new Date().toISOString(), snapshotHash,
      htmlFile: `html/${sha256(siteKey(site))}--${snapshotHash}.html`, page: first.page, forms: first.forms,
      geometry: first.geometry, unsupportedFrames: first.unsupportedFrames, unsupportedShadowRoots: first.unsupportedShadowRoots,
      runtime, artifact, browser: await page.context().browser().version(),
      coherence: "identical-DOM-snapshots-bracketing-runtime-observation; not a transaction", atomic: false, labelsStatus: "pending-for-this-snapshot-hash"
    };
    result.featuresSha256 = featureHash(result);
    result.runtime = { ...runtime, snapshotHash, featuresSha256: result.featuresSha256 };
    return { result, html: first.html };
  }
  throw new Error("DOM changed during runtime/features/HTML capture; refusing incoherent snapshot");
}

export async function captureSites(rawSites, { outputDir, extensionPath, waitMs = 5000, force = false } = {}) {
  if (!Array.isArray(rawSites) || !rawSites.length) throw new Error("Zero sites selected for capture");
  if (!Number.isInteger(waitMs) || waitMs < 0 || waitMs > 120000) throw new Error("Invalid capture settle delay");
  const sites = rawSites.map(site => ({ ...site, scenario: site.scenario || "initial-public-page", step: site.step || "initial" }));
  const keys = sites.map(siteKey);
  if (new Set(keys).size !== keys.length) throw new Error("Duplicate URL/scenario/step capture identities");
  const dir = resolve(outputDir), extension = resolve(extensionPath);
  const artifact = artifactProvenance(extension);
  mkdirSync(join(dir, "html"), { recursive: true });
  const capturedPath = join(dir, "captured.json"), labeledPath = join(dir, "labeled.json");
  const previous = existsSync(capturedPath) ? JSON.parse(readFileSync(capturedPath, "utf8")) : { results: [] };
  const current = new Map(), unboundLegacyResults = [...(previous.unboundLegacyResults || [])];
  for (const entry of previous.results || []) {
    try { validateSnapshot(entry, dir); const key = siteKey(entry); if (current.has(key)) throw new Error("Duplicate stored snapshot"); current.set(key, entry); }
    catch { unboundLegacyResults.push(entry); }
  }
  const scratch = process.env.TMPDIR || join(homedir(), ".hermes/cache/scratch");
  mkdirSync(scratch, { recursive: true });
  const profile = mkdtempSync(join(scratch, "vk-capture-profile-"));
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chromium", args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
  const failures = [], changed = new Set();
  let capturedCount = 0, resumedCount = 0, sourceRevision = null;
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker", { timeout: 15000 });
    // Empty synthetic session in the newly created developer profile only.
    await worker.evaluate(() => chrome.storage.session.set({ vaultLocked: false, vaultEntries: [] }));
    for (const site of sites) {
      const key = siteKey(site), stored = current.get(key);
      if (!force && stored?.artifact?.contentSha256 === artifact.contentSha256 && stored?.artifact?.backgroundSha256 === artifact.backgroundSha256) { resumedCount++; continue; }
      const page = await context.newPage();
      try {
        const { result, html } = await coherentCapture(page, site, artifact, waitMs);
        writeFileSync(resolve(dir, result.htmlFile), html);
        current.set(key, result); changed.add(key); capturedCount++;
        console.log(`CAPTURED ${site.url} ${site.step} ${result.snapshotHash}`);
      } catch (error) { failures.push({ url: site.url, scenario: site.scenario, step: site.step, error: error.message }); console.error(`FAILED ${site.url}: ${error.message}`); }
      finally { await page.close(); }
    }
  } finally { await context.close(); }
  try { sourceRevision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: extension, encoding: "utf8" }).trim(); } catch { /* outside source checkout */ }
  // Invalidating by exact identity/hash prevents the old URL-only "already done"
  // path from retaining labels generated from another snapshot.
  if (existsSync(labeledPath) && changed.size) {
    const labeled = JSON.parse(readFileSync(labeledPath, "utf8"));
    const invalidated = [], retained = [];
    for (const label of labeled.results || []) {
      let key; try { key = siteKey(label); } catch { invalidated.push(label); continue; }
      if (changed.has(key) && label.snapshotHash !== current.get(key).snapshotHash) invalidated.push(label); else retained.push(label);
    }
    writeFileSync(labeledPath, JSON.stringify({ ...labeled, totalSites: retained.length, results: retained, invalidatedResults: [...(labeled.invalidatedResults || []), ...invalidated] }, null, 2));
  }
  const results = [...current.values()];
  const output = { version: 2, capturedAt: new Date().toISOString(), attemptedSites: sites.length, capturedThisRun: capturedCount, resumedThisRun: resumedCount, totalSites: results.length, failedThisRun: failures.length, failures, sourceRevision, artifact, profile, results, unboundLegacyResults };
  writeFileSync(capturedPath, JSON.stringify(output, null, 2));
  return { ...output, passed: failures.length === 0 && capturedCount + resumedCount === sites.length, outputDir: dir };
}
