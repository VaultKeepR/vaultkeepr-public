












import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = join(__dirname, "..", "..", "dist");
const CONTENT_JS = readFileSync(join(DIST_DIR, "content.js"), "utf-8");
const WAIT_MS = 7000;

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
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      console.log(`    [${msg.type()}]`, msg.text().slice(0, 200));
    }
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

async function findIsolatedHost(page) {
  return page.evaluate(() => {
    const byAttr = document.querySelector("[data-vk-isolated-host='1']");
    if (byAttr) {
      return {
        kind: "isolated",
        tag: byAttr.tagName.toLowerCase(),
        hasShadow: !!byAttr.shadowRoot,
        hasMountPoint: !!byAttr.shadowRoot?.querySelector("[data-vk-mount='1']")
      };
    }
    return null;
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto(
        'data:text/html,<html><body><form><input type="email" name="email" id="em"><input type="password" name="password" id="pw"><button type="submit">Sign in</button></form></body></html>'
      );
      await page.waitForTimeout(WAIT_MS);
      const host = await findIsolatedHost(page);
      if (host) {
        pass("V3 host mounted on email+password form", `(tag=${host.tag})`);
      } else {
        fail("V3 host mounted on email+password form", "(no host found)");
      }
    } catch (e) {
      fail("V3 host mounted on email+password form", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto(
        'data:text/html,<html><body><form><input type="text" name="email" id="em"><input type="password" name="password" id="pw"><input type="text" name="honeypot" id="hp" style="position:absolute;left:-9999px" value="0"><button type="submit">Sign in</button></form></body></html>'
      );
      await page.waitForTimeout(WAIT_MS);
      const honeypotField = await page.evaluate(() => {
        const el = document.getElementById("hp");
        return el ? { name: el.getAttribute("name"), value: el.value } : null;
      });
      if (honeypotField && honeypotField.name === "honeypot") {
        pass("Honeypot field is preserved in DOM (not removed)", `(name=${honeypotField.name})`);
      } else {
        fail("Honeypot field is preserved in DOM", "(field missing)");
      }
    } catch (e) {
      fail("Honeypot field is preserved in DOM", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto(
        'data:text/html,<html><body><div id="vault-keeper-overlay-root" style="position:absolute"></div><div id="vk-save-prompt" style="position:absolute"></div></body></html>'
      );
      await page.waitForTimeout(WAIT_MS);
      const leftovers = await page.evaluate(() => ({
        root: !!document.getElementById("vault-keeper-overlay-root"),
        save: !!document.getElementById("vk-save-prompt")
      }));
      if (!leftovers.root && !leftovers.save) {
        pass("V1 leftovers are cleaned up on injection", "(both removed)");
      } else {
        fail("V1 leftovers are cleaned up on injection", `root=${leftovers.root}, save=${leftovers.save}`);
      }
    } catch (e) {
      fail("V1 leftovers are cleaned up on injection", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto(
        'data:text/html,<html><body><div id="host"></div><script>const h = document.getElementById("host"); const sr = h.attachShadow({mode: "open"}); sr.innerHTML = "<form><input type=email name=email><input type=password name=password><button>Go</button></form>";</script></body></html>'
      );
      await page.waitForTimeout(WAIT_MS);
      const host = await findIsolatedHost(page);
      if (host) {
        pass("V3 host mounted on page with Shadow DOM form", `(tag=${host.tag})`);
      } else {
        fail("V3 host mounted on page with Shadow DOM form", "(no host found)");
      }
    } catch (e) {
      fail("V3 host mounted on page with Shadow DOM form", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto(
        'data:text/html,<html><body><form><input type="email" name="email1"><input type="password" name="pw1"><button>A</button></form><form><input type="text" name="user2"><input type="password" name="pw2"><button>B</button></form></body></html>'
      );
      await page.waitForTimeout(WAIT_MS);
      const hostCount = await page.evaluate(
        () => document.querySelectorAll("[data-vk-isolated-host='1']").length
      );
      if (hostCount === 1) {
        pass("Single V3 host on page with multiple forms", "(count=1)");
      } else {
        fail("Single V3 host on page with multiple forms", `(count=${hostCount})`);
      }
    } catch (e) {
      fail("Single V3 host on page with multiple forms", e.message);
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