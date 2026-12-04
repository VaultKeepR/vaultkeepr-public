











import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = join(__dirname, "..", "..", "dist");
const FIXTURES_DIR = join(__dirname, "fixtures");
const CONTENT_JS = (() => {
  try {return readFileSync(join(DIST_DIR, "content.js"), "utf-8");}
  catch {return null;}
})();



let passed = 0;
let failed = 0;
const failures = [];

function pass(name, detail = "") {
  passed++;
  console.log(`  \x1b[32m✓\x1b[0m ${name}${detail ? "  " + detail : ""}`);
}
function fail(name, detail = "") {
  failed++;
  failures.push(`${name}: ${detail}`);
  console.log(`  \x1b[31m✗\x1b[0m ${name}${detail ? "  " + detail : ""}`);
}



const fixtures = [
{
  name: "login-simple",
  fills: [
  { type: "FILL", payload: { username: "alice@test.com", password: "hunter2" } }],

  asserts: [
  { selector: "#username", expected: "alice@test.com" },
  { selector: "#password", expected: "hunter2" }]

},
{
  name: "signup",
  fills: [
  {
    type: "FILL",
    payload: {
      username: "bob",
      password: "SignupPass1!",
      newPassword: "SignupPass1!"
    }
  }],

  asserts: [
  { selector: "#email", expected: "bob" },
  { selector: "#username", expected: "bob" },
  { selector: "#new-pw", expected: "SignupPass1!" }]

},
{
  name: "change-password",
  fills: [
  {
    type: "FILL",
    payload: {
      username: "carol",
      oldPassword: "OldSecret!",
      newPassword: "NewSecret!"
    }
  }],

  asserts: [
  { selector: "#current", expected: "OldSecret!" },
  { selector: "#new", expected: "NewSecret!" },
  { selector: "#confirm", expected: "NewSecret!" }]

},
{
  name: "contenteditable",
  fills: [
  { type: "FILL", payload: { username: "dave@test.com", password: "EditorPass1!" } }],

  asserts: [
  { selector: '#login input[name="username"]', expected: "dave@test.com" },
  { selector: '#login input[name="password"]', expected: "EditorPass1!" }]

}];




async function runFixture(browser, fixture) {
  const file = join(FIXTURES_DIR, fixture.name + ".html");
  let html;
  try {
    html = readFileSync(file, "utf-8");
  } catch {
    fail(fixture.name, "Fixture file not found: " + file);
    return;
  }

  const context = await browser.newContext();
  const page = await context.newPage();


  await page.setContent(html);
  if (CONTENT_JS) {
    await page.addScriptTag({ content: CONTENT_JS });
  }


  await page.waitForTimeout(1500);


  for (const fill of fixture.fills) {
    const fillResult = await page.evaluate((payload) => {
      try {
        if (typeof window.__vk_fill === "function") {
          return window.__vk_fill(payload);
        }
        return "__vk_fill not found";
      } catch (e) {
        return "Error: " + e.message;
      }
    }, fill.payload);
    console.log("    fillResult:", JSON.stringify(fillResult));

    await page.waitForTimeout(1500);
  }


  for (const assert of fixture.asserts) {
    try {
      const value = await page.$eval(assert.selector, (el) => el.value);
      if (value === assert.expected) {
        pass(fixture.name + ": " + assert.selector, '= "' + value + '"');
      } else {
        fail(
          fixture.name + ": " + assert.selector,
          'expected "' + assert.expected + '", got "' + value + '"'
        );
      }
    } catch (err) {
      fail(fixture.name + ": " + assert.selector, "selector not found: " + err.message);
    }
  }

  await context.close();
}

async function main() {
  console.log("VaultKeepR Fill-Parity E2E Harness (P2-5)\n");

  if (!CONTENT_JS) {
    console.error("ERROR: dist/content.js not found. Run `node build.js` first.");
    process.exit(1);
  }

  const browser = await chromium.launch({ headless: true });

  for (const fixture of fixtures) {
    console.log("\n" + fixture.name + ":");
    await runFixture(browser, fixture);
  }

  await browser.close();


  console.log("\n" + "=".repeat(50));
  console.log("Results: " + passed + " passed, " + failed + " failed");
  if (failures.length > 0) {
    console.log("\nFailures:");
    for (const f of failures) console.log("  ✗ " + f);
    process.exit(1);
  }
  console.log("\n✓ All fill-parity fixtures passed.");
}

main().catch((err) => {
  console.error("Harness error:", err);
  process.exit(1);
});