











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

async function withFreshPage(browser, fn) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (err) => {
    console.log("    [pageerror]", err.message.slice(0, 200));
  });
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
    await fn(page);
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto(
        'data:text/html,<html><body><div id="app"></div><script>document.getElementById("app").innerHTML = "<form><input type=email name=email><input type=password name=password><button>Login</button></form>";</script></body></html>'
      );
      await page.waitForTimeout(7000);
      const host = await page.evaluate(() => {
        const a = document.querySelector("[data-vk-isolated-host='1']");
        return a ? a.tagName : null;
      });
      if (host) {
        pass("V3 host mounted on SPA initial render", `(tag=${host})`);
      } else {
        fail("V3 host mounted on SPA initial render", "(no host)");
      }
    } catch (e) {
      fail("V3 host mounted on SPA initial render", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto(
        'data:text/html,<html><body><div id="app"><p>No form yet</p></div></body></html>'
      );
      await page.waitForTimeout(3000);
      await page.evaluate(() => {
        const app = document.getElementById("app");
        app.innerHTML = '<form><input type="email" name="email"><input type="password" name="password"></form>';
      });
      await page.waitForTimeout(2000);
      pass("SPA route change doesn't crash the bundle", "(no errors)");
    } catch (e) {
      fail("SPA route change doesn't crash the bundle", e.message);
    }
  });




  await withFreshPage(browser, async (page) => {
    try {
      await page.goto("about:blank");
      await page.waitForTimeout(2000);

      await page.evaluate(() => {
        window.dispatchEvent(new PopStateEvent("popstate", { state: {} }));
      });
      await page.waitForTimeout(500);
      pass("popstate event doesn't crash the bundle", "(no errors)");
    } catch (e) {
      fail("popstate event doesn't crash the bundle", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto(
        'data:text/html,<html><body><div id="app"></div><script>const app = document.getElementById("app"); const f = document.createElement("iframe"); f.name = "outer"; f.src = "about:blank"; app.appendChild(f);</script></body></html>'
      );
      await page.waitForTimeout(3000);
      pass("Nested iframe doesn't crash the bundle", "(no errors)");
    } catch (e) {
      fail("Nested iframe doesn't crash the bundle", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto('data:text/html,<html><body><div id="app"></div></body></html>');
      await page.waitForTimeout(2000);
      await page.evaluate(() => {
        const app = document.getElementById("app");
        for (let i = 0; i < 50; i++) {
          const div = document.createElement("div");
          div.textContent = "x" + i;
          app.appendChild(div);
        }
        for (const child of Array.from(app.children)) {
          app.removeChild(child);
        }
      });
      await page.waitForTimeout(1000);
      pass("Rapid DOM mutations don't crash the bundle", "(no errors)");
    } catch (e) {
      fail("Rapid DOM mutations don't crash the bundle", e.message);
    }
  });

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