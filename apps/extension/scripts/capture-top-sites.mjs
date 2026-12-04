#!/usr/bin/env node

















import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION_PATH = path.resolve(__dirname, "..", "dist");
const OUTPUT_FILE = path.resolve(__dirname, "captured-training-data.mjs");




const SITES = [

{ url: "https://github.com/login", label: "GitHub Login" },
{ url: "https://gitlab.com/users/sign_in", label: "GitLab Login" },
{ url: "https://twitter.com/i/flow/login", label: "X/Twitter Login" },
{ url: "https://www.linkedin.com/login", label: "LinkedIn Login" },
{ url: "https://www.reddit.com/login", label: "Reddit Login" },
{ url: "https://stackoverflow.com/users/login", label: "StackOverflow Login" },
{ url: "https://medium.com/signin", label: "Medium Login" },
{ url: "https://www.amazon.fr/ap/signin", label: "Amazon FR Login" },
{ url: "https://www.amazon.com/ap/signin", label: "Amazon US Login" },
{ url: "https://www.ebay.com/signin", label: "eBay Login" },
{ url: "https://www.etsy.com/signin", label: "Etsy Login" },
{ url: "https://checkout.stripe.com/c/pay/cs_test", label: "Stripe Checkout" },
{ url: "https://www.paypal.com/signin", label: "PayPal Login" },
{ url: "https://accounts.google.com/signin", label: "Google Login" },
{ url: "https://login.live.com/", label: "Microsoft Login" },
{ url: "https://www.instagram.com/accounts/login/", label: "Instagram Login" },
{ url: "https://www.facebook.com/login", label: "Facebook Login" },
{ url: "https://wordpress.com/log-in", label: "WordPress Login" },


{ url: "https://www.service-public.fr/compte/se-connecter", label: "Service Public Login" },
{ url: "https://assure.ameli.fr/", label: "Ameli Login" },
{ url: "https://cfspart.impots.gouv.fr/LoginMDP", label: "Impots Login" },
{ url: "https://login.orange.fr/", label: "Orange Login" },
{ url: "https://subscribe.free.fr/login/", label: "Free Login" },
{ url: "https://www.ovh.com/auth/", label: "OVH Login" },
{ url: "https://account.proton.me/login", label: "Proton Login" },


{ url: "https://github.com/settings/security", label: "GitHub Change Password" },
{ url: "https://gitlab.com/-/profile/password/edit", label: "GitLab Change Password" },
{ url: "https://www.reddit.com/settings/security", label: "Reddit Change Password" },


{ url: "https://signup.ebay.com/pa/crte", label: "eBay Signup" },
{ url: "https://www.etsy.com/join", label: "Etsy Join" },
{ url: "https://www.target.com/account", label: "Target Account" },
{ url: "https://github.com/signup", label: "GitHub Signup" },
{ url: "https://gitlab.com/users/sign_up", label: "GitLab Signup" },
{ url: "https://account.proton.me/signup", label: "Proton Signup" },
{ url: "https://www.ovh.com/auth/signup/", label: "OVH Signup" }];



const stats = { success: 0, failed: 0, fields: 0, skippedIframe: 0 };







function guessExpected(field) {
  const { type: ftype, name, id, autocomplete, placeholder, ariaLabel, labelText } = field;
  const ac = (autocomplete || "").toLowerCase();
  const allCtx = [name, id, placeholder, ariaLabel, labelText].filter(Boolean).join(" ").toLowerCase();

  if (ftype === "password") return "password";
  if (ftype === "search" || /search|recherche/i.test(allCtx)) return "ignore";

  const acMap = {
    "username": "login", "email": "email",
    "given-name": "firstName", "family-name": "lastName", "name": "fullName",
    "tel": "phone", "tel-national": "phone",
    "street-address": "address", "address-line1": "address", "address-line2": "address2",
    "postal-code": "zip", "address-level2": "city", "address-level1": "state",
    "country": "country", "country-name": "country",
    "organization": "company",
    "cc-number": "cardNumber", "cc-exp": "cardExpiry", "cc-csc": "cardCvv", "cc-name": "cardHolder",
    "bday": "birthDate", "bday-day": "birthDate", "bday-month": "birthDate", "bday-year": "birthDate",
    "new-password": "password", "current-password": "password",
    "one-time-code": "ignore"
  };
  if (acMap[ac]) return acMap[ac];
  if (ac.startsWith("shipping ")) {
    const base = ac.slice(9);
    if (acMap[base]) return acMap[base];
  }

  if (/captcha|recaptcha|g-recaptcha/i.test(allCtx)) return "ignore";
  if (/newsletter|subscribe|coupon|promo/i.test(allCtx)) return "ignore";

  const patterns = [
  ["email", /email|e-?mail|courriel|mail/i],
  ["login", /user(name|id)?|login|identifiant|pseudo|auth/i],
  ["firstName", /first.?name|pr[eé]nom|given.?name|fname/i],
  ["lastName", /last.?name|nom|family.?name|surname|lname/i],
  ["fullName", /full.?name|nom.?complet/i],
  ["phone", /phone|t[eé]l[eé]phone|mobile|portable|cell|gsm/i],
  ["address", /address|adresse|street|rue|addr/i],
  ["zip", /zip|postal|code.?postal|postcode/i],
  ["city", /city|ville|town|commune|locality/i],
  ["state", /state|province|region|d[eé]partement|county/i],
  ["country", /country|pays/i],
  ["company", /company|entreprise|soci[eé]t[eé]|organization/i],
  ["birthDate", /birth|naissance|dob|birthday/i],
  ["civility", /civili[te]|gender|sex|titre|salut/i],
  ["cardNumber", /card.?number|num[eé]ro.?de.?carte|cc.?num/i],
  ["cardExpiry", /expir[e y]|e[ch][eé]ance|validit[eé]/i],
  ["cardCvv", /cvv|cvc|csc|security.?code/i],
  ["alias", /^alias$/i]];


  for (const [cat, re] of patterns) {
    if (re.test(allCtx)) return cat;
  }

  return "TODO";
}




function formatAsEntry(domain, label, field, guessed) {
  const attrs = {};
  if (field.tagName && field.tagName !== "input") attrs.tagName = field.tagName;
  if (field.type) attrs.type = field.type;
  if (field.name) attrs.name = field.name;
  if (field.id) attrs.id = field.id;
  if (field.autocomplete) attrs.autocomplete = field.autocomplete;
  if (field.placeholder) attrs.placeholder = field.placeholder;
  if (field.ariaLabel) attrs.ariaLabel = field.ariaLabel;
  if (field.labelText) attrs.labelText = field.labelText;
  if (field.labelTopText) attrs.labelTopText = field.labelTopText;

  return `  { label: "${label}", site: "${domain}", attrs: ${JSON.stringify(attrs)}, expected: "${guessed}" },`;
}



async function captureSite(browser, site) {
  const { url, label } = site;
  const domain = new URL(url).hostname;
  const context = await browser.newContext({

    userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    locale: "fr-FR",
    timezoneId: "Europe/Paris",

    extraHTTPHeaders: { "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7" }
  });

  const page = await context.newPage();

  await page.route(/\.(png|jpg|jpeg|gif|svg|webp|ico|woff2?|ttf|eot|mp4|webm)$/, (route) => route.abort());

  process.stdout.write(`  ${domain.padEnd(30)} ... `);

  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });

    await page.waitForTimeout(3000);


    const hasCapture = await page.evaluate(() => {
      return typeof window.__vk_captureFields === "function";
    });

    if (!hasCapture) {

      process.stdout.write("(no capture hook) ");

      const fallback = await page.evaluate(() => {
        const fields = [];
        const inputs = document.querySelectorAll("input, textarea, select");
        for (const inp of inputs) {
          const type = (inp.type || "").toLowerCase();
          if (["hidden", "submit", "button", "image", "reset"].includes(type)) continue;
          const rect = inp.getBoundingClientRect();
          const visible = rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
          if (!visible) continue;
          const labelEl = document.querySelector(`label[for="${inp.id}"]`);
          const labelText = labelEl ? labelEl.textContent.trim() : "";
          fields.push({
            tagName: inp.tagName.toLowerCase(),
            type: inp.type || "",
            name: inp.name || "",
            id: inp.id || "",
            autocomplete: inp.autocomplete || "",
            placeholder: inp.placeholder || "",
            ariaLabel: inp.getAttribute("aria-label") || "",
            labelText
          });
        }
        return { fields, totalFields: fields.length };
      });

      if (fallback.fields.length === 0) {
        process.stdout.write("❌ No fields\n");
        stats.failed++;
        await context.close();
        return [];
      }

      stats.fields += fallback.fields.length;
      stats.success++;
      process.stdout.write(`✅ ${fallback.fields.length} fields (fallback)\n`);


      const existing = readExistingEntries().filter((e) => e.site === domain);

      const newEntries = fallback.fields.filter((f) => {
        const key = `${f.type}:${f.name}:${f.id}`;
        return !existing.some((e) => `${e.attrs.type}:${e.attrs.name}:${e.attrs.id}` === key);
      });

      if (newEntries.length === 0) {
        await context.close();
        return [];
      }

      const entries = newEntries.map((f) => {
        const guessed = guessExpected(f);
        return formatAsEntry(domain, `${label}: ${f.name || f.id || f.type}`, f, guessed);
      });

      await context.close();
      return entries;
    }


    const capture = await page.evaluate(() => window.__vk_captureFields());
    if (!capture || !capture.fields || capture.fields.length === 0) {
      process.stdout.write("❌ No fields\n");
      stats.failed++;
      await context.close();
      return [];
    }

    stats.fields += capture.fields.length;
    stats.success++;
    process.stdout.write(`✅ ${capture.fields.length} fields\n`);


    const existing = readExistingEntries().filter((e) => e.site === domain);
    const newFields = capture.fields.filter((f) => {
      const key = `${f.type}:${f.name}:${f.id}`;
      return !existing.some((e) => `${e.attrs.type}:${e.attrs.name}:${e.attrs.id}` === key);
    });

    if (newFields.length === 0) {
      await context.close();
      return [];
    }

    const entries = newFields.map((f) => {
      const guessed = guessExpected(f);
      return formatAsEntry(domain, `${label}: ${f.name || f.id || f.type}`, f, guessed);
    });

    await context.close();
    return entries;
  } catch (err) {
    process.stdout.write(`❌ ${err.message.slice(0, 50)}\n`);
    stats.failed++;
    await context.close();
    return [];
  }
}

function readExistingEntries() {

  try {
    const content = fs.readFileSync(OUTPUT_FILE, "utf8");
    const sites = [...content.matchAll(/site:\s*"([^"]+)"/g)].map((m) => m[1]);
    const labels = [...content.matchAll(/label:\s*"([^"]+)"/g)].map((m) => m[1]);
    const attrs = [...content.matchAll(/attrs:\s*(\{[^}]+\})/g)].map((m) => {
      try {
        return JSON.parse(m[1].replace(/'/g, '"'));
      } catch {
        return {};
      }
    });
    return labels.map((label, i) => ({ label, site: sites[i] || "", attrs: attrs[i] || {} }));
  } catch {
    return [];
  }
}

async function main() {
  console.log("╔══════════════════════════════════════════════════════════════╗");
  console.log("║  VaultKeepR — Top Sites Field Capture (Playwright)         ║");
  console.log("║  Visits " + SITES.length + " sites, captures form fields via content script     ║");
  console.log("╚══════════════════════════════════════════════════════════════╝\n");


  const browser = await chromium.launch({
    headless: true,
    args: [
    `--disable-extensions-except=${EXTENSION_PATH}`,
    `--load-extension=${EXTENSION_PATH}`,
    "--no-sandbox",
    "--disable-dev-shm-usage"]

  });

  let allEntries = [];
  for (const site of SITES) {
    const entries = await captureSite(browser, site);
    allEntries.push(...entries);
  }

  await browser.close();


  console.log(`\n${"━".repeat(60)}`);
  console.log(
    `📊 Results: ${stats.success}/${stats.failed + stats.success} sites, ${stats.fields} fields captured`
  );
  console.log(`   New unique entries: ${allEntries.length}\n`);


  if (allEntries.length > 0) {
    const header =
    "// Auto-generated by capture-top-sites.mjs — " +
    new Date().toISOString().split("T")[0] +
    "\n" +
    "// REVIEW EXPECTED VALUES BEFORE MERGING INTO TRAINING_DATASET\n" +
    "// Entries marked 'TODO' need manual classification.\n\n" +
    "export const CAPTURED_DATASET = [\n";
    const footer = "\n];\n";

    fs.writeFileSync(OUTPUT_FILE, header + allEntries.join("\n") + footer);
    console.log(`💾 Saved ${allEntries.length} entries to ${path.relative(path.resolve(__dirname, ".."), OUTPUT_FILE)}`);
    console.log("   ⚠️  Fields marked 'TODO' need manual review before use.\n");
  } else {
    console.log("No new entries captured.\n");
  }


  if (allEntries.length > 0) {
    console.log("📋 New training entries:\n");
    console.log(allEntries.join("\n"));
    console.log();
  }


  process.stdout.write("⏳ Running validation... ");
  const validationResult = "Run window.__vk_validateScoring() in browser console after merging entries.";
  console.log(validationResult);
}

main().catch((err) => {
  console.error("\n❌ Fatal error:", err);
  process.exit(1);
});