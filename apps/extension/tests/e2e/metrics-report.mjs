// Read an actual strict browser measurement. Reporting is read-only by default.
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateFill, summarizeFill } from "./validation-oracle.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

function main() {
  const args = process.argv.slice(2);
  let input = process.env.FILL_BASELINE_PATH || join(HERE, "baseline.json");
  let historyPath = process.env.FILL_HISTORY_PATH || join(HERE, "metrics/history.json");
  let json = false, showHistory = false, append = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--json") json = true;
    else if (arg === "--history") showHistory = true;
    else if (arg === "--append-history") append = true;
    else if (arg === "--input" || arg === "--history-path") {
      const value = args[++i];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${arg}`);
      if (arg === "--input") input = value; else historyPath = value;
    } else throw new Error(`Unknown option ${arg}`);
  }
  const baseline = JSON.parse(readFileSync(resolve(input), "utf8"));
  if (baseline.version !== 2 || baseline.oracle !== "all-required-fields-and-abstention-v2") throw new Error("Legacy/missing strict oracle measurement; run fill-metrics before reporting");
  if (!Number.isFinite(Date.parse(baseline.timestamp)) || !/^[a-f0-9]{64}$/.test(baseline.contentSha256 || "")) throw new Error("Missing measurement timestamp or artifact hash");
  if (!Array.isArray(baseline.results) || !Array.isArray(baseline.selectedFixtures)) throw new Error("Missing measured fixture data");
  const results = baseline.results.map(result => {
    if (!result.expected || !Array.isArray(result.errors)) throw new Error(`Missing oracle observations for ${result.site}`);
    const checked = evaluateFill({ formType: result.formType, expect: result.expected, before: result.before, after: result.after, overlay: result.overlay, entryClicked: result.entryClicked, errors: result.errors, generatedValue: result.generatedValue });
    for (const key of ["passed", "detected", "filled", "fieldMatch", "abstained", "expectedKeyCount", "matchedFieldCount"]) {
      if (result[key] !== checked[key]) throw new Error(`Inconsistent measured result ${result.site}.${key}`);
    }
    return { ...result, ...checked };
  });
  const summary = summarizeFill(results, baseline.selectedFixtures.length);
  if (baseline.selectedFixtures.some((name, i) => results[i]?.site !== name)) throw new Error("Selected/measured fixture identity mismatch");
  for (const [key, value] of Object.entries(summary)) {
    if (baseline[key] !== value) throw new Error(`Inconsistent declared total: ${key}`);
  }
  const byType = {};
  for (const type of new Set(results.map(result => result.formType))) byType[type] = summarizeFill(results.filter(result => result.formType === type));
  const metric = {
    timestamp: baseline.timestamp, version: 2, oracle: baseline.oracle,
    runtime: baseline.runtime, sourceRevision: baseline.sourceRevision, contentSha256: baseline.contentSha256,
    selectedFixtures: baseline.selectedFixtures, ...summary, byType
  };
  let history = [];
  if (showHistory || append) {
    if (existsSync(resolve(historyPath))) {
      history = JSON.parse(readFileSync(resolve(historyPath), "utf8"));
      if (!Array.isArray(history)) throw new Error("Invalid history data");
    }
  }
  if (append) {
    if (summary.failed) throw new Error("Refusing to append a failing measurement as a successful baseline");
    const key = item => `${item.timestamp}:${item.contentSha256}:${JSON.stringify(item.selectedFixtures)}`;
    if (!history.some(item => key(item) === key(metric))) {
      history.push(metric);
      mkdirSync(dirname(resolve(historyPath)), { recursive: true });
      writeFileSync(resolve(historyPath), JSON.stringify(history, null, 2));
    }
  }
  if (json) console.log(JSON.stringify(metric, null, 2));
  else {
    console.log(`Measured: ${metric.timestamp} (report only, no new browser execution)`);
    console.log(`Artifact SHA-256: ${metric.contentSha256}`);
    console.log(`Accepted: ${summary.matched}/${summary.total}; positive complete fills: ${summary.filled}/${summary.positives}; negative abstentions: ${summary.abstained}/${summary.negatives}; failed: ${summary.failed}`);
    for (const [type, data] of Object.entries(byType)) console.log(`${type}: ${data.matched}/${data.total} accepted`);
    if (showHistory) for (const item of history) console.log(`Historical measurement ${item.timestamp}: ${item.matched}/${item.total}, oracle=${item.oracle || "legacy-unverified"}`);
  }
  process.exitCode = summary.failed ? 1 : 0;
}

try { main(); } catch (error) { console.error("FATAL:", error.message); process.exitCode = 1; }
