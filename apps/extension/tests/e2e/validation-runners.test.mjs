import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, mkdtempSync, existsSync, symlinkSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");
function mirror() {
  const root = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "vk-validation-runner-"));
  const e2e = join(root, "apps/extension/tests/e2e");
  mkdirSync(e2e, { recursive: true });
  mkdirSync(join(root, "scripts"));
  for (const file of readdirSync(HERE).filter(file => /^validation-.*\.mjs$/.test(file) && !file.endsWith(".test.mjs"))) copyFileSync(join(HERE, file), join(e2e, file));
  return { root, e2e };
}
function validMeasurement() {
  const before = { fields: { e: { value: "", checked: false }, p: { value: "", checked: false } }, targets: { "#email": "e", "#password": "p" }, touched: [] };
  const after = { ...before, fields: { e: { value: "user@test.com", checked: false }, p: { value: "Secret123!", checked: false } }, touched: ["e", "p"] };
  return {
    version: 2, oracle: "all-required-fields-and-abstention-v2", timestamp: "2026-10-07T00:00:00Z", runtime: "compiled-content-injection-with-mocked-extension-API", contentSha256: "a".repeat(64), sourceRevision: "b".repeat(40), ci: false, selectedFixtures: ["login-simple"],
    total: 1, positives: 1, negatives: 0, detected: 1, entryClicks: 1, filled: 1, matched: 1, abstained: 0, errors: 0, failed: 0,
    results: [{ site: "login-simple", formType: "login", passed: true, detected: true, entryClicked: true, filled: true, fieldMatch: true, abstained: false, expectedKeyCount: 2, matchedFieldCount: 2, errors: [], issues: [], nonTargetChanges: [], expected: { "#email": "user@test.com", "#password": "Secret123!" }, before, after, overlay: { kind: "login", visible: true, seen: true } }]
  };
}

test("metrics --json is read-only and does not manufacture a new measurement", () => {
  const { e2e } = mirror();
  copyFileSync(join(HERE, "metrics-report.mjs"), join(e2e, "metrics-report.mjs"));
  writeFileSync(join(e2e, "baseline.json"), JSON.stringify(validMeasurement()));
  mkdirSync(join(e2e, "metrics"));
  const history = join(e2e, "metrics/history.json");
  writeFileSync(history, "[]");
  const run = spawnSync(process.execPath, [join(e2e, "metrics-report.mjs"), "--json"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(readFileSync(history, "utf8"), "[]", "Reporting is not another browser execution; history must not grow");
});

test("metrics refuses legacy permissive baselines and zero measured cases", () => {
  for (const baseline of [{ version: 1, timestamp: "old", total: 0, results: [] }, { ...validMeasurement(), total: 0, results: [] }]) {
    const { e2e } = mirror();
    copyFileSync(join(HERE, "metrics-report.mjs"), join(e2e, "metrics-report.mjs"));
    writeFileSync(join(e2e, "baseline.json"), JSON.stringify(baseline));
    const run = spawnSync(process.execPath, [join(e2e, "metrics-report.mjs"), "--json"], { encoding: "utf8" });
    assert.equal(run.status, 1, `Missing/legacy data must fail, not pass: ${run.stdout} ${run.stderr}`);
  }
});

test("metrics rejects inconsistent declared totals instead of printing a made-up rate", () => {
  const { e2e } = mirror();
  copyFileSync(join(HERE, "metrics-report.mjs"), join(e2e, "metrics-report.mjs"));
  writeFileSync(join(e2e, "baseline.json"), JSON.stringify({ ...validMeasurement(), matched: 9 }));
  const run = spawnSync(process.execPath, [join(e2e, "metrics-report.mjs"), "--json"], { encoding: "utf8" });
  assert.equal(run.status, 1, run.stdout);
});

test("scale-eval fails captures whose current label is missing instead of silently shrinking the denominator", () => {
  const { root } = mirror();
  // Mirror the workspace layout and hoisted node_modules so the copied
  // script resolves its imports (jsdom, esbuild and ../tests/e2e/*.mjs)
  // exactly as it does inside the real checkout.
  symlinkSync(join(ROOT, "node_modules"), join(root, "node_modules"), "dir");
  const scriptsDir = join(root, "apps/extension/scripts");
  mkdirSync(scriptsDir, { recursive: true });
  copyFileSync(join(ROOT, "apps/extension/scripts/scale-eval.mjs"), join(scriptsDir, "scale-eval.mjs"));
  const dir = join(root, "capture");
  mkdirSync(dir);
  const html = '<html><body><form data-vk-snapshot-form="f1"><input id="email" name="email" type="email"></form></body></html>';
  writeFileSync(join(dir, "page.html"), html);
  const shared = { finalUrl: "https://scale.test/login", page: {}, forms: [{ formId: "f1", fields: [{ fieldId: "e1", formId: "f1", index: 0, id: "email", name: "email", rect: { x: 0, y: 0, width: 120, height: 24 } }] }] };
  const featuresSha256 = createHash("sha256").update(JSON.stringify(shared)).digest("hex");
  const snapshotHash = createHash("sha256").update(html).digest("hex");
  const makeSite = (step) => ({ url: `https://scale.test/login#${step}`, scenario: "login", step, snapshotHash, featuresSha256, htmlFile: "page.html", ...shared });
  const makeLabel = (step) => ({ url: `https://scale.test/login#${step}`, scenario: "login", step, finalUrl: shared.finalUrl, snapshotHash, featuresSha256, labels: { forms: [{ formId: "f1", intent: "login", confidence: 1, fields: [{ index: 0, type: "email" }] }] } });
  writeFileSync(join(dir, "captured.json"), JSON.stringify({ results: [makeSite("step1"), makeSite("step2")] }));
  writeFileSync(join(dir, "labeled.json"), JSON.stringify({ results: [makeLabel("step1")] }));
  const run = spawnSync(process.execPath, [join(scriptsDir, "scale-eval.mjs"), "--dir", dir], { encoding: "utf8", cwd: ROOT });
  assert.equal(run.status, 1, `A capture without a current label must fail the run: ${run.stdout}\n${run.stderr}`);
  const report = JSON.parse(run.stdout);
  assert.ok(report.errors.some((error) => error.kind === "capture-without-current-label"), "The unlabeled capture must be reported, not dropped");
});

test("shell wrapper preserves the nonzero exit of a failing leaf", () => {
  const { root, e2e } = mirror();
  copyFileSync(join(ROOT, "scripts/test-e2e-extension.sh"), join(root, "scripts/test-e2e-extension.sh"));
  const bin = join(root, "bin"); mkdirSync(bin);
  const fakeNode = join(bin, "node");
  writeFileSync(fakeNode, '#!/bin/bash\ncase "$1" in *fail.spec.mjs) printf "controlled failing leaf\\n"; exit 42;; *) exit 0;; esac\n', { mode: 0o755 });
  writeFileSync(join(e2e, "pass.spec.mjs"), "// wrapper control only\n");
  writeFileSync(join(e2e, "fail.spec.mjs"), "// wrapper fault injection only\n");
  const artifact = join(root, "artifact"); mkdirSync(artifact);
  const run = spawnSync("bash", [join(root, "scripts/test-e2e-extension.sh"), "--spec", "tests/e2e/pass.spec.mjs", "--spec", "tests/e2e/fail.spec.mjs"], { encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, EXTENSION_PATH: artifact } });
  assert.equal(run.status, 42, `Leaf failure must survive the wrapper: ${run.stdout}\n${run.stderr}`);
});

test("shell wrapper refuses an explicitly empty selection", () => {
  const { root } = mirror();
  copyFileSync(join(ROOT, "scripts/test-e2e-extension.sh"), join(root, "scripts/test-e2e-extension.sh"));
  const bin = join(root, "bin"); mkdirSync(bin);
  writeFileSync(join(bin, "node"), "#!/bin/bash\nexit 0\n", { mode: 0o755 });
  const artifact = join(root, "artifact"); mkdirSync(artifact);
  const run = spawnSync("bash", [join(root, "scripts/test-e2e-extension.sh")], { encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, EXTENSION_PATH: artifact, E2E_SPECS: "" } });
  assert.notEqual(run.status, 0, `An empty suite is not green: ${run.stdout}\n${run.stderr}`);
});
