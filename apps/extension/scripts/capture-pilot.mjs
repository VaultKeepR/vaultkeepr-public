#!/usr/bin/env node

import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITES_PATH = path.resolve(__dirname, "sites-pilot.json");
const OUTPUT_DIR = path.resolve(__dirname, "..", "tmp", "pilot-capture");
const OUTPUT_JSON = path.join(OUTPUT_DIR, "captured.json");

const SITES = JSON.parse(fs.readFileSync(SITES_PATH, "utf8"));

const stats = { success: 0, failed: 0, skipped: 0 };

function extractPageContext() {
  const pageTitle = document.title || "";
  const headings = [];
  for (const h of document.querySelectorAll("h1, h2, h3")) {
    const t = (h.textContent || "").trim();
    if (t) headings.push(t);
  }
  const metaDesc = document.querySelector('meta[name="description"]');
  const ogTitle = document.querySelector('meta[property="og:title"]');
  const meta = [metaDesc?.getAttribute("content"), ogTitle?.getAttribute("content")].
  filter(Boolean).join(" | ");

  const forms = [];
  const formEls = document.querySelectorAll("form");
  if (formEls.length === 0) {
    forms.push(extractFormless());
  } else {
    for (const form of formEls) {
      forms.push(extractForm(form));
    }
  }

  return { title: pageTitle, headings, meta, url: window.location.href, forms };

  function extractForm(form) {
    const buttonTexts = [];
    for (const btn of form.querySelectorAll('button[type="submit"], input[type="submit"], button:not([type])')) {
      const t = (btn.textContent || btn.value || "").trim();
      if (t) buttonTexts.push(t);
    }

    const fields = [];
    for (const el of form.querySelectorAll("input, textarea, select")) {
      const t = (el.type || "").toLowerCase();
      if (["hidden", "submit", "button", "image", "reset"].includes(t)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const labelEl = document.querySelector(`label[for="${el.id}"]`);
      const labelText = labelEl ? (labelEl.textContent || "").trim() : "";
      const parentLabel = el.closest("label");
      const parentLabelText = parentLabel ? (parentLabel.textContent || "").trim() : "";
      fields.push({
        tagName: el.tagName.toLowerCase(),
        type: t,
        name: el.name || "",
        id: el.id || "",
        autocomplete: el.autocomplete || "",
        placeholder: el.placeholder || "",
        ariaLabel: el.getAttribute("aria-label") || "",
        labelText: labelText || parentLabelText
      });
    }

    return {
      selector: form.id ? `#${form.id}` : form.className ? `.${form.className.split(" ")[0]}` : "form",
      action: form.action || "",
      method: form.method || "get",
      buttonTexts: buttonTexts.slice(0, 5),
      fieldCount: fields.length,
      fields
    };
  }

  function extractFormless() {
    const fields = [];
    for (const el of document.querySelectorAll("input, textarea, select")) {
      const t = (el.type || "").toLowerCase();
      if (["hidden", "submit", "button", "image", "reset"].includes(t)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const labelEl = document.querySelector(`label[for="${el.id}"]`);
      const labelText = labelEl ? (labelEl.textContent || "").trim() : "";
      const parentLabel = el.closest("label");
      const parentLabelText = parentLabel ? (parentLabel.textContent || "").trim() : "";
      fields.push({
        tagName: el.tagName.toLowerCase(),
        type: t,
        name: el.name || "",
        id: el.id || "",
        autocomplete: el.autocomplete || "",
        placeholder: el.placeholder || "",
        ariaLabel: el.getAttribute("aria-label") || "",
        labelText: labelText || parentLabelText
      });
    }
    return {
      selector: "body (formless)",
      action: "",
      method: "",
      buttonTexts: [],
      fieldCount: fields.length,
      fields
    };
  }
}

async function captureSite(browser, site) {
  const { url, label, category } = site;
  const domain = new URL(url).hostname;
  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    extraHTTPHeaders: { "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7" }
  });
  const page = await context.newPage();
  await page.route(/\.(png|jpg|jpeg|gif|svg|webp|ico|woff2?|ttf|eot|mp4|webm)$/, (r) => r.abort());

  process.stdout.write(`  ${(label || domain).padEnd(35)} ... `);

  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(4000);

    const result = await page.evaluate(extractPageContext);

    if (result.forms.every((f) => f.fields.length === 0)) {
      process.stdout.write("skipped (0 fields)\n");
      stats.skipped++;
      await context.close();
      return null;
    }

    stats.success++;
    const total = result.forms.reduce((s, f) => s + f.fields.length, 0);
    process.stdout.write(`${total} fields in ${result.forms.length} form(s)\n`);
    await context.close();

    return {
      capturedAt: new Date().toISOString(),
      url,
      domain,
      label,
      category,
      page: {
        title: result.title,
        headings: result.headings.slice(0, 5),
        meta: result.meta,
        url: result.url
      },
      forms: result.forms
    };
  } catch (err) {
    process.stdout.write(`fail: ${err.message.slice(0, 60)}\n`);
    stats.failed++;
    await context.close();
    return null;
  }
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  console.log("╔══════════════════════════════════════════════════════════════╗");
  console.log("║  VaultKeepR — Pilot Capture (Playwright)     20 sites      ║");
  console.log("╚══════════════════════════════════════════════════════════════╝\n");

  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });

  const results = [];
  for (const site of SITES) {
    const r = await captureSite(browser, site);
    if (r) results.push(r);
  }

  await browser.close();

  const output = { capturedAt: new Date().toISOString(), totalSites: SITES.length, results };
  fs.writeFileSync(OUTPUT_JSON, JSON.stringify(output, null, 2));

  console.log(`\n${"━".repeat(60)}`);
  console.log(`Results: ${stats.success} success, ${stats.failed} failed, ${stats.skipped} skipped`);
  console.log(`Total forms captured: ${results.reduce((s, r) => s + r.forms.length, 0)}`);
  console.log(`Total fields captured: ${results.reduce((s, r) => s + r.forms.reduce((sf, f) => sf + f.fields.length, 0), 0)}`);
  console.log(`Saved to: ${OUTPUT_JSON}`);
}

main().catch((err) => {console.error("\nFatal:", err);process.exit(1);});