#!/usr/bin/env node
// Diagnostic des misses scale : artefact jsdom vs vrai bug detection.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(__dirname, "..", "tmp/scale-capture");
const TARGETS = ["id.atlassian.com", "app.sendgrid.com", "console.cloud.google.com", "cash.app", "www.instagram.com"];

const labeled = JSON.parse(fs.readFileSync(path.join(DIR, "labeled.json"), "utf8"));

for (const site of labeled.results) {
  if (!TARGETS.includes(site.domain)) continue;
  const slug = site.domain.replace(/[^a-z0-9.-]/gi, "_");
  const htmlFile = path.join(DIR, "html", `${slug}.html`);
  if (!fs.existsSync(htmlFile)) continue;
  const html = fs.readFileSync(htmlFile, "utf8");
  const dom = new JSDOM(html, { url: site.url || `https://${site.domain}/`, runScripts: "outside-only" });
  const win = dom.window;
  const gcs = win.getComputedStyle.bind(win);
  win.Element.prototype.getBoundingClientRect = function () {
    try {
      const s = gcs(this);
      if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) === 0) {
        return { width: 0, height: 0, x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => {} };
      }
    } catch {}
    return { width: 120, height: 24, x: 10, y: 10, top: 10, left: 10, right: 130, bottom: 34, toJSON: () => {} };
  };
  globalThis.document = win.document;
  globalThis.window = win;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  globalThis.Element = win.Element;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.HTMLInputElement = win.HTMLInputElement;
  globalThis.HTMLFormElement = win.HTMLFormElement;
  globalThis.Node = win.Node;

  const { checkElementVisibility } = await import("../content-src/v3/detection/visibility.ts");

  const doc = win.document;
  const pw = Array.from(doc.querySelectorAll('input[type="password"]'));
  const forms = doc.querySelectorAll("form").length;
  console.log(`\n=== ${site.domain} — forms:${forms} input[type=password]:${pw.length} / LLM intent: ${site.labels?.forms?.[0]?.intent}`);
  for (const [i, el] of pw.slice(0, 3).entries()) {
    const v = checkElementVisibility(el);
    const cs = win.getComputedStyle(el);
    console.log(`  pw[${i}] visible=${v.visible} reason=${v.reason || "-"} computed.display=${cs.display} computed.visibility=${cs.visibility} parentDisplay=${el.parentElement ? win.getComputedStyle(el.parentElement).display : "-"} chainDepth=${(el.closest("form") ? "form" : "noform")}`);
  }
  // où est le premier input password par rapport au premier FORM
  const firstForm = doc.querySelector("form");
  if (pw[0] && firstForm) {
    console.log(`  pw[0] inside firstForm: ${firstForm.contains(pw[0])}`);
  }
}
process.exit(0);