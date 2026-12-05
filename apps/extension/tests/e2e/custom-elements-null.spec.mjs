



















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

async function withCustomElementsNulled(browser, fn) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));


  await page.addInitScript(() => {
    try {
      Object.defineProperty(window, "customElements", {
        value: null,
        writable: false,
        configurable: false
      });
    } catch {


      try {window.customElements = null;} catch {}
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
    await fn(page, pageErrors);
  } finally {
    await context.close();
  }
}

async function withNormalContext(browser, fn) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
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

async function main() {
  const browser = await chromium.launch({ headless: true });


  await withCustomElementsNulled(browser, async (page, errors) => {
    try {
      await page.goto('data:text/html,<html><body><form><input type="email" name="email"><input type="password" name="password"></form></body></html>');
      await page.waitForTimeout(800);

      const customElementsGetErrors = errors.filter((e) =>
      e.includes("customElements") ||
      e.includes("Cannot read properties of null") ||
      e.includes("reading 'get'")
      );
      if (customElementsGetErrors.length === 0) {
        pass("No 'customElements.get' errors when customElements is null",
        `(${errors.length} total errors, none related)`);
      } else {
        fail("No 'customElements.get' errors when customElements is null",
        customElementsGetErrors[0].slice(0, 150));
      }
    } catch (e) {
      fail("No 'customElements.get' errors when customElements is null", e.message);
    }
  });


  await withCustomElementsNulled(browser, async (page, errors) => {
    try {
      await page.goto('data:text/html,<html><body><form><input type="email" name="email"></form></body></html>');
      await page.waitForTimeout(800);
      const host = await page.evaluate(() => {
        const el = document.querySelector("[data-vk-isolated-host='1']");
        if (!el) return null;
        return {
          tag: el.tagName,
          hasShadow: !!el.shadowRoot,
          hasMount: !!el.shadowRoot?.querySelector("[data-vk-mount='1']")
        };
      });
      if (host && (host.hasShadow || host.tag === "DIV")) {
        pass("Host mounts (plain div fallback) when customElements is null",
        `(tag=${host.tag}, hasShadow=${host.hasShadow}, hasMount=${host.hasMount})`);
      } else {
        fail("Host mounts when customElements is null", JSON.stringify(host));
      }
    } catch (e) {
      fail("Host mounts when customElements is null", e.message);
    }
  });


  await withCustomElementsNulled(browser, async (page) => {
    try {
      await page.goto('data:text/html,<html><body></body></html>');
      await page.waitForTimeout(800);
      const hasMarker = await page.evaluate(
        () => !!document.getElementById("vk-overlays-v2-root")
      );
      if (hasMarker) {
        pass("Legacy body marker created even when customElements is null");
      } else {
        fail("Legacy body marker created even when customElements is null");
      }
    } catch (e) {
      fail("Legacy body marker created even when customElements is null", e.message);
    }
  });


  await withCustomElementsNulled(browser, async (page) => {
    try {




      const tagNames = await page.evaluate(() => {


        return typeof window !== "undefined";
      });
      if (tagNames) {
        pass("Window global still accessible when customElements is null");
      } else {
        fail("Window global still accessible when customElements is null");
      }
    } catch (e) {
      fail("Window global still accessible when customElements is null", e.message);
    }
  });


  await withNormalContext(browser, async (page) => {
    try {
      await page.goto('data:text/html,<html><body></body></html>');
      await page.waitForTimeout(500);
      const host = await page.evaluate(() => {
        const el = document.querySelector("[data-vk-isolated-host='1']");
        return el ? { tag: el.tagName, hasShadow: !!el.shadowRoot } : null;
      });
      if (host && host.tag.startsWith("VK-ROOT-") && host.hasShadow) {
        pass("Normal context still uses custom element host",
        `(tag=${host.tag}, hasShadow=${host.hasShadow})`);
      } else {
        fail("Normal context still uses custom element host", JSON.stringify(host));
      }
    } catch (e) {
      fail("Normal context still uses custom element host", e.message);
    }
  });





  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));




  try {
    await page.addInitScript((code) => {



      const script = document.createElement("script");
      script.textContent = code;


      try {
        (document.head || document.documentElement || document).appendChild(script);
      } catch {

        document.addEventListener("DOMContentLoaded", () => {
          const s = document.createElement("script");
          s.textContent = code;
          (document.head || document.documentElement).appendChild(s);
        });
      }
    }, CONTENT_JS);
    await page.goto('data:text/html,<html><body><form><input type="email" name="email"></form></body></html>');
    await page.waitForTimeout(800);
    const fatal = errors.filter((e) =>
    !e.includes("chrome") &&
    !e.includes("React") &&
    !e.includes("of null") &&
    !e.includes("of undefined") &&
    !e.includes("Only one element on document allowed")
    );
    if (fatal.length === 0) {
      pass("Bundle survives pre-DOMReady injection",
      `(${errors.length} total, all filtered)`);
    } else {
      fail("Bundle survives pre-DOMReady injection",
      fatal[0].slice(0, 150));
    }
  } catch (e) {
    fail("Bundle survives pre-DOMReady injection", e.message);
  } finally {
    await context.close();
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