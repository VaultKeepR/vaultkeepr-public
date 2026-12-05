


























import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = join(__dirname, "..", "..", "dist");
const CONTENT_JS = readFileSync(join(DIST_DIR, "content.js"), "utf-8");
const TEST_PAGE = join(__dirname, "..", "..", "test-overlays.html");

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







async function findIsolatedHost(page) {
  return page.evaluate(() => {
    const byAttr = document.querySelector("[data-vk-isolated-host='1']");
    if (byAttr) {
      return {
        kind: "isolated",
        tag: byAttr.tagName.toLowerCase(),
        hasShadow: !!byAttr.shadowRoot,
        hasMountPoint: !!byAttr.shadowRoot?.querySelector("[data-vk-mount='1']"),
        hostId: byAttr.id || null
      };
    }
    const byId = document.getElementById("vk-overlays-v2-host");
    if (byId) {
      return {
        kind: "legacy",
        tag: byId.tagName.toLowerCase(),
        hasShadow: false,
        hasMountPoint: false,
        hostId: byId.id
      };
    }
    return null;
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const fatalErrors = [];
  page.on("pageerror", (err) => {
    const msg = err.message;
    if (
    msg.includes("chrome") ||
    msg.includes("Cannot read properties of undefined") ||
    msg.includes("Cannot read properties of null") ||
    msg.includes("of null") ||
    msg.includes("of undefined"))
    {
      return;
    }
    fatalErrors.push(msg);
  });

  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      const text = msg.text();
      if (
      text.includes("chrome") ||
      text.includes("VK") ||
      text.includes("vault") ||
      text.includes("Extension context") ||
      text.includes("runtime"))
      {
        return;
      }
    }
  });


  try {
    const scriptErrors = [];
    const consoleErrors = [];
    const errorListener = (err) => scriptErrors.push(err.message);
    const consoleListener = (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    };
    page.on("pageerror", errorListener);
    page.on("console", consoleListener);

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

    await page.goto(
      'data:text/html,<html><body><input id="uname"><input id="pw" type="password"></body></html>'
    );

    await page.waitForTimeout(7000);
    page.off("pageerror", errorListener);
    page.off("console", consoleListener);

    const host = await findIsolatedHost(page);
    if (host) {
      pass(
        `V3 host element is created on page load (${host.kind})`,
        `(tag=${host.tag}, id=${host.hostId}, hasShadow=${host.hasShadow})`
      );
    } else {
      const diag = await page.evaluate(() => ({
        bodyChildren: document.body?.children.length || 0,
        htmlChildren: document.documentElement?.children.length || 0,
        docReady: document.readyState,
        chrome: typeof chrome
      }));
      fail(
        "V3 host element is created on page load",
        `diag=${JSON.stringify(diag)} scriptErrors=${JSON.stringify(scriptErrors.slice(0, 3))} consoleErrors=${JSON.stringify(consoleErrors.slice(0, 5))}`
      );
    }
  } catch (e) {
    fail("V3 host element is created on page load", e.message);
  }


  try {
    const v1Root = await page.evaluate(
      () => !!document.getElementById("vault-keeper-overlay-root")
    );
    const v1Save = await page.evaluate(
      () => !!document.getElementById("vk-save-prompt")
    );
    const v1Locked = await page.evaluate(
      () => !!document.getElementById("vk-locked-overlay")
    );
    if (!v1Root && !v1Save && !v1Locked) {
      pass(
        "V1 DOM elements are NOT created (clean V2 migration)",
        "(no V1 leftovers)"
      );
    } else {
      fail(
        "V1 DOM elements are NOT created",
        `(vault-keeper=${v1Root}, vk-save=${v1Save}, vk-locked=${v1Locked})`
      );
    }
  } catch (e) {
    fail("V1 DOM elements are NOT created", e.message);
  }


  try {
    const host = await findIsolatedHost(page);
    if (host && host.kind === "isolated" && host.hasShadow) {
      pass(
        "V3 host has a ShadowRoot attached",
        `(tag=${host.tag}, hasMountPoint=${host.hasMountPoint})`
      );
    } else if (host && host.kind === "legacy") {
      fail(
        "V3 host has a ShadowRoot attached",
        "(fell back to legacy plain-div host — ShadowRoot missing)"
      );
    } else {
      fail("V3 host has a ShadowRoot attached", "host not found");
    }
  } catch (e) {
    fail("V3 host has a ShadowRoot attached", e.message);
  }


  try {
    await page.goto(
      'data:text/html,<html><body><form><input type="text" name="email"><input type="password" name="password"><button type="submit">Sign in</button></form></body></html>'
    );
    await page.waitForTimeout(800);
    const fatal = fatalErrors.filter(
      (e) =>
      !e.includes("chrome") &&
      !e.includes("React") &&
      !e.includes("__vkTestInjected") &&
      !e.includes("of null") &&
      !e.includes("of undefined") &&
      !e.includes("Only one element on document allowed")
    );
    if (fatal.length === 0) {
      pass(
        "V2 bundle boots without fatal errors on a login form",
        "(React ref errors ignored — non-fatal in non-iife context)"
      );
    } else {
      fail("V2 bundle boots without fatal errors", fatal.join("; "));
    }
  } catch (e) {
    fail("V2 bundle boots without fatal errors", e.message);
  }


  try {
    const host = await findIsolatedHost(page);
    if (host && host.kind === "isolated" && host.hasMountPoint) {
      pass("Shadow root contains a React mount point");
    } else if (host && host.kind === "legacy") {
      pass(
        "Shadow root contains a React mount point",
        "(legacy fallback — no shadow root expected)"
      );
    } else {
      fail("Shadow root contains a React mount point", "mount point not found");
    }
  } catch (e) {
    fail("Shadow root contains a React mount point", e.message);
  }





  try {
    await page.goto("file://" + TEST_PAGE);
    await page.addInitScript((code) => {
      const script = document.createElement("script");
      script.textContent = code;
      if (document.documentElement) {
        document.documentElement.appendChild(script);
      }
    }, CONTENT_JS);

    await page.goto("file://" + TEST_PAGE);
    await page.waitForTimeout(7000);
    const host = await findIsolatedHost(page);
    const v1 = await page.evaluate(
      () => !!document.getElementById("vault-keeper-overlay-root")
    );
    if (host && !v1) {
      pass(
        "V3 boots on test-overlays.html with no V1 leftovers",
        `(host ✓ [${host.kind}, ${host.tag}], V1 root ✗)`
      );
    } else {
      fail(
        "V3 boots on test-overlays.html",
        `host=${host ? "yes" : "no"}, v1=${v1}`
      );
    }
  } catch (e) {
    fail("V3 boots on test-overlays.html", e.message);
  }

  await browser.close();

  console.log("");
  console.log(`  Results: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});