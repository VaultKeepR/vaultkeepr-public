


import { chromium } from 'playwright';
import { join, dirname, resolve, relative } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync, spawn } from 'child_process';
import { readdirSync, unlinkSync, existsSync, mkdirSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = join(__dirname, '..', 'store-assets');
const FRAMES_DIR = join(OUTPUT_DIR, 'frames');
const MP4_PATH = join(OUTPUT_DIR, 'demo_vault_browse.mp4');

if (!existsSync(FRAMES_DIR)) mkdirSync(FRAMES_DIR, { recursive: true });

// Garde-fou : le nom doit rester dans FRAMES_DIR (pas de traversée, absolu ou vide).
function safeFramePath(name) {
  const p = resolve(FRAMES_DIR, name); // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal
  const rel = relative(FRAMES_DIR, p);
  if (!name || rel === '' || rel === '..' || rel.startsWith('../')) {
    throw new Error(`Chemin de frame invalide : ${name}`);
  }
  return p;
}



async function smoothMove(page, x, y, { steps = 25, duration = 400 } = {}) {
  const start = page._mousePos || { x: 640, y: 400 };
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ease = 1 - Math.pow(1 - t, 3);
    await page.mouse.move(
      start.x + (x - start.x) * ease,
      start.y + (y - start.y) * ease
    );
    await page.waitForTimeout(Math.max(8, duration / steps));
  }
  page._mousePos = { x, y };
}

async function smoothClick(page, selector, opts = {}) {
  const el = typeof selector === 'string' ?
  await page.locator(selector).first().boundingBox() :
  selector;
  if (!el) {console.warn('  ⚠ Not found:', selector);return;}
  const x = el.x + el.width / 2,y = el.y + el.height / 2;
  await smoothMove(page, x, y, opts);
  await page.waitForTimeout(80);
  await page.mouse.click(x, y);
  await page.waitForTimeout(120);
}

async function smoothHover(page, selector, opts = {}) {
  const el = typeof selector === 'string' ?
  await page.locator(selector).first().boundingBox() :
  selector;
  if (!el) return;
  await smoothMove(page, el.x + el.width / 2, el.y + el.height / 2, opts);
}

async function smoothType(page, text, delay = 90) {
  for (const char of text) {
    await page.keyboard.type(char, { delay: 0 });
    await page.waitForTimeout(delay);
  }
}


let frameCount = 0;
async function captureFrame(page, hold = 1) {
  for (let i = 0; i < hold; i++) {
    frameCount++;
    const name = String(frameCount).padStart(5, '0');
    await page.screenshot({ path: join(FRAMES_DIR, `frame_${name}.png`) });
  }
}


async function captureHold(page, durationMs, fps = 15) {
  const frames = Math.ceil(durationMs / 1000 * fps);
  for (let i = 0; i < frames; i++) {
    await captureFrame(page);
    await page.waitForTimeout(1000 / fps);
  }
}


async function captureMove(page, x, y, { steps = 20, duration = 400 } = {}) {
  const start = page._mousePos || { x: 640, y: 400 };
  const perStep = Math.max(10, duration / steps);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ease = 1 - Math.pow(1 - t, 3);
    await page.mouse.move(
      start.x + (x - start.x) * ease,
      start.y + (y - start.y) * ease
    );
    await captureFrame(page);
    await page.waitForTimeout(perStep);
  }
  page._mousePos = { x, y };
}

async function captureClick(page, selector, holdAfterMs = 800) {
  const el = typeof selector === 'string' ?
  await page.locator(selector).first().boundingBox() :
  selector;
  if (!el) {console.warn('  ⚠ Not found:', selector);return;}
  const x = el.x + el.width / 2,y = el.y + el.height / 2;
  await captureMove(page, x, y);
  await page.mouse.click(x, y);
  await page.waitForTimeout(100);
  await captureHold(page, holdAfterMs);
}

async function captureType(page, text, delay = 100) {
  for (const char of text) {
    await page.keyboard.type(char, { delay: 0 });
    await captureFrame(page);
    await page.waitForTimeout(delay);
  }
}



async function main() {
  console.log('🎬 VaultKeepR Demo Recording (Frame-based HQ)');
  console.log('═══════════════════════════════════════════════');


  const oldFrames = readdirSync(FRAMES_DIR).filter((f) => f.startsWith('frame_'));
  oldFrames.forEach((f) => unlinkSync(safeFramePath(f)));

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page._mousePos = { x: 640, y: 400 };

  await page.goto('http://localhost:8877');
  await page.waitForTimeout(1000);


  console.log('  Act 1 — Vault browsing');
  await captureHold(page, 2000);

  console.log('    → Google');
  await captureClick(page, '.list-item:nth-child(3)', 1200);

  console.log('    → Netlify');
  await captureClick(page, '.list-item:nth-child(4)', 1000);

  console.log('    → X/Twitter');
  await captureClick(page, '.list-item:nth-child(5)', 1200);


  console.log('  Act 2 — Search');
  await captureClick(page, '.search-input', 300);
  await captureType(page, 'github', 120);
  await captureHold(page, 1200);


  await captureClick(page, '.list-item:nth-child(2)', 1200);


  await captureClick(page, '.search-input', 200);
  await page.keyboard.press('Meta+a');
  await page.keyboard.press('Backspace');
  await captureHold(page, 600);


  await captureClick(page, '.list-item:nth-child(2)', 1200);


  console.log('  Act 3 — Settings');
  await captureClick(page, '#btnSettings', 1200);


  const settingsBody = page.locator('.settings-body');
  await settingsBody.evaluate((el) => el.scrollTo({ top: 200, behavior: 'smooth' }));
  await captureHold(page, 1200);


  console.log('    → Toggle auto-lock');
  await captureClick(page, '#toggleAutoLock', 600);
  await captureClick(page, '#toggleAutoLock', 600);


  await settingsBody.evaluate((el) => el.scrollTo({ top: 500, behavior: 'smooth' }));
  await captureHold(page, 1000);


  console.log('    → Back to vault');
  await captureClick(page, '#settingsBack', 1000);


  console.log('  Act 4 — Password Generator');
  await captureClick(page, '#btnAdd', 1200);


  const genBox = await page.locator('.gen-password-display').boundingBox();
  if (genBox) await captureMove(page, genBox.x + genBox.width / 2, genBox.y + genBox.height / 2);
  await captureHold(page, 800);


  console.log('    → Adjust length');
  const slider = await page.locator('#genLength').boundingBox();
  if (slider) {
    const sy = slider.y + slider.height / 2;
    await captureMove(page, slider.x + slider.width * 0.4, sy, { steps: 10, duration: 200 });
    await page.mouse.down();
    await captureMove(page, slider.x + slider.width * 0.85, sy, { steps: 20, duration: 500 });
    await page.mouse.up();
    await captureHold(page, 1000);
  }


  console.log('    → Regenerate');
  await captureClick(page, '#genRegenerate', 800);
  await captureClick(page, '#genRegenerate', 800);


  await captureClick(page, '#genBack', 1000);


  console.log('  Final — GitHub TOTP');
  await captureClick(page, '.list-item:nth-child(2)', 800);
  const fillBtn = await page.locator('.action-bar .btn-fill').first().boundingBox();
  if (fillBtn) await captureMove(page, fillBtn.x + fillBtn.width / 2, fillBtn.y + fillBtn.height / 2);
  await captureHold(page, 2000);

  await browser.close();

  console.log(`  📸 Captured ${frameCount} frames`);


  console.log('  📦 Assembling MP4 (CRF 12, 15fps)...');
  spawnSync('ffmpeg', [
  '-y',
  '-framerate', '15',
  '-i', join(FRAMES_DIR, 'frame_%05d.png'),
  '-c:v', 'libx264',
  '-preset', 'slow',
  '-crf', '12',
  '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart',
  '-vf', 'scale=1280:800',
  '-r', '30',
  MP4_PATH],
  { stdio: 'inherit' });

  console.log(`  🎬 Saved: ${MP4_PATH}`);


  const { statSync } = await import('fs');
  const stat = statSync(MP4_PATH);
  const sizeMB = (stat.size / 1024 / 1024).toFixed(1);
  const duration = (frameCount / 15).toFixed(1);
  console.log(`  📊 ${sizeMB} MB, ~${duration}s, ${frameCount} frames @ 15fps`);
}

main().catch((err) => {console.error('ERROR:', err);process.exit(1);});