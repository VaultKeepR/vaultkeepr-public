import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync, mkdtempSync, copyFileSync, readdirSync, symlinkSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { parse } from "yaml";
const here = dirname(fileURLToPath(import.meta.url)), repo = resolve(here, "../../../.."), extension = resolve(here, "../..");

test("CI principale exécute les unités extension et construit content/background production", () => {
  const workflow = parse(readFileSync(join(repo, ".github/workflows/ci.yml"), "utf8"));
  const steps = Object.values(workflow.jobs).flatMap(job => job.steps || []);
  assert.ok(steps.some(step => /test:unit/.test(step.run || "") && /@vaultkeepr\/extension\b/.test(step.run)), "No extension unit gate");
  assert.ok(steps.some(step => /test:validation/.test(step.run || "")), "No normative oracle/falsification gate");
  assert.ok(steps.some(step => /validate:ci/.test(step.run || "")), "No installed production extension gate");
  assert.ok(steps.some(step => /npm run build --workspace=@vaultkeepr\/extension\b/.test(step.run || "") && step.env?.PROD_PACKAGE === "1" && step.env?.EXTENSION_OUT_DIR), "Popup-only/dev build is not a production content/background build");
  assert.ok(!steps.some(step => step["continue-on-error"] === true || step.env?.STATIC_BG === "1"));
});

test("Field Detection CI couvre les mêmes chemins push/PR et ne valide pas STATIC_BG", () => {
  const text = readFileSync(join(repo, ".github/workflows/field-detection-ci.yml"), "utf8");
  const workflow = parse(text), steps = Object.values(workflow.jobs).flatMap(job => job.steps || []);
  for (const event of ["push", "pull_request"]) {
    assert.ok(workflow.on[event].paths.includes("apps/extension/**"), `Missing ${event} harness/corpus/background path coverage`);
    assert.ok(workflow.on[event].paths.includes("scripts/test-e2e-extension.sh"));
  }
  assert.ok(!/STATIC_BG\s*:\s*["']?1/.test(text));
  assert.ok(steps.some(step => /test:unit/.test(step.run || "")));
  assert.ok(steps.some(step => /test:validation/.test(step.run || "")));
  assert.ok(steps.some(step => /validate:ci/.test(step.run || "")));
});

test("validate-ci préserve l'échec d'un leaf installé, sans smoke-hook qui le remplace", () => {
  const root = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "vk-ci-contract-"));
  mkdirSync(join(root, "scripts")); mkdirSync(join(root, "tests/e2e"), { recursive: true }); mkdirSync(join(root, "artifact"));
  copyFileSync(join(extension, "scripts/validate-ci.mjs"), join(root, "scripts/validate-ci.mjs"));
  for (const file of readdirSync(here).filter(file => /^validation-.*\.mjs$/.test(file) && !file.endsWith(".test.mjs"))) copyFileSync(join(here, file), join(root, "tests/e2e", file));
  symlinkSync(join(repo, "node_modules"), join(root, "node_modules"), "dir");
  writeFileSync(join(root, "tests/e2e/installed-extension.spec.mjs"), "// controlled wrapper fault, not a product test\nprocess.exit(42);\n");
  writeFileSync(join(root, "artifact/manifest.json"), JSON.stringify({ manifest_version: 3, version: "1.0.0", background: { service_worker: "background.js" }, content_scripts: [{ matches: ["http://localhost/*"], js: ["content.js"] }] }));
  writeFileSync(join(root, "artifact/content.js"), "// controlled artifact preflight datum\nvoid 0;\n");
  writeFileSync(join(root, "artifact/background.js"), "// controlled artifact preflight datum\nvoid 0;\n");
  // Legacy validate-ci would attempt a browser/page debug smoke test. Keep that
  // path offline and deliberately fail its launch, so no public navigation occurs.
  const browsers = join(root, "no-browsers");
  const run = spawnSync(process.execPath, [join(root, "scripts/validate-ci.mjs")], { encoding: "utf8", timeout: 30000, env: { ...process.env, EXTENSION_PATH: join(root, "artifact"), PLAYWRIGHT_BROWSERS_PATH: browsers, ACCURACY_THRESHOLD: "" } });
  assert.equal(run.status, 42, `The installed leaf's status must be preserved: ${run.stdout}\n${run.stderr}`);
  writeFileSync(join(root, "tests/e2e/installed-extension.spec.mjs"), "// controlled zero-work success fault, NOT a product test\nprocess.exit(0);\n");
  const empty = spawnSync(process.execPath, [join(root, "scripts/validate-ci.mjs")], { encoding: "utf8", timeout: 30000, env: { ...process.env, EXTENSION_PATH: join(root, "artifact"), OUTPUT_DIR: join(root, "no-measurement"), ACCURACY_THRESHOLD: "" } });
  assert.equal(empty.status, 1, `Exit zero without measured cases must fail closed: ${empty.stdout}\n${empty.stderr}`);
});
