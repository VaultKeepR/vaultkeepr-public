#!/usr/bin/env node









import puppeteer from "puppeteer";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_FILE = path.join(__dirname, "marketing-compose.html");
const OUT_DIR = path.join(__dirname, "marketing-assets");

const WIDTH = 1290;
const HEIGHT = 2796;
const SLIDES = 5;

async function main() {
  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });

  const page = await browser.newPage();
  await page.setViewport({
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1
  });

  const url = `file://${HTML_FILE}`;
  await page.goto(url, { waitUntil: "networkidle0", timeout: 30000 });


  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 1500));

  for (let i = 1; i <= SLIDES; i++) {
    const el = await page.$(`#slide-${i}`);
    if (!el) {
      console.warn(`⚠️  Slide #${i} not found, skipping`);
      continue;
    }
    const outPath = path.join(OUT_DIR, `appstore-slide-${i}.png`);
    await el.screenshot({ path: outPath, type: "png" });
    console.log(`✅ Slide ${i} → ${outPath} (${WIDTH}×${HEIGHT})`);
  }

  await browser.close();
  console.log(`\n🎉 Done! ${SLIDES} screenshots saved to ${OUT_DIR}`);
}

main().catch((e) => {
  console.error("❌ Error:", e);
  process.exit(1);
});