#!/usr/bin/env node
/* global document */
// Field/document lifecycle regressions: first-click picker, email-first signup,
// manual save prompt on SPA/multistep/no-form submits, and negative abstention.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { mockExtensionAPI, hostSelector, syntheticEntries, timeoutMs } from "./validation-browser.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const artifact = resolve(process.env.EXTENSION_PATH || process.env.FILL_EXTENSION_PATH || resolve(HERE, "../../dist"));
const content = readFileSync(resolve(artifact, "content.js"), "utf8");
const pages = {
  "/username-first": `<!doctype html><html><head></head><body><form onsubmit="return false"><label>Email <input id="username" name="username" type="email" autocomplete="username"></label><button type="button">Continue</button></form></body></html>`,
  "/autofocus-login": `<!doctype html><html><head><title>Sign in</title></head><body><form onsubmit="return false"><label>Email <input id="username" name="username" type="email" autocomplete="username" autofocus></label><label>Password <input id="password" name="password" type="password" autocomplete="current-password"></label><button type="submit">Sign in</button></form></body></html>`,
  "/autofocus-username-first": `<!doctype html><html><head><title>Sign in</title></head><body><form onsubmit="return false"><label>Email <input id="username" name="username" type="email" autocomplete="username" autofocus></label><button type="button">Continue</button></form></body></html>`,
  "/signup-email": `<!doctype html><html><head><meta charset="utf-8"><title>Sign Up</title></head><body><form id="signup" action="/signup/email" method="POST"><label for="email">Email</label><input type="email" id="email" name="email" autocomplete="email"><button type="submit">Continue</button></form></body></html>`,
  "/save-multistep": `<!doctype html><html><head><title>Sign in</title></head><body><form id="step1"><label>Email<input id="email" name="email" type="email" autocomplete="username"></label><button type="button" id="next">Continue</button></form><form id="step2" hidden><label>Password<input id="password" name="password" type="password" autocomplete="current-password"></label><button type="button" id="signin">Sign in</button></form><script>next.onclick=()=>{step2.hidden=false;step1.remove();};signin.onclick=()=>{fetch('/api/session',{method:'POST'}).catch(()=>{});};</script></body></html>`,
  "/save-noform": `<!doctype html><html><head><title>Sign in</title></head><body><div><label>Email<input id="email" name="email" type="email" autocomplete="username"></label><label>Password<input id="password" name="password" type="password" autocomplete="current-password"></label><button type="button" id="go">Sign in</button></div><script>go.onclick=()=>{document.title='done';};</script></body></html>`,
  "/negative-search": `<!doctype html><html><head><title>Search</title></head><body><form><label>Search products<input id="q" type="search" name="q"></label><button type="submit">Search</button></form></body></html>`
};
const server = createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api/session") { res.writeHead(200, { "Content-Type": "application/json" }); res.end("{}"); return; }
  const body = pages[(req.url || "").split("?")[0]];
  res.writeHead(body ? 200 : 404, { "Content-Type": "text/html; charset=utf-8" });
  res.end(body || "not found");
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://vk-lifecycle.test:${server.address().port}`;
const results = [];
async function withPage(browser, route, fn) {
  const context = await browser.newContext();
  const entries = syntheticEntries(`${origin}/*`);
  await mockExtensionAPI(context, route === "/save-multistep" || route === "/save-noform" ? [] : entries);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + route, { waitUntil: "load" });
  await page.addScriptTag({ content });
  await page.locator(hostSelector).first().waitFor({ state: "attached", timeout: timeoutMs() });
  await page.waitForTimeout(120);
  try { await fn(page); results.push({ case: route, passed: true, errors }); }
  catch (error) { results.push({ case: route, passed: false, error: error.message, errors }); }
  finally { await context.close(); }
}
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ["--host-resolver-rules=MAP vk-lifecycle.test 127.0.0.1"] });
  await withPage(browser, "/username-first", async page => {
    await page.locator("#username").click();
    await page.locator('[data-vk-isolated-host="1"] [data-vk-login][role="dialog"]').waitFor({ state: "visible", timeout: timeoutMs() });
    await page.locator("[data-vk-login-entry]").first().click();
    await page.waitForFunction(() => document.querySelector("#username").value.includes("user@test.com"), null, { timeout: timeoutMs() });
  });
  for (const route of ["/autofocus-login", "/autofocus-username-first"]) {
    await withPage(browser, route, async page => {
      const active = await page.evaluate(() => document.activeElement?.id);
      if (active !== "username") throw new Error(`Autofocus precondition failed: ${active}`);
      await page.locator("#username").click();
      await page.locator('[data-vk-isolated-host="1"] [data-vk-login][role="dialog"]').waitFor({ state: "visible", timeout: timeoutMs() });
    });
  }
  await withPage(browser, "/signup-email", async page => {
    await page.locator("#email").click();
    await page.locator('[data-vk-isolated-host="1"] [data-vk-signup][role="dialog"]').waitFor({ state: "visible", timeout: timeoutMs() });
    await page.locator("[data-vk-signup-generate]").click();
    await page.locator('[data-vk-isolated-host="1"] [data-vk-generate][role="dialog"]').waitFor({ state: "visible", timeout: timeoutMs() });
    await page.waitForFunction(() => (document.querySelector("#email").value || "").includes("user@test.com"), null, { timeout: timeoutMs() });
  });
  await withPage(browser, "/save-multistep", async page => {
    await page.locator("#email").fill("typed-synthetic@example.invalid");
    await page.locator("#next").click();
    await page.locator("#password").fill("TYPED-ONLY-SECRET-42!");
    await page.locator("#signin").click();
    await page.locator("[data-vk-save-prompt]:visible, [data-vk-isolated-host='1'] [data-vk-save-prompt]:visible").first().waitFor({ state: "visible", timeout: timeoutMs() });
    const hasUser = await page.evaluate((expected) => {
      const host = document.querySelector('[data-vk-isolated-host="1"]');
      const prompt = host?.shadowRoot?.querySelector('[data-vk-save-prompt]');
      if (!prompt) return false;
      const values = [...prompt.querySelectorAll('input')].map(input => input.value || '');
      return values.some(value => value.includes(expected)) || (prompt.textContent || '').includes(expected);
    }, "typed-synthetic@example.invalid");
    if (!hasUser) throw new Error("Save prompt lost the multi-step username");
  });
  await withPage(browser, "/save-noform", async page => {
    await page.locator("#email").fill("noform-synthetic@example.invalid");
    await page.locator("#password").fill("TYPED-NOFORM-SECRET-42!");
    await page.locator("#go").click();
    await page.locator("[data-vk-save-prompt]:visible, [data-vk-isolated-host='1'] [data-vk-save-prompt]:visible").first().waitFor({ state: "visible", timeout: timeoutMs() });
    const hasUser = await page.evaluate((expected) => {
      const host = document.querySelector('[data-vk-isolated-host="1"]');
      const prompt = host?.shadowRoot?.querySelector('[data-vk-save-prompt]');
      if (!prompt) return false;
      const values = [...prompt.querySelectorAll('input')].map(input => input.value || '');
      return values.some(value => value.includes(expected)) || (prompt.textContent || '').includes(expected);
    }, "noform-synthetic@example.invalid");
    if (!hasUser) throw new Error("No-form save prompt lost username");
  });
  await withPage(browser, "/negative-search", async page => {
    await page.locator("#q").click();
    await page.waitForTimeout(700);
    const dialogs = await page.locator('[data-vk-isolated-host="1"] [role="dialog"]').count();
    if (dialogs !== 0) throw new Error("Search field must not open a picker, got " + dialogs);
  });
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
for (const result of results) console.log(`${result.passed ? "PASS" : "FAIL"} ${result.case}${result.passed ? "" : " — " + result.error}`);
const failed = results.filter(result => !result.passed).length;
if (process.env.REPORT_OUT) {
  mkdirSync(dirname(resolve(process.env.REPORT_OUT)), { recursive: true });
  writeFileSync(resolve(process.env.REPORT_OUT), JSON.stringify({ artifact, sourceRevision: process.env.SOURCE_REVISION || null, total: results.length, failed, results }, null, 2));
}
process.exitCode = failed ? 1 : 0;
