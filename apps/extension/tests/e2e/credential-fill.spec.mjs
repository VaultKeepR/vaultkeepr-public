


























import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = join(__dirname, "..", "..", "dist");
const CONTENT_JS = readFileSync(join(DIST_DIR, "content.js"), "utf-8");

let passed = 0;
let failed = 0;
function pass(name, detail = "") {
  passed++;
  console.log(`  \x1b[32m✓\x1b[0m ${name}${detail ? "  " + detail : ""}`);
}
function fail(name, detail = "") {
  failed++;
  console.log(`  \x1b[31m✗\x1b[0m ${name}${detail ? "  " + detail : ""}`);
}

async function withFreshPage(browser, fn, testUrl) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  const fakeEntries = [
  {
    id: "test-1",
    url: testUrl,
    username: "test.user@example.com",
    password: "TestPassword123!"
  }];

  await page.addInitScript((entries) => {


    const w = window;
    if (typeof w.chrome === "undefined") {
      w.chrome = {
        runtime: {
          id: "test-extension-id",
          sendMessage: (msg, cb) => {
            if (msg && msg.type === "GET_VAULT_ENTRIES") {
              setTimeout(() => cb({ entries, locked: false }), 0);
            } else {
              setTimeout(() => cb({ ok: true }), 0);
            }
            return true;
          },
          onMessage: {
            addListener: () => {},
            removeListener: () => {}
          },
          lastError: undefined
        },
        storage: { local: { get: (k, cb) => cb({}), set: (k, cb) => cb && cb() } },
        action: { openPopup: () => Promise.resolve() }
      };
    }
  }, fakeEntries);
  await page.addInitScript((code) => {
    const script = document.createElement("script");
    script.textContent = code;
    if (document.documentElement) {
      document.documentElement.appendChild(script);
    } else {
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.appendChild(script);
      });
    }
  }, CONTENT_JS);
  try {
    await fn(page, pageErrors);
  } finally {
    await context.close();
  }
}

const LOGIN_FORM_HTML = `
  <html>
    <body>
      <h1>Sign in</h1>
      <form>
        <input type="email" name="email" id="email" placeholder="Email" autocomplete="email">
        <input type="password" name="password" id="password" placeholder="Password" autocomplete="current-password">
        <button type="submit">Sign in</button>
      </form>
    </body>
  </html>
`;

async function isOverlayOpen(page) {
  return page.evaluate(() => {
    const root = document.querySelector("[data-vk-isolated-host='1']");
    return !!root?.shadowRoot?.querySelector("[role='dialog']");
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });




  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(LOGIN_FORM_HTML);
  });
  await new Promise((resolve) => server.listen(8765, resolve));
  const closeServer = () =>
  new Promise((resolve) => server.close(() => resolve()));

  const TEST_URL = `http://localhost:8765/login`;

  try {



    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(TEST_URL);
        await page.waitForTimeout(2000);
        await page.click("input#password");
        await page.waitForTimeout(1500);
        const open = await isOverlayOpen(page);
        if (open) {
          pass("Overlay opens on password field focus");
        } else {
          fail("Overlay opens on password field focus", "overlay not open after click");
        }
      } catch (e) {
        fail("Overlay opens on password field focus", e.message);
      }
    }, TEST_URL);




    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(TEST_URL);
        await page.waitForTimeout(2000);
        await page.click("input#password");
        await page.waitForTimeout(1500);
        if (!(await isOverlayOpen(page))) {
          fail("Overlay survives mousedown on its own content", "overlay not open");
          return;
        }
        const box = await page.evaluate(() => {
          const root = document.querySelector("[data-vk-isolated-host='1']");
          const dialog = root?.shadowRoot?.querySelector("[role='dialog']");
          if (!dialog) return null;
          const r = dialog.getBoundingClientRect();
          return { x: r.x + 40, y: r.y + 30 };
        });
        if (!box) {
          fail("Overlay survives mousedown on its own content", "no dialog box");
          return;
        }
        await page.mouse.move(box.x, box.y);
        await page.mouse.down();
        await page.waitForTimeout(300);
        const stillOpen = await isOverlayOpen(page);
        await page.mouse.up();
        if (stillOpen) {
          pass("Overlay survives a mousedown on its own content (composedPath fix)");
        } else {
          fail("Overlay survives a mousedown on its own content",
          "overlay closed on mousedown over its own content");
        }
      } catch (e) {
        fail("Overlay survives a mousedown on its own content", e.message);
      }
    }, TEST_URL);




    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(TEST_URL);
        await page.waitForTimeout(2000);
        await page.click("input#password");
        await page.waitForTimeout(1500);
        if (!(await isOverlayOpen(page))) {
          fail("Clicking a credential fills the form", "overlay not open");
          return;
        }

        const buttonBox = await page.evaluate(() => {
          const root = document.querySelector("[data-vk-isolated-host='1']");
          const dialog = root?.shadowRoot?.querySelector("[role='dialog']");
          if (!dialog) return null;
          const entry = dialog.querySelector("[data-vk-login-entry]");
          const target = entry || dialog.querySelector("button");
          if (!target) return null;
          const r = target.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return null;
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        });
        if (!buttonBox) {
          fail("Clicking a credential fills the form", "no clickable button in overlay");
          return;
        }
        await page.mouse.click(buttonBox.x, buttonBox.y);
        await page.waitForTimeout(500);
        const fieldsFilled = await page.evaluate(() => {
          const email = document.getElementById("email");
          const password = document.getElementById("password");
          return {
            email: email?.value || "",
            password: password?.value || ""
          };
        });
        if (fieldsFilled.email && fieldsFilled.password) {
          pass("Clicking a credential fills the form fields",
          `(email="${fieldsFilled.email}", password="${fieldsFilled.password.slice(0, 4)}***")`);
        } else {
          fail("Clicking a credential fills the form",
          `(email="${fieldsFilled.email}", password="${fieldsFilled.password}")`);
        }
      } catch (e) {
        fail("Clicking a credential fills the form", e.message);
      }
    }, TEST_URL);



    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(TEST_URL);
        await page.waitForTimeout(2000);
        await page.click("input#password");
        await page.waitForTimeout(1500);
        if (!(await isOverlayOpen(page))) {
          fail("Clicking outside the overlay still closes it", "overlay not open");
          return;
        }

        await page.mouse.click(20, 20);
        await page.waitForTimeout(500);
        const closed = !(await isOverlayOpen(page));
        if (closed) {
          pass("Clicking outside the overlay still closes it");
        } else {
          fail("Clicking outside the overlay still closes it",
          "overlay stayed open after outside click");
        }
      } catch (e) {
        fail("Clicking outside the overlay still closes it", e.message);
      }
    }, TEST_URL);





    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(TEST_URL);
        await page.waitForTimeout(2000);
        await page.click("input#password");
        await page.waitForTimeout(1500);
        if (!(await isOverlayOpen(page))) {
          fail("Clicking the anchor field keeps the overlay open", "overlay not open");
          return;
        }

        await page.click("input#password");
        await page.waitForTimeout(500);
        const stillOpen = await isOverlayOpen(page);
        if (stillOpen) {
          pass("Clicking the anchor field keeps the overlay open");
        } else {
          fail("Clicking the anchor field keeps the overlay open",
          "overlay closed on anchor click");
        }
      } catch (e) {
        fail("Clicking the anchor field keeps the overlay open", e.message);
      }
    }, TEST_URL);



    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(TEST_URL);
        await page.waitForTimeout(2000);
        await page.click("input#password");
        await page.waitForTimeout(1500);
        if (!(await isOverlayOpen(page))) {
          fail("Press+release on overlay content", "overlay not open");
          return;
        }
        const box = await page.evaluate(() => {
          const root = document.querySelector("[data-vk-isolated-host='1']");
          const dialog = root?.shadowRoot?.querySelector("[role='dialog']");
          if (!dialog) return null;
          const r = dialog.getBoundingClientRect();
          return { x: r.x + 40, y: r.y + 15 };
        });
        if (!box) {
          fail("Press+release on overlay content", "no dialog box");
          return;
        }
        await page.mouse.move(box.x, box.y);
        await page.mouse.down();
        await page.waitForTimeout(200);
        const openAtMousedown = await isOverlayOpen(page);
        await page.mouse.up();
        await page.waitForTimeout(200);
        const openAtMouseup = await isOverlayOpen(page);
        if (openAtMousedown && openAtMouseup) {
          pass("Press+release on overlay content keeps it open",
          `(mousedown=${openAtMousedown}, mouseup=${openAtMouseup})`);
        } else {
          fail("Press+release on overlay content keeps it open",
          `(mousedown=${openAtMousedown}, mouseup=${openAtMouseup})`);
        }
      } catch (e) {
        fail("Press+release on overlay content keeps it open", e.message);
      }
    }, TEST_URL);

  } finally {
    await closeServer();
  }

  await browser.close();
  console.log("");
  console.log(`  Results: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
  process.exit(0);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});