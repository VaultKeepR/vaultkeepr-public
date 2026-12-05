import puppeteer from 'puppeteer';
import path from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync } from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'marketing-screenshots', 'chrome-store');
mkdirSync(OUT, { recursive: true });


const BASE = 'http://localhost:5176/marketing-compose.html';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SLIDES = [
{ id: 'slide-1', file: 'store_01_vault.png', w: 1280, h: 800 },
{ id: 'slide-2', file: 'store_02_totp.png', w: 1280, h: 800 },
{ id: 'slide-3', file: 'store_03_dual.png', w: 1280, h: 800 },
{ id: 'slide-4', file: 'store_04_security.png', w: 1280, h: 800 },
{ id: 'slide-5', file: 'store_05_control.png', w: 1280, h: 800 },
{ id: 'marquee', file: 'store_marquee_1400x560.png', w: 1400, h: 560 },
{ id: 'large-promo', file: 'store_promo_920x680.png', w: 920, h: 680 },
{ id: 'small-promo', file: 'store_promo_440x280.png', w: 440, h: 280 }];


async function main() {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'],
    defaultViewport: { width: 1500, height: 1000, deviceScaleFactor: 1 }
  });

  const page = await browser.newPage();

  console.log(`\n📡 Loading ${BASE} ...`);
  await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 20000 });

  await sleep(4000);


  await page.evaluate(() => {
    document.querySelectorAll('.export-toolbar, .btn-export').forEach((el) => el.style.display = 'none');
  });

  console.log(`\n🎨 Capturing ${SLIDES.length} marketing visuals...\n`);

  for (const slide of SLIDES) {
    const el = await page.$(`#${slide.id}`);
    if (!el) {
      console.log(`  ⚠️  #${slide.id} not found`);
      continue;
    }

    await el.screenshot({ path: path.join(OUT, slide.file) });
    console.log(`  ✅ ${slide.file} (${slide.w}×${slide.h})`);
  }

  await browser.close();
  console.log(`\n🏁 Done! ${SLIDES.length} visuals in: ${OUT}`);
}

main().catch((e) => {console.error(e);process.exit(1);});