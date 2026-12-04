#!/usr/bin/env node
// Production gate: installed MV3 extension, actual service worker and interactions.
// Dev scoring hooks / STATIC_BG are not a substitute for the delivered product.
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { artifactProvenance } from "../tests/e2e/validation-capture.mjs";
const extension = resolve(dirname(fileURLToPath(import.meta.url)), "..");
try {
  for (const mode of ["STATIC_BG", "CORE_ONLY_BG", "MINIMAL_BG"]) if (process.env[mode] === "1") throw new Error(`${mode} is not permitted in a production gate`);
  if (process.env.ACCURACY_THRESHOLD) throw new Error("ACCURACY_THRESHOLD belongs to source/dataset evaluation, not installed-extension complete-fill validation");
  const path = resolve(extension, process.env.EXTENSION_PATH || "dist");
  const artifact = artifactProvenance(path);
  console.log(JSON.stringify({ gate: "installed-production-extension", artifact, debugScoringHookRequired: false }, null, 2));
  const args = process.argv.slice(2);
  if (!args.some(arg => arg === "--browser" || arg.startsWith("--browser="))) args.unshift("--browser", "chromium");
  if (process.env.HEADED === "1" && !args.includes("--headed")) args.push("--headed");
  const output = resolve(process.env.OUTPUT_DIR || process.env.E2E_REPORT_DIR || join(process.env.TMPDIR || join(homedir(), ".hermes/cache/scratch"), "vk-extension-validation-ci"));
  const env = { ...process.env, EXTENSION_PATH: path, OUTPUT_DIR: output };
  const started = Date.now();
  const run = spawnSync(process.execPath, [join(extension, "tests/e2e/installed-extension.spec.mjs"), ...args], { cwd: extension, stdio: "inherit", env });
  if (run.error) console.error(`Installed extension test failed to launch: ${run.error.message}`);
  process.exitCode = run.status ?? 1;
  if (run.status === 0) {
    // A zero leaf exit (including --help or a stub) is not a measured gate.
    const report = JSON.parse(readFileSync(join(output, "installed-extension-results.json"), "utf8"));
    const cases = report.browsers?.flatMap(browser => browser.cases || []) || [];
    const required = ["login-real-click", "active-form-isolation", "picker-search-preserves-anchor", "iframe-login-routing", "react-controlled-state", "spa-pushstate-popstate"];
    if (report.schemaVersion !== 2 || report.suite !== "installed-extension" || report.status !== "passed" || report.exitCode !== 0 || !Number.isFinite(Date.parse(report.startedAt)) || Date.parse(report.startedAt) < started || !cases.length || report.counts?.expected !== cases.length || report.counts?.attempted !== cases.length || report.counts?.passed !== cases.length || report.counts?.failed !== 0 || report.counts?.blocked !== 0 || report.counts?.setupFailures !== 0) throw new Error("Missing, stale, zero-case or inconsistent installed-extension report");
    for (const browser of report.browsers) {
      const ids = new Set(browser.cases.map(record => record.id));
      if (ids.size !== browser.cases.length || required.some(id => !ids.has(id)) || browser.setup?.status !== "passed" || browser.capabilities?.finalSessionAndArtifactReadback?.verified !== true) throw new Error("Incomplete installed regression/capability coverage");
      if (browser.cases.some(record => record.status !== "passed" || record.trustedEntryClicks < 1 || !record.observations?.some(observation => observation.stage === "verified-fill"))) throw new Error("Installed case lacks real UI interaction and complete verified fill");
    }
    console.log(`Installed report read back: ${cases.length} complete cases, no blocked or missing result.`);
  }
} catch (error) { console.error("FATAL:", error.message); process.exitCode = 1; }
