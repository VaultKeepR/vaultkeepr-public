import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION_PATH = path.resolve(__dirname, "..", "dist");
const OUT = path.resolve(__dirname, "..", "public", "ext");
const DEMO_PAGE = path.resolve(__dirname, "..", "demo", "github-login.html");

mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(readFileSync(DEMO_PAGE));
  });
  return new Promise((resolve) => {
    server.listen(8877, "127.0.0.1", () => resolve(server));
  });
}

async function main() {
  const server = await startServer();
  console.log("[fill] Demo login page: http://127.0.0.1:8877");

  const userDataDir = path.resolve(__dirname, "..", "tmp", "demo-fill");
  mkdirSync(userDataDir, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    channel: "chromium",
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`
    ],
    viewport: { width: 1100, height: 800 },
    deviceScaleFactor: 2
  });

  let sw = null;
  try { sw = await context.waitForEvent("serviceworker", { timeout: 20000 }); } catch {}
  if (!sw) sw = context.serviceWorkers().find((w) => w.url().includes("background"));
  if (!sw) throw new Error("Service worker not found");
  const extId = new URL(sw.url()).host;

  console.log("[fill] Opening GitHub login page...");
  const loginPage = await context.newPage();
  await loginPage.goto("http://127.0.0.1:8877", { timeout: 20000 });
  await sleep(2500);
  await loginPage.bringToFront();

  const hasForm = await loginPage.evaluate(() => {
    return document.querySelector("input[type=password]") !== null;
  });
  console.log("[fill] Login form present:", hasForm);

  console.log("[fill] Opening demo popup (premium)...");
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html?demo=premium`, { timeout: 20000 });
  await sleep(3500);

  await loginPage.bringToFront();
  await sleep(800);
  await loginPage.screenshot({ path: `${OUT}/fill-00-before.png` });
  console.log("  [shot] fill-00-before.png");

  console.log("[fill] Dismissing overlays in popup...");
  for (let i = 0; i < 3; i++) {
    const later = popup.locator('button:has-text("Plus tard"), button:has-text("Later"), button:has-text("Passer"), button:has-text("Skip")').first();
    if (await later.count() && await later.isVisible().catch(() => false)) {
      await later.click({ force: true });
      await sleep(800);
    } else break;
  }

  console.log("[fill] Opening GitHub entry...");
  const git = popup.locator('.entry-item, .list-item, .entry-card').filter({ hasText: "GitHub" }).first();
  if (await git.count() && await git.isVisible().catch(() => false)) {
    await git.click();
    await sleep(2000);
  } else {
    console.log("[fill] GitHub entry not found, dumping:", JSON.stringify((await popup.evaluate(() => document.body.innerText)).slice(0, 200)));
  }

  console.log("[fill] Clicking Remplir/fill button...");
  const fillBtn = popup.locator('button:has-text("Remplir"), button:has-text("Fill")').first();
  if (await fillBtn.count() && await fillBtn.isVisible().catch(() => false)) {
    await fillBtn.click({ force: true });
    await sleep(2500);
    console.log("[fill] Fill clicked");

    const username = await loginPage.inputValue("#login_field");
    const password = await loginPage.inputValue("#password");
    console.log(
      "[fill] Fields filled:",
      JSON.stringify({ usernamePresent: Boolean(username), passwordLength: password.length })
    );

    await loginPage.screenshot({ path: `${OUT}/fill-01-after.png` });
    console.log("  [shot] fill-01-after.png");
  } else {
    console.log("[fill] Fill button not found; body:", JSON.stringify((await popup.evaluate(() => document.body.innerText)).slice(0, 150)));
  }

  await context.close();
  server.close();
  console.log("DONE");
}

main().catch((e) => { console.error(e); process.exit(1); });
