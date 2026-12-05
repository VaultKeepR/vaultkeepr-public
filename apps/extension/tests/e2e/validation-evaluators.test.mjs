import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { sha256, featureHash, bindLabels } from "./validation-snapshot.mjs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const scratch = () => mkdtempSync(join(process.env.TMPDIR || tmpdir(), "vk-eval-contract-"));

test("source scale actually evaluates all bound forms, including card/passwordless and negative scopes", { timeout: 120000 }, () => {
  const dir = scratch();
  const forms = [
    { formId: "top/form-0", fields: [{ id: "email", name: "email", type: "email", autocomplete: "username" }, { id: "pw", name: "password", type: "password", autocomplete: "current-password" }] },
    { formId: "top/form-1", fields: [{ id: "q", name: "q", type: "search", autocomplete: "off" }] },
    { formId: "top/form-2", fields: [{ id: "number", name: "cc-number", type: "text", autocomplete: "cc-number" }, { id: "expiry", name: "cc-exp", type: "text", autocomplete: "cc-exp" }, { id: "cvv", name: "cc-csc", type: "text", autocomplete: "cc-csc" }] }
  ].map(form => ({ ...form, fields: form.fields.map((field, index) => ({ ...field, index, formId: form.formId, fieldId: `${form.formId}/field-${index}`, visible: true, rect: { x: 10, y: 10, width: 120, height: 24 } })) }));
  const html = '<title>Normative scoped forms</title>' + forms.map((form, index) => `<form data-vk-snapshot-form="${form.formId}">${form.fields.map(field => `<input data-vk-snapshot-field="${field.fieldId}" data-vk-snapshot-visible="1" id="${field.id}" name="${field.name}" type="${field.type}" autocomplete="${field.autocomplete}">`).join("")}<button>${["Sign in", "Search", "Pay"][index]}</button></form>`).join("");
  const site = { url: "https://synthetic.invalid/normative-scopes", finalUrl: "https://synthetic.invalid/normative-scopes", domain: "synthetic.invalid", scenario: "normative-not-corpus-data", step: "initial", page: { title: "Normative scoped forms", headings: [] }, forms, htmlFile: "snapshot.html", snapshotHash: sha256(html), featuresSha256: "" };
  site.featuresSha256 = featureHash(site);
  const truth = bindLabels(site, { forms: forms.map((form, index) => ({ intent: ["login", "unknown", "checkout"][index], confidence: 1, fields: form.fields.map(field => ({ index: field.index, type: { email: "username", pw: "currentPassword", q: "search", number: "cardNumber", expiry: "cardExpiry", cvv: "cardCvv" }[field.id] })) })) });
  writeFileSync(join(dir, "snapshot.html"), html);
  writeFileSync(join(dir, "captured.json"), JSON.stringify({ totalSites: 1, results: [site] }));
  writeFileSync(join(dir, "labeled.json"), JSON.stringify({ totalSites: 1, results: [{ ...site, labels: truth }] }));
  const output = join(dir, "source-results.json");
  const run = spawnSync(process.execPath, [join(root, "scripts/scale-eval.mjs"), "--dir", dir, "--output", output], { cwd: root, encoding: "utf8", timeout: 110000 });
  const report = JSON.parse(readFileSync(output, "utf8"));
  assert.deepEqual(report.errors, [], run.stdout + run.stderr);
  assert.equal(report.total, 3, "Every labelled form must be called, not only password forms");
  assert.equal(report.negativeTotal, 1, "Negative labels are not silently excluded");
  assert.deepEqual(report.results.map(result => result.expected), ["login", "unknown", "checkout"]);
  assert.ok(report.sourceBundleSha256, "Actual current source must have been executed");
  assert.equal(run.status, report.passed ? 0 : 1);
});

test("scale replay refuses zero evaluated forms and missing HTML instead of 0/0 green", () => {
  const dir = scratch();
  writeFileSync(join(dir, "labeled.json"), JSON.stringify({ results: [{ url: "https://synthetic.invalid/login", domain: "synthetic.invalid", labels: { forms: [{ intent: "login", confidence: 1, fields: [] }] } }] }));
  const run = spawnSync(process.execPath, [join(root, "scripts/scale-eval.mjs"), "--dir", dir], { cwd: root, encoding: "utf8" });
  assert.equal(run.status, 1, `Missing HTML is not a passing evaluation: ${run.stdout} ${run.stderr}`);
});

test("label evaluator refuses missing hook, labels and snapshot binding instead of unknown/unknown matches", () => {
  const dir = scratch();
  const site = { url: "https://synthetic.invalid/", domain: "synthetic.invalid", label: "oracle missing-data control", page: { title: "", headings: [] }, forms: [{ fields: [{ type: "text", name: "unlabelled" }] }], runtime: { hasHook: false, runtimeFields: [] } };
  writeFileSync(join(dir, "captured.json"), JSON.stringify({ results: [site] }));
  writeFileSync(join(dir, "labeled.json"), JSON.stringify({ results: [{ url: site.url, labels: { forms: [{ intent: "unknown", confidence: 1, fields: [] }] } }] }));
  const run = spawnSync(process.execPath, [join(root, "scripts/eval-vs-labels.mjs"), dir], { cwd: root, encoding: "utf8" });
  assert.equal(run.status, 1, `Absent predictions/labels are not true negatives: ${run.stdout} ${run.stderr}`);
  const report = JSON.parse(readFileSync(join(dir, "errors.json"), "utf8"));
  assert.equal(report.summary.runtime.fieldMatch, 0);
});
