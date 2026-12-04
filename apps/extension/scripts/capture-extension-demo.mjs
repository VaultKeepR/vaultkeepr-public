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
const OUT = path.resolve(__dirname, "..", "public", "ext");

mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`  [shot] ${name}.png`);
}

async function main() {
  console.log("[1] Launching extension...");
  const userDataDir = path.resolve(__dirname, "..", "tmp", "demo-profile");
  mkdirSync(userDataDir, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    channel: "chromium",
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`
    ],
    viewport: { width: 420, height: 700 },
    deviceScaleFactor: 2
  });

  let serviceWorker = null;
  try {
    serviceWorker = await context.waitForEvent("serviceworker", { timeout: 20000 });
  } catch {}
  if (!serviceWorker) serviceWorker = context.serviceWorkers().find((w) => w.url().includes("background"));
  if (!serviceWorker) {
    console.error("FATAL: service worker not found");
    await context.close();
    process.exit(2);
  }
  const extId = new URL(serviceWorker.url()).host;
  console.log("    Extension ID:", extId);

  const popup = await context.newPage();
  popup.on("pageerror", (e) => console.log("    [pageerror]", String(e).slice(0, 160)));

  await popup.goto(`chrome-extension://${extId}/popup.html?demo=1`, { timeout: 20000 });
  await sleep(3500);
  const body = await popup.evaluate(() => document.body.innerText.slice(0, 500));
  console.log("    STATE:", JSON.stringify(body.slice(0, 400)));

  const dismissOverlay = async () => {
    const later = popup.locator('button:has-text("Plus tard"), button:has-text("Later"), button:has-text("Passer"), button:has-text("Skip")').first();
    if (await later.count() && await later.isVisible().catch(() => false)) {
      await later.click({ force: true });
      await sleep(1000);
      return true;
    }
    const skip = popup.locator(".vk-tour-btn--ghost").first();
    if (await skip.count() && await skip.isVisible().catch(() => false)) {
      await skip.click({ force: true });
      await sleep(1000);
      return true;
    }
    return false;
  };

  await dismissOverlay();
  await dismissOverlay();
  await dismissOverlay();
  await sleep(800);

  console.log("[2] Demo vault list...");
  await shot(popup, "01-vault-demo");

  const github = popup.locator('.entry-item, .list-item, .entry-card').filter({ hasText: "GitHub" }).first();
  if (await github.count() && await github.isVisible().catch(() => false)) {
    await github.click();
    await sleep(2500);
    await shot(popup, "02-detail-github");
  } else {
    console.log("    github not found; body:", JSON.stringify((await popup.evaluate(() => document.body.innerText)).slice(0, 300)));
  }

  console.log("[3] Back to list, open Binance (TOTP)...");
  await popup.evaluate(() => {
    const back = document.querySelector('.detail-back-btn, button[aria-label*="Retour"], button[aria-label*="Back"]');
    if (back) (back.closest("button") || back).click();
  });
  await sleep(1500);
  const binance = popup.locator('.entry-item, .list-item, .entry-card').filter({ hasText: "Binance" }).first();
  if (await binance.count() && await binance.isVisible().catch(() => false)) {
    await binance.click();
    await sleep(2500);
    await shot(popup, "03-detail-binance");
  }

  console.log("[4] Generator tool...");
  await popup.evaluate(() => {
    const tab = document.querySelector('.bottom-tab, [class*="bottom-tab"]');
    if (tab) (tab).click();
  });
  const toolsTab = popup.locator('.bottom-tab').filter({ hasText: "Outils" }).first();
  if (await toolsTab.count()) {
    await toolsTab.click();
    await sleep(1500);
    const genBtn = popup.locator('button:has-text("Générateur"), button:has-text("Generator")').first();
    if (await genBtn.count() && await genBtn.isVisible().catch(() => false)) {
      await genBtn.click();
      await sleep(1800);
    }
    await shot(popup, "04-generator");
  } else {
    console.log("    tools tab not found");
  }

  console.log("[5] Search view...");
  await popup.locator('input[placeholder*="echercher"], input[placeholder*="earch"]').first().fill("server");
  await sleep(1200);
  await shot(popup, "05-search");

  await context.close();
  console.log("DONE");
}

main().catch((e) => { console.error(e); process.exit(1); });
