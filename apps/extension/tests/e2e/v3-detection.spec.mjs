// Behavioral detection gate. No obsolete globals and no null-hook success branch.
// Fathom/source accuracy is reported separately; this demands usable target UI,
// every expected field and isolation/abstention in a real rendering engine.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const fixtures = ["login-simple", "negative-search", "change-password", "v3-multi-form", "cards-simple", "login-honeypot", "v3-totp", "v3-ads-neighbour", "login-shadow-dom"];
console.log("V3 behavioral detection / fill (compiled-content fixture probe; iframe background routing is not asserted by an absent hook)");
const run = spawnSync(process.execPath, [join(here, "fill-metrics.spec.mjs"), "--fixtures", fixtures.join(","), "--no-retry"], {
  stdio: "inherit", env: { ...process.env, FILL_REPORT_PATH: process.env.E2E_REPORT_DIR ? join(process.env.E2E_REPORT_DIR, "v3-detection.json") : process.env.FILL_REPORT_PATH || "" }
});
if (run.error) console.error(run.error.message);
process.exitCode = run.status ?? 1;
