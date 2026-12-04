import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { HOST_ONLY_POSITIVES } from "./validation-fixtures.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");

test("host-only mutant fails all 13 formerly fallback-green positives without writing a single field", { timeout: 120000 }, () => {
  const out = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "vk-host-only-"));
  const artifact = join(out, "inert-artifact");
  mkdirSync(artifact);
  // Explicit, nonfunctional fault injection — NOT an extension package.
  writeFileSync(join(artifact, "content.js"), 'const host=document.createElement("div");host.setAttribute("data-vk-isolated-host","1");host.attachShadow({mode:"open"});document.body.appendChild(host);');
  const reportPath = join(out, "result.json");
  const args = [join(HERE, "fill-metrics.spec.mjs"), "--fixtures", HOST_ONLY_POSITIVES.join(","), "--no-retry", "--output", reportPath];
  const run = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", timeout: 110000,
    env: { ...process.env, EXTENSION_PATH: artifact, FILL_TIMEOUT_MS: "250", FILL_SCREENSHOT_DIR: "", FILL_REPORT_PATH: "" } });
  writeFileSync(join(out, "run.log"), `${run.stdout || ""}${run.stderr || ""}`);
  assert.equal(run.error, undefined, run.error?.message);
  assert.equal(run.status, 1, `Host-only must exit 1, not ${run.status}: ${run.stdout}\n${run.stderr}`);
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  assert.equal(HOST_ONLY_POSITIVES.length, 13);
  assert.equal(report.total, 13);
  assert.equal(report.failed, 13);
  assert.equal(report.matched, 0);
  assert.equal(report.detected, 0);
  assert.equal(report.entryClicks, 0);
  assert.equal(report.filled, 0);
  for (const result of report.results) {
    assert.equal(result.passed, false);
    assert.ok(result.issues.some(issue => /overlay|mouse|visible/i.test(issue)), `${result.site}: must fail at the UI/action oracle`);
    assert.deepEqual(result.before.fields, result.after.fields, `${result.site}: a test must not act as a fallback filler`);
    assert.deepEqual(result.after.touched, []);
  }
  if (process.env.VALIDATION_EVIDENCE_DIR) {
    const evidence = resolve(process.env.VALIDATION_EVIDENCE_DIR);
    mkdirSync(evidence, { recursive: true });
    writeFileSync(join(evidence, "host-only-green-contract.json"), JSON.stringify({ contractPassed: true, childExit: run.status, evidenceDirectory: out, total: report.total, failed: report.failed, matched: report.matched, detected: report.detected, entryClicks: report.entryClicks, filled: report.filled }, null, 2));
  }
  console.log(`Host-only evidence: ${out}`);
});
