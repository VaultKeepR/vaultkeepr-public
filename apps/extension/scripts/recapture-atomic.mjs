#!/usr/bin/env node
// Coherent re-capture, NOT an atomic HTML/features/runtime/LLM transaction.
// Changed snapshot hashes invalidate labels. By default relabelling must succeed;
// --capture-only is an explicit staging operation, not a validation PASS.
import { readFileSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { captureSites } from "../tests/e2e/validation-capture.mjs";
import { validateSnapshot, validateLabelBinding, siteKey } from "../tests/e2e/validation-snapshot.mjs";
const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_BIASED = {
  "www.fastmail.com": "https://www.fastmail.com/signup/", "www.figma.com": "https://www.figma.com/signup", "login.mailchimp.com": "https://login.mailchimp.com/", "www.tumblr.com": "https://www.tumblr.com/login", "account.proton.me": "https://account.proton.me/login", "www.codecademy.com": "https://www.codecademy.com/login", "console.scaleway.com": "https://console.scaleway.com/login", "account.booking.com": "https://account.booking.com/sign-in", "www.linkedin.com": "https://www.linkedin.com/psettings/change-password", "dashboard.stripe.com": "https://dashboard.stripe.com/register", "admin.gandi.net": "https://admin.gandi.net/signup", "supabase.com": "https://supabase.com/dashboard/sign-up", "www.freelancer.com": "https://www.freelancer.com/signup"
};
async function main() {
  const args = process.argv.slice(2), domains = [];
  let dir = resolve(here, "../tmp/scale-capture"), captureOnly = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--capture-only") captureOnly = true;
    else if (args[i] === "--dir") { if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Error("Missing --dir value"); dir = resolve(args[++i]); }
    else if (args[i].startsWith("--")) throw new Error(`Unknown option ${args[i]}`);
    else domains.push(args[i]);
  }
  const selected = domains.length ? domains : Object.keys(DEFAULT_BIASED);
  const sites = selected.map(domain => {
    if (!DEFAULT_BIASED[domain]) throw new Error(`Unknown exact documented recapture URL for ${domain}; no https://domain fallback`);
    return { domain, url: DEFAULT_BIASED[domain], label: domain, scenario: "initial-public-page", step: "initial" };
  });
  const result = await captureSites(sites, { outputDir: dir, extensionPath: resolve(here, "..", process.env.EXTENSION_PATH || "dist"), force: true });
  if (!result.passed) { process.exitCode = 1; return; }
  if (captureOnly) { console.log("Capture-only staging complete; labels are pending, no validated dataset claimed."); return; }
  const label = spawnSync(process.execPath, [join(here, "auto-label-llm.mjs"), dir], { cwd: resolve(here, ".."), stdio: "inherit", env: { ...process.env } });
  if (label.error || label.status !== 0) { console.error("Relabelling failed; old labels remain invalidated, dataset is NOT validated."); process.exitCode = label.status || 1; return; }
  const labeled = JSON.parse(readFileSync(join(dir, "labeled.json"), "utf8"));
  const labels = new Map(labeled.results.map(entry => [siteKey(entry), entry]));
  for (const site of result.results) { validateSnapshot(site, dir); validateLabelBinding(site, labels.get(siteKey(site))); }
  console.log(`Coherent snapshots and labels verified by hash for ${result.results.length} sites (not an atomic transaction).`);
}
main().catch(error => { console.error("FATAL:", error.message); process.exitCode = 1; });
