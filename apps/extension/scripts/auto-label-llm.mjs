#!/usr/bin/env node
// Label only hash-bound capture features. No URL-only resume or parse-error labels.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FIELD_TYPES, bindLabels, validateSnapshot, labelsAreCurrent, siteKey } from "../tests/e2e/validation-snapshot.mjs";
const here = dirname(fileURLToPath(import.meta.url));
const PROMPT = `Classify every supplied form and every form-local field. Return only JSON.
Form intent: login, signup, changePassword, checkout, identity, unknown.
Field types: ${FIELD_TYPES.join(", ")}.
Use currentPassword for autocomplete=current-password or explicit current/old password; password only for an unqualified password. Use newPassword for new-password and confirmation. Hidden/honeypot/opt-out fields: ignore. Include negatives, search, captcha and unknown; never omit a field.
The input's formId and field index identify the scope. Preserve every index as an integer. Include each form exactly once in input order and all of its fields.
Output: {"forms":[{"formId":"input formId","intent":"...","confidence":0.95,"fields":[{"index":0,"type":"...","reasoning":"..."}],"honeypotFieldIndices":[],"reasoning":"..."}]}.`;
async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || args[0]?.startsWith("--")) throw new Error("Usage: node scripts/auto-label-llm.mjs [capture-directory]");
  const dir = resolve(args[0] || resolve(here, "../tmp/pilot-capture"));
  const inputPath = join(dir, "captured.json"), outputPath = join(dir, "labeled.json"), progressPath = join(dir, "label-progress.json");
  const data = JSON.parse(readFileSync(inputPath, "utf8"));
  if (!Array.isArray(data.results) || !data.results.length) throw new Error("Zero captured sites to label");
  const sites = data.results, keys = sites.map(siteKey);
  if (new Set(keys).size !== keys.length) throw new Error("Duplicate capture identities");
  // Validate inputs before any billable request.
  for (const site of sites) validateSnapshot(site, dir);
  const old = existsSync(outputPath) ? JSON.parse(readFileSync(outputPath, "utf8")) : { results: [] };
  const current = new Map();
  for (const entry of old.results || []) {
    let key; try { key = siteKey(entry); } catch { continue; }
    if (current.has(key)) throw new Error("Duplicate saved label identities");
    current.set(key, entry);
  }
  const secret = process.env.OPENROUTER_API_KEY;
  const model = process.env.LLM_MODEL || "deepseek/deepseek-v4-flash";
  const endpoint = process.env.LABEL_API_URL || "https://openrouter.ai/api/v1/chat/completions";
  if (process.env.LABEL_API_URL && !["127.0.0.1", "localhost"].includes(new URL(endpoint).hostname)) throw new Error("A test endpoint override must be loopback; refusing API-key exfiltration");
  const results = [], failures = [], done = [];
  const invalidatedResults = [...(old.invalidatedResults || []), ...(old.results || []).filter(entry => !sites.some(site => labelsAreCurrent(site, entry)))];
  for (const site of sites) {
    const key = siteKey(site), saved = current.get(key);
    if (labelsAreCurrent(site, saved)) { results.push(saved); done.push({ key, snapshotHash: site.snapshotHash }); continue; }
    try {
      if (!secret) throw new Error("OPENROUTER_API_KEY required for new/stale snapshot labels");
      const response = await fetch(endpoint, { method: "POST", signal: AbortSignal.timeout(60000), headers: { Authorization: ["Bearer", secret].join(" "), "Content-Type": "application/json", "HTTP-Referer": "https://vaultkeepr.app", "X-Title": "VaultKeepR snapshot labelling" }, body: JSON.stringify({ model, temperature: 0, max_tokens: 8192, response_format: { type: "json_object" }, messages: [{ role: "system", content: PROMPT }, { role: "user", content: JSON.stringify({ url: site.url, finalUrl: site.finalUrl, scenario: site.scenario, step: site.step, snapshotHash: site.snapshotHash, page: site.page, forms: site.forms }) }] }) });
      if (!response.ok) throw new Error(`LLM HTTP ${response.status}`);
      const answer = await response.json(), content = answer.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) throw new Error("Empty LLM response");
      const labels = bindLabels(site, JSON.parse(content));
      results.push({ url: site.url, finalUrl: site.finalUrl, scenario: site.scenario, step: site.step, label: site.label, domain: site.domain, category: site.category, snapshotHash: site.snapshotHash, featuresSha256: site.featuresSha256, artifactAtCapture: site.artifact, labeledAt: new Date().toISOString(), model, labels });
      done.push({ key, snapshotHash: site.snapshotHash });
      console.log(`LABELLED ${site.url} ${site.snapshotHash}`);
    } catch (error) { failures.push({ key, url: site.url, snapshotHash: site.snapshotHash, error: error.message }); console.error(`FAILED ${site.url}: ${error.message}`); }
    writeFileSync(progressPath, JSON.stringify({ done, failed: failures }, null, 2));
    writeFileSync(outputPath, JSON.stringify({ version: 2, model, capturedAt: data.capturedAt, attemptedSites: sites.length, totalSites: results.length, results, failures, invalidatedResults }, null, 2));
  }
  // Also write after an all-resumed run; no missing/old parse-error record is blessed.
  writeFileSync(progressPath, JSON.stringify({ done, failed: failures }, null, 2));
  writeFileSync(outputPath, JSON.stringify({ version: 2, model, capturedAt: data.capturedAt, attemptedSites: sites.length, totalSites: results.length, results, failures, invalidatedResults }, null, 2));
  console.log(`Current snapshot labels: ${results.length}/${sites.length}; failed: ${failures.length}`);
  process.exitCode = failures.length || results.length !== sites.length ? 1 : 0;
}
main().catch(error => { console.error("FATAL:", error.message); process.exitCode = 1; });
