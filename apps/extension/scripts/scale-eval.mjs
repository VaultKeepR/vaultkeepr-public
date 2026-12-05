#!/usr/bin/env node
// Current source replay, not stored runtime or extension fill. Every labelled
// form, including negatives and passwordless/card/identity steps, is evaluated.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { validateSnapshot, validateLabelBinding, siteKey, installReplayGeometry, exposeReplayGlobals } from "../tests/e2e/validation-snapshot.mjs";
import { precisionRecall } from "../tests/e2e/validation-label-eval.mjs";
import { loadSourceDetector } from "../tests/e2e/validation-source-replay.mjs";

const here = dirname(fileURLToPath(import.meta.url));
async function main() {
  const args = process.argv.slice(2);
  const value = (name, fallback) => { const i = args.indexOf(name); if (i < 0) return fallback; if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Error(`Missing ${name} value`); return args[i + 1]; };
  const dir = resolve(here, "..", value("--dir", "tmp/scale-capture"));
  const minConfidence = Number(value("--min-conf", "0.5")), threshold = Number(value("--threshold", "1"));
  if (!Number.isFinite(minConfidence) || minConfidence < 0 || minConfidence > 1 || !Number.isFinite(threshold) || threshold <= 0 || threshold > 1) throw new Error("Invalid threshold");
  const only = value("--only", null), verbose = args.includes("--verbose"), output = value("--output", null);
  const captured = JSON.parse(readFileSync(join(dir, "captured.json"), "utf8"));
  const labeled = JSON.parse(readFileSync(join(dir, "labeled.json"), "utf8"));
  if (!Array.isArray(captured.results) || !Array.isArray(labeled.results)) throw new Error("Missing capture/label result data");
  const captureMap = new Map(), errors = [], results = [], confusion = {};
  let detector;
  for (const site of captured.results) {
    try { const key = siteKey(site); if (captureMap.has(key)) throw new Error("Duplicate capture key"); captureMap.set(key, site); }
    catch (error) { errors.push({ url: site.url, kind: "capture-identity", error: error.message }); }
  }
  const labeledKeys = new Set();
  for (const lab of labeled.results) {
    if (only && lab.domain !== only) continue;
    try { labeledKeys.add(siteKey(lab)); } catch { /* the label loop records identity errors */ }
  }
  for (const site of captured.results) {
    try {
      const domain = site.domain ?? new URL(site.finalUrl ?? site.url).hostname.replace(/^www\./, "");
      if (only && domain !== only) continue;
      if (!labeledKeys.has(siteKey(site))) errors.push({ url: site.url, kind: "capture-without-current-label" });
    } catch { /* identity errors are already recorded by the capture loop */ }
  }
  let selected = 0, total = 0, matched = 0, negativeTotal = 0, negativeFalsePositives = 0, lowConfidence = 0;
  const seen = new Set();
  for (const lab of labeled.results) {
    if (only && lab.domain !== only) continue;
    selected++;
    let dom, reset;
    try {
      const key = siteKey(lab);
      if (seen.has(key)) throw new Error("Duplicate label key"); seen.add(key);
      const site = captureMap.get(key);
      if (!site) throw new Error("Missing captured site");
      const { html } = validateSnapshot(site, dir);
      const truth = validateLabelBinding(site, lab);
      dom = new JSDOM(html, { url: site.finalUrl, runScripts: "outside-only" });
      const geometry = new Map(site.forms.flatMap(form => form.fields).map(field => [field.fieldId, field.rect]));
      installReplayGeometry(dom.window, geometry);
      if (detector) detector.resetDeepQueryCacheForTest();
      exposeReplayGlobals(dom.window);
      detector ||= await loadSourceDetector();
      reset = detector.resetDeepQueryCacheForTest;
      reset();
      const { detectFormIntent } = detector;
      for (const expected of truth.forms) {
        if (expected.confidence < minConfidence) { lowConfidence++; errors.push({ url: site.url, formId: expected.formId, kind: "low-confidence-label" }); continue; }
        const scope = dom.window.document.querySelector(`[data-vk-snapshot-form="${expected.formId}"]`);
        if (!scope) throw new Error(`Missing scoped form in HTML: ${expected.formId}`);
        const actual = detectFormIntent(scope.tagName === "FORM" ? scope : null);
        total++;
        const pass = actual === expected.intent;
        if (pass) matched++;
        if (expected.intent === "unknown") { negativeTotal++; if (!pass) negativeFalsePositives++; }
        confusion[expected.intent] ||= {}; confusion[expected.intent][actual] = (confusion[expected.intent][actual] || 0) + 1;
        const result = { url: site.url, scenario: site.scenario, step: site.step, formId: expected.formId, snapshotHash: site.snapshotHash, expected: expected.intent, actual, passed: pass };
        results.push(result);
        if (verbose || !pass) console.log(`${pass ? "PASS" : "MISS"} ${site.url} ${expected.formId}: ${expected.intent} -> ${actual}`);
      }
    } catch (error) { errors.push({ url: lab.url, kind: "missing-or-invalid-data", error: error.message }); }
    finally { if (reset) reset(); if (dom) dom.window.close(); }
  }
  const accuracy = total ? matched / total : null;
  const passed = selected > 0 && total > 0 && errors.length === 0 && negativeFalsePositives === 0 && accuracy >= threshold;
  const report = { runtime: "current-source-jsdom-replay-with-measured-or-ancestor-aware-geometry", sourceBundleSha256: detector?.sourceBundleSha256 || null, selectedSites: selected, total, matched, accuracy, negativeTotal, negativeFalsePositives, lowConfidence, threshold, confusion, perClass: precisionRecall(confusion), errors, results, passed };
  if (output) writeFileSync(resolve(output), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = passed ? 0 : 1;
}
main().catch(error => { console.error("FATAL:", error.message); process.exitCode = 1; });
