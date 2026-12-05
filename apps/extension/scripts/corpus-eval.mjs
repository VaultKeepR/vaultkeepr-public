#!/usr/bin/env node
// Source/jsdom replay of historical HTML, NOT installed-extension autofill.
// Filename labels cover the unique main target form. Other forms must abstain;
// ambiguous multi-target pages need explicit scoped labels instead of "any form".
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { checkedUrl, sha256, installReplayGeometry, exposeReplayGlobals } from "../tests/e2e/validation-snapshot.mjs";
import { loadSourceDetector } from "../tests/e2e/validation-source-replay.mjs";
const here = dirname(fileURLToPath(import.meta.url));
const LABELS = { login: "login", signup: "signup", changepassword: "changePassword", checkout: "checkout", identity: "identity", none: "unknown" };
async function main() {
  const args = process.argv.slice(2);
  const option = (flag, fallback) => { const i = args.indexOf(flag); if (i < 0) return fallback; if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Error(`Missing ${flag} value`); return args[i + 1]; };
  const dir = resolve(here, "..", option("--dir", "corpus"));
  const files = readdirSync(dir).filter(file => file.endsWith(".html")).sort();
  const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
  if (!files.length || !Array.isArray(index.pages)) throw new Error("Zero corpus snapshots or missing index");
  const entries = new Map();
  for (const entry of index.pages.filter(page => page.file)) {
    if (entries.has(entry.file)) throw new Error(`Duplicate snapshot index entry ${entry.file}`);
    entries.set(entry.file, entry);
  }
  const results = [], errors = [];
  let detector;
  let totalForms = 0, matchedForms = 0;
  for (const file of files) {
    let dom, reset;
    try {
      const rawLabel = file.split("--")[0], expected = LABELS[rawLabel];
      if (!expected) throw new Error(`Unknown filename label: ${rawLabel}`);
      const entry = entries.get(file);
      if (!entry) throw new Error("Missing exact documented snapshot URL (no .example fallback)");
      const url = checkedUrl(entry.finalUrl || entry.replayUrl || entry.url);
      const html = readFileSync(join(dir, file), "utf8");
      if (!/^[a-f0-9]{64}$/.test(entry.snapshotHash || "") || sha256(html) !== entry.snapshotHash) throw new Error("Missing/mismatched snapshot SHA-256");
      dom = new JSDOM(html, { url, runScripts: "outside-only" });
      installReplayGeometry(dom.window);
      if (detector) detector.resetDeepQueryCacheForTest();
      exposeReplayGlobals(dom.window);
      detector ||= await loadSourceDetector();
      reset = detector.resetDeepQueryCacheForTest;
      reset();
      const { detectFormIntent } = detector;
      const forms = [...dom.window.document.querySelectorAll("form")];
      const scopes = forms.length ? forms : [dom.window.document];
      const selector = expected === "checkout" ? '[autocomplete="cc-number"], [name="cc-number"]' : expected === "identity" ? '[autocomplete="given-name"], [autocomplete="family-name"]' : 'input[type="password"], input[autocomplete="current-password"], input[autocomplete="new-password"], input[type="email"], input[autocomplete="username"]';
      const candidates = scopes.map((scope, i) => [...scope.querySelectorAll(selector)].some(field => field.getBoundingClientRect().width > 0) ? i : -1).filter(i => i >= 0);
      const fieldCount = [...dom.window.document.querySelectorAll("input,select,textarea")].filter(field => !["submit", "button", "reset", "image"].includes(field.type)).length;
      if (!fieldCount) throw new Error("Missing replayable fields (a URL-only intent is not a detected target)");
      let expectedIntents;
      if (entry.formLabels) {
        if (!Array.isArray(entry.formLabels) || entry.formLabels.length !== scopes.length || entry.formLabels.some(label => !Object.values(LABELS).includes(label))) throw new Error("Invalid scoped form labels");
        expectedIntents = entry.formLabels;
      } else if (expected === "unknown") expectedIntents = scopes.map(() => "unknown");
      else {
        if (candidates.length !== 1) throw new Error(`Missing unambiguous main-form ground truth: ${candidates.length} target scopes`);
        expectedIntents = scopes.map((_, i) => i === candidates[0] ? expected : "unknown");
      }
      const actual = scopes.map(scope => detectFormIntent(scope.tagName === "FORM" ? scope : null));
      const passed = actual.every((intent, i) => intent === expectedIntents[i]);
      totalForms += actual.length;
      matchedForms += actual.filter((intent, i) => intent === expectedIntents[i]).length;
      results.push({ file, url, snapshotHash: entry.snapshotHash, expected: expectedIntents, actual, passed, urlProvenance: entry.urlProvenance || "historical-index-final-url", labelScope: entry.formLabels ? "explicit-per-form" : "historical-main-form-label-and-non-target-abstention" });
      console.log(`${passed ? "PASS" : "MISS"} ${file}: expected [${expectedIntents}] actual [${actual}]`);
    } catch (error) { errors.push({ file, error: error.message }); console.log(`MISSING/INVALID ${file}: ${error.message}`); }
    finally { if (reset) reset(); if (dom) dom.window.close(); }
  }
  for (const [file] of entries) if (!files.includes(file)) errors.push({ file, error: "Indexed HTML missing" });
  const matched = results.filter(result => result.passed).length;
  const passed = results.length > 0 && results.length === files.length && errors.length === 0 && matched === results.length;
  const report = { runtime: "current-source-jsdom", sourceBundleSha256: detector?.sourceBundleSha256 || null, geometry: "synthetic-ancestor-aware-not-live-layout", indexed: entries.size, selected: files.length, evaluated: results.length, matched, totalForms, matchedForms, errors, results, passed };
  const output = option("--output", null);
  if (output) writeFileSync(resolve(output), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = passed ? 0 : 1;
}
main().catch(error => { console.error("FATAL:", error.message); process.exitCode = 1; });
