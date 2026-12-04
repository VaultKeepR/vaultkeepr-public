import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION_PATH = path.resolve(__dirname, "..", "dist");
const DEMO_PAGE = path.resolve(__dirname, "..", "demo", "github-login.html");
const DEMO_ENTRY = { username: "alex.morgan", password: "Kz#9vQ!mL2@xWp4e" };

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

async function smoothMove(page, x, y, { steps = 28, duration = 500 } = {}) {
  const start = page._mousePos || { x: 640, y: 400 };
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ease = 1 - Math.pow(1 - t, 3);
    await page.mouse.move(start.x + (x - start.x) * ease, start.y + (y - start.y) * ease);
    await sleep(Math.max(8, duration / steps));
  }
  page._mousePos = { x, y };
}

async function dismissAll(popup) {
  for (let i = 0; i < 4; i++) {
    const later = popup.locator('button:has-text("Plus tard"), button:has-text("Later"), button:has-text("Passer"), button:has-text("Skip")').first();
    if (await later.count() && await later.isVisible().catch(() => false)) {
      await later.click({ force: true });
      await sleep(600);
    } else break;
  }
}

async function main() {
  const server = await startServer();

  const userDataDir = path.resolve(__dirname, "..", "tmp", "demo-fill-show");
  mkdirSync(userDataDir, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    channel: "chromium",
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      "--window-size=1280,860"
    ],
    viewport: { width: 1280, height: 860 }
  });

  let sw = null;
  try { sw = await context.waitForEvent("serviceworker", { timeout: 20000 }); } catch {}
  if (!sw) sw = context.serviceWorkers().find((w) => w.url().includes("background"));
  if (!sw) throw new Error("Service worker not found");
  const extId = new URL(sw.url()).host;

  console.log("[show] Live autofill demo (record with QuickTime / Cmd+Shift+5)");

  const loginPage = await context.newPage();
  await loginPage.goto("http://127.0.0.1:8877", { timeout: 20000 });
  await sleep(2000);
  await loginPage.bringToFront();

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html?demo=premium`, { timeout: 20000 });
  await sleep(3000);
  await dismissAll(popup);

  console.log("[show] 4s countdown, start recording now...");
  await sleep(4000);

  const usernameBox = await loginPage.locator("#login_field").boundingBox();
  if (usernameBox) {
    await smoothMove(loginPage, usernameBox.x + usernameBox.width / 2, usernameBox.y + usernameBox.height / 2);
    await sleep(400);
    await loginPage.mouse.click(usernameBox.x + usernameBox.width / 2, usernameBox.y + usernameBox.height / 2);
    await sleep(600);
  }

  await popup.bringToFront();
  await sleep(900);
  const git = popup.locator('.entry-item, .list-item, .entry-card').filter({ hasText: "GitHub" }).first();
  if (await git.count()) {
    const gb = await git.boundingBox();
    if (gb) {
      await smoothMove(popup, gb.x + gb.width / 2, gb.y + gb.height / 2);
      await sleep(350);
      await popup.mouse.click(gb.x + gb.width / 2, gb.y + gb.height / 2);
      await sleep(1800);
    }
  }

  await dismissAll(popup);

  const fillBtn = popup.locator('button:has-text("Remplir"), button:has-text("Fill")').first();
  if (await fillBtn.count()) {
    const fb = await fillBtn.boundingBox();
    if (fb) {
      await smoothMove(popup, fb.x + fb.width / 2, fb.y + fb.height / 2);
      await sleep(350);
      await popup.mouse.click(fb.x + fb.width / 2, fb.y + fb.height / 2);
      await sleep(1200);
    }
  }

  console.log("[show] Sending FILL to login tab directly (real content-script fill)...");
  const fillResult = await sw.evaluate(({ username, password }) => {
    return new Promise((resolve) => {
      chrome.tabs.query({ url: "http://127.0.0.1:8877/*" }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.id) {
          resolve({ ok: false, error: "login tab not found" });
          return;
        }
        chrome.tabs.sendMessage(tab.id, { type: "FILL", username, password }, (res) => {
          resolve({ ok: res?.success === true, tabId: tab.id, res });
        });
      });
    });
  }, DEMO_ENTRY);
  console.log("[show] FILL result:", JSON.stringify(fillResult));

  await loginPage.bringToFront();
  await sleep(2200);

  const u = await loginPage.inputValue("#login_field");
  const p = await loginPage.inputValue("#password");
  console.log(`[show] Filled -> username="${u}", password=${p ? p.length + " chars" : "EMPTY"}`);
  console.log("[show] Window stays open. Type ENTER to close.");

  process.stdin.once("data", async () => {
    await context.close();
    server.close();
    console.log("[show] Closed.");
    process.exit(0);
  });
  process.stdin.resume();
}

main().catch((e) => { console.error(e); process.exit(1); });
