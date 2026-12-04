#!/usr/bin/env node
// Stored runtime/label comparison, never a live autofill metric.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compareRuntime } from "../tests/e2e/validation-label-eval.mjs";
const here = dirname(fileURLToPath(import.meta.url));
function main() {
  const args = process.argv.slice(2);
  let dir = resolve(here, "../tmp/pilot-capture"), outputDir, threshold = 1, minConfidence = 0.5, json = false;
  if (args[0] && !args[0].startsWith("--")) dir = resolve(args.shift());
  for (let i = 0; i < args.length; i++) {
    const option = args[i];
    if (option === "--json") json = true;
    else if (["--output-dir", "--threshold", "--min-conf"].includes(option)) {
      const value = args[++i];
      if (value === undefined || value.startsWith("--")) throw new Error(`Missing ${option} value`);
      if (option === "--output-dir") outputDir = resolve(value);
      else if (option === "--threshold") threshold = Number(value);
      else minConfidence = Number(value);
    } else throw new Error(`Unknown option ${option}`);
  }
  const captured = JSON.parse(readFileSync(join(dir, "captured.json"), "utf8"));
  const labeled = JSON.parse(readFileSync(join(dir, "labeled.json"), "utf8"));
  const result = compareRuntime(captured, labeled, { dir, threshold, minConfidence });
  const report = { generatedAt: new Date().toISOString(), ...result };
  const stats = result.summary.runtime;
  const pct = value => value === null ? "non mesuré" : `${value.toFixed(1)}%`;
  const lines = ["# VaultKeepR — comparaison runtime stocké / labels liés au snapshot", `Rapport: ${report.generatedAt}`, `Portée: ${result.scope}`, "",
    `Sites présents: ${result.summary.sitesAnalyzed}; évaluables: ${result.summary.sitesEvaluated}; avec hook: ${result.summary.sitesWithHook}.`,
    `Intent: ${stats.intentMatch}/${stats.totalIntents} (${pct(stats.intentAccuracy)}); champs: ${stats.fieldMatch}/${stats.totalFields} (${pct(stats.fieldAccuracy)}).`,
    `Champs étiquetés éligibles: ${stats.eligibleFields}; observés: ${stats.totalFields}. Aucun accord unknown par absence n'est compté.`,
    `Abstention négative: ${stats.negativeAbstained}/${stats.negativeFields}; faux positifs: ${stats.falsePositiveFields}.`,
    `Données manquantes: ${JSON.stringify(result.summary.missing)}`, `Gate: ${result.passed ? "PASS" : "FAIL"}`, "", "## Erreurs / écarts", ...result.errors.map(error => `- ${JSON.stringify(error)}`)];
  const out = outputDir || dir;
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "errors.json"), JSON.stringify(report, null, 2));
  writeFileSync(join(out, "report.md"), lines.join("\n"));
  console.log(json ? JSON.stringify(report, null, 2) : lines.join("\n"));
  process.exitCode = result.passed ? 0 : 1;
}
try { main(); } catch (error) { console.error("FATAL:", error.message); process.exitCode = 1; }
