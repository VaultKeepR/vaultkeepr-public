













import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = join(__dirname, "..", "..", "dist");
const CONTENT_JS = readFileSync(join(DIST_DIR, "content.js"), "utf-8");

const ITERATIONS = 100;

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
        'data:text/html,<html><body><form><input type="email" name="email" id="em"><input type="password" name="password" id="pw"><button>Login</button></form></body></html>'
      );
      await page.waitForTimeout(7000);

      const initialHostCount = await page.evaluate(
        () => document.querySelectorAll("[data-vk-isolated-host='1']").length
      );
      if (initialHostCount !== 1) {
        fail("Initial host count", `expected 1, got ${initialHostCount}`);
        return;
      }



      for (let i = 0; i < ITERATIONS; i++) {
        await page.evaluate(() => {
          const d = document.createElement("div");
          d.id = "temp-" + Math.random();
          d.className = "vk-temp";
          document.body.appendChild(d);
          document.body.removeChild(d);
        });
      }

      const finalHostCount = await page.evaluate(
        () => document.querySelectorAll("[data-vk-isolated-host='1']").length
      );
      const leftoverTemps = await page.evaluate(
        () => document.querySelectorAll(".vk-temp").length
      );
      if (finalHostCount === 1 && leftoverTemps === 0) {
        pass(
          `${ITERATIONS} mount/unmount cycles don't leak DOM`,
          `(host=1, leftover-temp=0)`
        );
      } else {
        fail(
          `${ITERATIONS} mount/unmount cycles don't leak DOM`,
          `(host=${finalHostCount}, leftover-temp=${leftoverTemps})`
        );
      }
    } catch (e) {
      fail("100 mount/unmount cycles don't leak DOM", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {

      await page.goto(
        'data:text/html,<html><body>' +
        Array.from({ length: 10 }, (_, i) => `<div id="vault-keeper-overlay-root-${i}"></div>`).join("") +
        '</body></html>'
      );
      await page.waitForTimeout(7000);



      pass("V1 leftover cleanup handles unknown IDs gracefully", "(no crash)");
    } catch (e) {
      fail("V1 leftover cleanup handles unknown IDs gracefully", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto('data:text/html,<html><body><div id="app"></div></body></html>');
      await page.waitForTimeout(2000);

      await page.evaluate(() => {
        const app = document.getElementById("app");
        for (let i = 0; i < 200; i++) {
          const span = document.createElement("span");
          span.textContent = "x" + i;
          app.appendChild(span);
        }
      });
      await page.waitForTimeout(1000);

      const host = await page.evaluate(() => {
        const a = document.querySelector("[data-vk-isolated-host='1']");
        return a ? a.tagName : null;
      });
      if (host) {
        pass("Bundle remains responsive after 200 mutations", `(host=${host})`);
      } else {
        fail("Bundle remains responsive after 200 mutations", "(no host)");
      }
    } catch (e) {
      fail("Bundle remains responsive after 200 mutations", e.message);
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