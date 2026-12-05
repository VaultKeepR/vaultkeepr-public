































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

async function withFreshPage(browser, fn, testUrl, fakeEntries) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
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
          onMessage: { addListener: () => {}, removeListener: () => {} },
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

const SIGNUP_FORM_HTML = `
  <html>
    <body>
      <h1>Create your account</h1>
      <form>
        <input type="email" name="email" id="email" placeholder="Email">
        <input type="password" name="password" id="password" placeholder="Password" autocomplete="new-password">
        <input type="password" name="confirm" id="confirm" placeholder="Confirm password" autocomplete="new-password">
        <button type="submit">Sign up</button>
      </form>
    </body>
  </html>
`;

const LOGIN_FORM_HTML = `
  <html>
    <body>
      <h1>Sign in</h1>
      <form>
        <input type="email" name="email" id="email" placeholder="Email">
        <input type="password" name="password" id="password" placeholder="Password">
        <button type="submit">Sign in</button>
      </form>
    </body>
  </html>
`;

async function main() {
  const browser = await chromium.launch({ headless: true });




  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });

    if (req.url?.endsWith("/login")) {
      res.end(LOGIN_FORM_HTML);
    } else {
      res.end(SIGNUP_FORM_HTML);
    }
  });
  await new Promise((resolve) => server.listen(8766, resolve));
  const closeServer = () =>
  new Promise((resolve) => server.close(() => resolve()));

  const SIGNUP_URL = "http://localhost:8766/signup";
  const LOGIN_URL = "http://localhost:8766/login";

  const fakeEntries = [
  {
    id: "signup-1",
    url: SIGNUP_URL,
    username: "new.user@example.com",
    password: "NewUser123!"
  },
  {
    id: "login-1",
    url: LOGIN_URL,
    username: "returning.user@example.com",
    password: "ReturningUser123!"
  }];


  try {

    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(SIGNUP_URL);
        await page.waitForTimeout(2000);
        await page.click("input#password");
        await page.waitForTimeout(1500);








        const dialogInfo = await page.evaluate(() => {
          const root = document.querySelector("[data-vk-isolated-host='1']");
          if (!root?.shadowRoot) return null;
          const dialogs = root.shadowRoot.querySelectorAll("[role='dialog']");
          const titles = [];
          for (const dialog of dialogs) {
            titles.push((dialog.textContent || "").toLowerCase().slice(0, 500));
          }
          return { count: dialogs.length, titles };
        });
        if (!dialogInfo || dialogInfo.count === 0) {
          fail("Signup form shows signup overlay (not login)",
          "no overlay dialog found");
          return;
        }


        const hasLoginOnly = dialogInfo.titles.some((t) => {
          const hasSignIn = t.includes("sign in") || t.includes("connexion");
          const hasSignUp = t.includes("sign up") || t.includes("create account");
          return hasSignIn && !hasSignUp;
        });
        if (!hasLoginOnly) {
          pass("Signup form does NOT show a login-only overlay");
        } else {
          fail("Signup form shows login-only overlay",
          `dialogs: ${JSON.stringify(dialogInfo.titles)}`);
        }
      } catch (e) {
        fail("Signup form shows signup overlay (not login)", e.message);
      }
    }, SIGNUP_URL, fakeEntries);


    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(SIGNUP_URL);
        await page.waitForTimeout(2000);
        await page.focus("input#email");
        await page.waitForTimeout(300);
        await page.click("input#password");
        await page.waitForTimeout(1500);
        const hasLoginOnly = await page.evaluate(() => {
          const root = document.querySelector("[data-vk-isolated-host='1']");
          if (!root?.shadowRoot) return false;
          const all = root.shadowRoot.querySelectorAll("[role='dialog']");
          for (const el of all) {
            const text = (el.textContent || "").toLowerCase();
            if (text.includes("sign in") && !text.includes("sign up")) {
              return true;
            }
          }
          return false;
        });
        if (!hasLoginOnly) {
          pass("Signup form does NOT show the 'Sign in' (login) overlay");
        } else {
          fail("Signup form does NOT show the 'Sign in' (login) overlay",
          "login overlay is open on a signup form");
        }
      } catch (e) {
        fail("Signup form does NOT show the 'Sign in' (login) overlay", e.message);
      }
    }, SIGNUP_URL, fakeEntries);


    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(SIGNUP_URL);
        await page.waitForTimeout(2000);
        await page.click("input#email");
        await page.waitForTimeout(1500);
        const dialogInfo = await page.evaluate(() => {
          const root = document.querySelector("[data-vk-isolated-host='1']");
          if (!root?.shadowRoot) return null;
          const dialogs = root.shadowRoot.querySelectorAll("[role='dialog']");
          const titles = [];
          for (const dialog of dialogs) {
            titles.push((dialog.textContent || "").toLowerCase().slice(0, 500));
          }
          return { count: dialogs.length, titles };
        });
        if (!dialogInfo || dialogInfo.count === 0) {
          fail("Signup form shows signup overlay on email field click",
          "no overlay after email click");
          return;
        }
        const hasLoginOnly = dialogInfo.titles.some((t) => {
          const hasSignIn = t.includes("sign in") || t.includes("connexion");
          const hasSignUp = t.includes("sign up") || t.includes("create account");
          return hasSignIn && !hasSignUp;
        });
        if (!hasLoginOnly) {
          pass("Signup form does NOT show login-only overlay on email click");
        } else {
          fail("Signup form shows login-only overlay on email click",
          `dialogs: ${JSON.stringify(dialogInfo.titles)}`);
        }
      } catch (e) {
        fail("Signup form shows signup overlay on email field click", e.message);
      }
    }, SIGNUP_URL, fakeEntries);


    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(LOGIN_URL);
        await page.waitForTimeout(2000);
        await page.click("input#password");
        await page.waitForTimeout(1500);
        const hasLogin = await page.evaluate(() => {
          const root = document.querySelector("[data-vk-isolated-host='1']");
          if (!root?.shadowRoot) return false;
          const all = root.shadowRoot.querySelectorAll("button, [role='dialog']");
          for (const el of all) {
            const text = (el.textContent || "").toLowerCase();
            if (text.includes("sign in") || text.includes("connexion")) {
              return true;
            }
          }
          return false;
        });
        if (hasLogin) {
          pass("Login form still shows login overlay (regression check)");
        } else {
          fail("Login form still shows login overlay (regression check)",
          "login overlay not found on login form");
        }
      } catch (e) {
        fail("Login form still shows login overlay (regression check)", e.message);
      }
    }, LOGIN_URL, fakeEntries);


    await withFreshPage(browser, async (page) => {
      try {
        await page.goto(SIGNUP_URL);
        await page.waitForTimeout(2000);
        const box = await page.locator("input#password").boundingBox();
        if (!box) {
          fail("Hold-mouse scenario", "no bounding box for password field");
          return;
        }
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        await page.waitForTimeout(1500);
        const dialogsWhileHeld = await page.evaluate(() => {
          const root = document.querySelector("[data-vk-isolated-host='1']");
          if (!root?.shadowRoot) return [];
          const dialogs = root.shadowRoot.querySelectorAll("[role='dialog']");
          return Array.from(dialogs).map((d) =>
          (d.textContent || "").toLowerCase().slice(0, 500)
          );
        });
        await page.mouse.up();
        await page.waitForTimeout(1500);
        const dialogsAfterRelease = await page.evaluate(() => {
          const root = document.querySelector("[data-vk-isolated-host='1']");
          if (!root?.shadowRoot) return [];
          const dialogs = root.shadowRoot.querySelectorAll("[role='dialog']");
          return Array.from(dialogs).map((d) =>
          (d.textContent || "").toLowerCase().slice(0, 500)
          );
        });
        const isLoginOnly = (texts) =>
        texts.some((t) => {
          const hasSignIn = t.includes("sign in") || t.includes("connexion");
          const hasSignUp = t.includes("sign up") || t.includes("create account");
          return hasSignIn && !hasSignUp;
        });
        const loginWhileHeld = isLoginOnly(dialogsWhileHeld);
        const loginAfterRelease = isLoginOnly(dialogsAfterRelease);
        if (!loginWhileHeld && !loginAfterRelease) {
          pass("Hold-mouse-then-release does not show login-only dialog",
          `(held=${dialogsWhileHeld.length} dialogs, released=${dialogsAfterRelease.length} dialogs)`);
        } else {
          fail("Hold-mouse-then-release shows login-only dialog",
          `(loginWhileHeld=${loginWhileHeld}, loginAfterRelease=${loginAfterRelease})`);
        }
      } catch (e) {
        fail("Hold-mouse-then-release keeps signup overlay", e.message);
      }
    }, SIGNUP_URL, fakeEntries);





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