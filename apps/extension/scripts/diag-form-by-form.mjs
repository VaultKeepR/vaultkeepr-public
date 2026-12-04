#!/usr/bin/env node
// Replay detecteur form par form — memes globals/mock que scale-eval
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const file = process.argv[2];
const url = process.argv[3] || "https://example.com/";
const html = fs.readFileSync(file, "utf8");
const dom = new JSDOM(html, { url, runScripts: "outside-only" });
const win = dom.window;
const gcs = win.getComputedStyle.bind(win);
win.Element.prototype.getBoundingClientRect = function () {
  try {
    const s = gcs(this);
    if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) === 0) {
      return { width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => {} };
    }
  } catch {}
  return { width: 120, height: 24, top: 10, left: 10, right: 130, bottom: 34, x: 10, y: 10, toJSON: () => {} };
};
globalThis.document = win.document;
globalThis.window = win;
globalThis.getComputedStyle = win.getComputedStyle.bind(win);
globalThis.Element = win.Element;
globalThis.HTMLElement = win.HTMLElement;
globalThis.HTMLInputElement = win.HTMLInputElement;
globalThis.HTMLFormElement = win.HTMLFormElement;
globalThis.Node = win.Node;

const { detectFormIntent } = await import("../content-src/login-detect.ts");
const { extractContext, FathomRuleset } = await import("../content-src/v3/detection/fathom.ts");
const { DEFAULT_RULES } = await import("../content-src/v3/detection/rules.ts");
const forms = Array.from(win.document.querySelectorAll("form"));
console.log("forms:", forms.length);
forms.forEach((f, i) => {
  const pws = [...f.querySelectorAll('input[type="password"]')].length;
  const ac = [...f.querySelectorAll("[autocomplete]")].map((x) => x.getAttribute("autocomplete")).slice(0, 6).join(",");
  let intent = "?";
  try { intent = JSON.stringify(detectFormIntent(f)); } catch (e) { intent = "ERR " + String(e).slice(0, 80); }
  const btn = f.querySelector('button[type="submit"], input[type="submit"]');
  console.log(`form[${i}] pw=${pws} ac=[${ac}] btn="${(btn?.textContent || btn?.value || "").trim().slice(0, 24)}" -> ${intent}`);
  try {
    const rs = new FathomRuleset().addAll(DEFAULT_RULES.slice());
    const pw = f.querySelector('input[type="password"]');
    const ctx = extractContext(pw || f);
    const pred = rs.predict(ctx);
    console.log(`   fathom: ${pred.type} @${pred.confidence}% rules=[${(pred.rulesHit || []).map((r2) => r2.name).join(", ") || "-"}]`);
  } catch (e) {
    console.log(`   fathom ERR:`, String(e).slice(0, 100));
  }
});
