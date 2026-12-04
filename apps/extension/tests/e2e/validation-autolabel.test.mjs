import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { sha256, featureHash } from "./validation-snapshot.mjs";
const extension = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

async function execute(file, dir, endpoint) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file, dir], { cwd: extension, env: { ...process.env, LABEL_API_URL: endpoint, OPENROUTER_API_KEY: "not-a-secret-normative-loopback-test", LLM_MODEL: "normative-local-stub" } });
    let stdout = "", stderr = "";
    child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
    child.on("error", reject); child.on("close", status => resolve({ status, stdout, stderr }));
  });
}

test("stale URL-only resume and invalid model JSON cannot bless labels as successful", { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "vk-label-resume-"));
  const html = '<form data-vk-snapshot-form="top/form-0"><input data-vk-snapshot-field="top/form-0/field-0" id="field" name="field"></form>';
  const site = { url: "https://synthetic.invalid/normative-stale-label", finalUrl: "https://synthetic.invalid/normative-stale-label", scenario: "normative", step: "initial", label: "Normative local control", domain: "synthetic.invalid", category: "test-only", htmlFile: "snapshot.html", snapshotHash: sha256(html), featuresSha256: "", page: { title: "Synthetic control", headings: [], url: "https://synthetic.invalid/normative-stale-label", meta: "" }, forms: [{ formId: "top/form-0", selector: "form", method: "get", action: "", buttonTexts: [], fields: [{ fieldId: "top/form-0/field-0", formId: "top/form-0", index: 0, tagName: "input", type: "text", id: "field", name: "field" }] }] };
  site.featuresSha256 = featureHash(site);
  writeFileSync(join(dir, "snapshot.html"), html);
  writeFileSync(join(dir, "captured.json"), JSON.stringify({ totalSites: 1, results: [site] }));
  writeFileSync(join(dir, "labeled.json"), JSON.stringify({ totalSites: 1, results: [{ ...site, snapshotHash: "c".repeat(64), labels: { parseError: "historical invalid label" } }] }));
  writeFileSync(join(dir, "label-progress.json"), JSON.stringify({ done: [site.url], failed: [], partial: [] }));
  let requests = 0;
  const server = createServer((req, res) => {
    requests++;
    req.resume();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: "invalid normative JSON" } }] }));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const script = process.env.VALIDATION_BASELINE_AUTO_LABEL || join(extension, "scripts/auto-label-llm.mjs");
    const run = await execute(script, dir, `http://127.0.0.1:${server.address().port}/normative-label`);
    assert.equal(run.status, 1, `A stale URL/parseError is not a labelled snapshot: ${run.stdout} ${run.stderr}`);
    assert.equal(requests, 1, "The stale snapshot must be relabelled despite the old URL-only done marker");
    const labeled = JSON.parse(readFileSync(join(dir, "labeled.json"), "utf8"));
    assert.equal(labeled.totalSites, 0);
    assert.deepEqual(labeled.results, []);
    assert.equal(labeled.failures.length, 1);
    const progress = JSON.parse(readFileSync(join(dir, "label-progress.json"), "utf8"));
    assert.deepEqual(progress.done, []);
    assert.equal(progress.failed.length, 1);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
