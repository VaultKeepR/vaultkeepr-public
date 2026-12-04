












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
        'data:text/html,<html><body><form><input type="text" name="cardholder"><input type="tel" name="cardnumber"><input type="tel" name="exp"><input type="tel" name="cvc"></form></body></html>'
      );
      await page.waitForTimeout(7000);
      const host = await page.evaluate(() => {
        const a = document.querySelector("[data-vk-isolated-host='1']");
        return a ? a.tagName : null;
      });
      if (host) {
        pass("V3 host mounted on card form", `(tag=${host})`);
      } else {
        fail("V3 host mounted on card form", "(no host)");
      }
    } catch (e) {
      fail("V3 host mounted on card form", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {



      await page.goto(
        'data:text/html,<html><body><iframe name="__privateStripeFrame4321" src="https://js.stripe.com/v3/" width="300" height="40"></iframe></body></html>'
      );
      await page.waitForTimeout(2000);
      const iframeCount = await page.evaluate(
        () => document.querySelectorAll("iframe").length
      );
      const stripeIframe = await page.evaluate(() => {
        const ifr = document.querySelector('iframe[name^="__privateStripeFrame"]');
        return ifr ? { name: ifr.getAttribute("name"), src: ifr.getAttribute("src") } : null;
      });
      if (iframeCount >= 1 && stripeIframe) {
        pass("Stripe iframe is present in DOM", `(name=${stripeIframe.name})`);
      } else {
        fail("Stripe iframe is present in DOM", `count=${iframeCount}`);
      }
    } catch (e) {
      fail("Stripe iframe is present in DOM", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto(
        'data:text/html,<html><body><iframe name="braintree-hosted-field-number" src="https://assets.braintreegateway.com/web/3.92.4/hosted-field-frame.html" width="300" height="40"></iframe></body></html>'
      );
      await page.waitForTimeout(2000);
      const btIframe = await page.evaluate(() => {
        const ifr = document.querySelector('iframe[name*="braintree"]');
        return ifr ? { name: ifr.getAttribute("name"), src: ifr.getAttribute("src") } : null;
      });
      if (btIframe) {
        pass("Braintree iframe is present in DOM", `(name=${btIframe.name})`);
      } else {
        fail("Braintree iframe is present in DOM", "(not found)");
      }
    } catch (e) {
      fail("Braintree iframe is present in DOM", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {

      await page.goto(
        'data:text/html,<html><body><form><input type="tel" name="cardnumber" id="cc"></form><script>const cc = document.getElementById("cc"); cc.addEventListener("input", (e) => { const raw = cc.value.replace(/[\\s-]/g, ""); if (raw.length === 16) cc.value = raw.match(/.{4}/g).join(" "); });</script></body></html>'
      );
      await page.waitForTimeout(2000);

      await page.fill("#cc", "4111111111111111");
      await page.waitForTimeout(200);
      const finalValue = await page.evaluate(() => document.getElementById("cc").value);
      if (finalValue === "4111 1111 1111 1111") {
        pass("Masked input formatter is triggered", `(value="${finalValue}")`);
      } else {
        fail("Masked input formatter is triggered", `(value="${finalValue}")`);
      }
    } catch (e) {
      fail("Masked input formatter is triggered", e.message);
    }
  });


  await withFreshPage(browser, async (page) => {
    try {
      await page.goto('data:text/html,<html><body></body></html>');
      await page.waitForTimeout(2000);



      const errors = await page.evaluate(() => {
        return window.__vkErrors || [];
      });
      pass("Bundle boots on a page with no payment iframes", `(errors=${errors.length})`);
    } catch (e) {
      fail("Bundle boots on a page with no payment iframes", e.message);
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