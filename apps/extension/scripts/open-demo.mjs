import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_DIST } from "./demo-dirs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (!existsSync(DEMO_DIST)) {
  console.error(`Demo build missing at ${DEMO_DIST} — run "npm run build:demo" first.`);
  process.exit(1);
}
const EXTENSION_PATH = DEMO_DIST;
const PREMIUM = process.argv.includes("--premium");
const URL_PARAM = PREMIUM ? "demo=premium" : "demo=1";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const mode = PREMIUM ? "PREMIUM" : "STANDARD";
  console.log(`[demo] Launching extension in ${mode} mode (visible window)...`);
  const userDataDir = path.resolve(__dirname, "..", "tmp", "demo-capture");

  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    channel: "chromium",
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`
    ],
    viewport: { width: 420, height: 700 }
  });

  let serviceWorker = null;
  try {
    serviceWorker = await context.waitForEvent("serviceworker", { timeout: 20000 });
  } catch {}
  if (!serviceWorker) serviceWorker = context.serviceWorkers().find((w) => w.url().includes("background"));
  if (!serviceWorker) {
    console.error("Service worker not found");
    await context.close();
    process.exit(2);
  }
  const extId = new URL(serviceWorker.url()).host;
  const popupUrl = `chrome-extension://${extId}/popup.html?${URL_PARAM}`;
  console.log(`[demo] Popup URL: ${popupUrl}`);

  const popup = await context.newPage();
  await popup.goto(popupUrl, { timeout: 20000 });
  await sleep(3000);
  console.log("[demo] Popup ready. Capture freely. Close window to exit.");
  console.log("[demo] Tip: use --premium for 2FA/TOTP ring display.");
}

main().catch((e) => { console.error(e); process.exit(1); });
