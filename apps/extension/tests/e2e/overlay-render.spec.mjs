// Rendering is established by a visible typed dialog AND native mouse hit testing,
// followed by complete values. Empty mounts/host markers never establish rendering.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
console.log("Overlay rendering / native interaction (compiled-content fixture probe, not installed MV3)");
const run = spawnSync(process.execPath, [join(here, "fill-metrics.spec.mjs"), "--fixtures", "login-simple,login-shadow-dom,negative-search,negative-newsletter,negative-contact", "--no-retry"], {
  stdio: "inherit", env: { ...process.env, FILL_REPORT_PATH: process.env.E2E_REPORT_DIR ? join(process.env.E2E_REPORT_DIR, "overlay-render.json") : process.env.FILL_REPORT_PATH || "" }
});
if (run.error) console.error(run.error.message);
process.exitCode = run.status ?? 1;
