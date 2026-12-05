#!/usr/bin/env node
// Corpus capture — fetch real public pages with Playwright and store their
// rendered DOM for OFFLINE detection evaluation. Runs on the dev box only —
// the extension itself never captures anything (no-log promise).
//
// Usage: npx tsx scripts/corpus-capture.mjs [site-name ...]
// Output: apps/extension/corpus/<intent>--<site>.html + corpus/index.json
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORPUS_DIR = path.resolve(__dirname, "..", "corpus");
fs.mkdirSync(CORPUS_DIR, { recursive: true });

// label: expected detectFormIntent outcome for the MAIN credential-bearing
// form on the page (login | signup | changepassword | checkout | none).
// "none" pages are the false-positive traps: forms WITHOUT passwords that
// used to trigger prompts.
const SITES = [
  { label: "login", name: "github", url: "https://github.com/login" },
  { label: "login", name: "gitlab", url: "https://gitlab.com/users/sign_in" },
  { label: "login", name: "lemonde", url: "https://www.lemonde.fr/connexion/" },
  { label: "login", name: "proton", url: "https://account.proton.me/login" },
  { label: "login", name: "netflix", url: "https://www.netflix.com/fr/login" },
  { label: "login", name: "reddit", url: "https://www.reddit.com/login/" },
  { label: "login", name: "linkedin", url: "https://www.linkedin.com/login" },
  { label: "login", name: "ovh", url: "https://www.ovh.com/auth/" },
  { label: "login", name: "service-public", url: "https://mon.service-public.fr/connexion" },
  { label: "signup", name: "github-join", url: "https://github.com/signup" },
  { label: "signup", name: "proton", url: "https://account.proton.me/signup" },
  { label: "signup", name: "reddit", url: "https://www.reddit.com/register/" },
  { label: "changepassword", name: "github-settings", url: "https://github.com/settings/security" },
  { label: "none", name: "lemonde-newsletter", url: "https://www.lemonde.fr/newsletter/" },
  { label: "none", name: "service-public-contact", url: "https://www.service-public.fr/particuliers/vosdroits/contact" },
  { label: "none", name: "github-search", url: "https://github.com/search" }
];

const only = process.argv.slice(2);
const sites = only.length ? SITES.filter((s) => only.includes(s.name)) : SITES;

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  locale: "fr-FR",
  userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
});

const index = [];
const results = { ok: 0, wall: 0 };
for (const site of sites) {
  const page = await context.newPage();
  const file = path.join(CORPUS_DIR, `${site.label}--${site.name}.html`);
  try {
    const resp = await page.goto(site.url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(3500);
    const finalUrl = page.url();
    if (resp && resp.status() >= 400) throw new Error(`HTTP ${resp.status()}`);
    // Prune the DOM to what a real user can actually SEE: remove elements the
    // browser itself hides (display:none / visibility:hidden / opacity:0) so
    // the offline jsdom replay agrees with production visibility. Also drop
    // script/link/noscript — dead weight for detection replay.
    await page.evaluate(() => {
      const isHidden = (el) => {
        const s = window.getComputedStyle(el);
        return s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) === 0;
      };
      const prune = (root) => {
        for (const el of Array.from(root.querySelectorAll("*"))) {
          if (["SCRIPT", "LINK", "NOSCRIPT", "TEMPLATE", "SVG", "CANVAS", "VIDEO", "AUDIO"].includes(el.tagName)) { el.remove(); continue; }
          try { if (isHidden(el)) el.remove(); } catch {}
        }
      };
      prune(document.body);
      for (const s of Array.from(document.head.querySelectorAll("script, link[rel=stylesheet], noscript"))) s.remove();
    });
    await page.waitForTimeout(300);
    const html = await page.content();
    // Bot walls / challenge pages have almost no DOM: refuse them as corpus.
    if (html.length < 20000 && /challenge|captcha|verify you are human|attention required/i.test(html)) {
      throw new Error("bot-wall");
    }
    fs.writeFileSync(file, html);
    const title = await page.title();
    index.push({ file: path.basename(file), url: site.url, finalUrl, title, label: site.label, bytes: html.length });
    results.ok++;
    console.log(`[ok] ${site.label}--${site.name} (${(html.length / 1024).toFixed(0)} Ko) -> ${finalUrl}`);
  } catch (e) {
    results.wall++;
    console.log(`[skip] ${site.label}--${site.name}: ${e.message?.slice(0, 80)}`);
    index.push({ file: null, url: site.url, label: site.label, error: String(e.message || e).slice(0, 120) });
  }
  await page.close();
}

fs.writeFileSync(path.join(CORPUS_DIR, "index.json"), JSON.stringify({ capturedAt: new Date().toISOString(), results, pages: index }, null, 2));
await browser.close();
console.log(`\nDone: ${results.ok} captured, ${results.wall} skipped`);
process.exit(0);
