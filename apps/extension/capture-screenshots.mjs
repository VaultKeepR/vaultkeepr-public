import puppeteer from 'puppeteer';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'marketing-screenshots');
const BASE = 'http://localhost:5175/popup.html';


const VP_W = 400;
const VP_H = 600;
const DPR = 2;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));


function injectPremium() {
  const futureDate = new Date(Date.now() + 365 * 86400000).toISOString();
  localStorage.setItem('vaultKeeperPremiumUntil_guest', futureDate);
  localStorage.setItem('vaultkeeper_onboarding_done', 'true');
}

async function main() {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu'],
    defaultViewport: { width: VP_W, height: VP_H, deviceScaleFactor: DPR }
  });




  console.log('\n📸 1/6 Onboarding...');
  const page = await browser.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 15000 });
  await page.evaluate(() => localStorage.removeItem('vaultkeeper_onboarding_done'));
  await page.reload({ waitUntil: 'networkidle0', timeout: 15000 });
  await sleep(2500);

  const onboardingEl = await page.$('.onboarding-overlay');
  if (onboardingEl) {
    await page.screenshot({ path: path.join(OUT, 'onboarding_en.png'), fullPage: false });
    console.log('✅ onboarding_en.png');
    const skipBtn = await page.$('.onboarding-btn--ghost');
    if (skipBtn) {await skipBtn.click();await sleep(1000);}
  } else {
    console.log('⚠️  Onboarding not visible');
  }
  await page.close();




  console.log('\n📸 2/6 Lock View...');
  const lockPage = await browser.newPage();


  await lockPage.evaluateOnNewDocument(() => {
    const makeEventObj = () => ({
      addListener: () => {},
      removeListener: () => {},
      hasListener: () => false,
      hasListeners: () => false
    });
    const makeGet = (data) => (keys, cb) => {
      if (typeof cb === 'function') cb(data);else
      return Promise.resolve(data);
    };
    window.chrome = {
      storage: {
        session: {
          get: makeGet({ vault_locked: true, vault_entries: null, vaultLocked: true, vaultEntries: null }),
          set: (data, cb) => cb ? cb() : Promise.resolve(),
          remove: (keys, cb) => cb ? cb() : Promise.resolve(),
          onChanged: makeEventObj()
        },
        local: {
          get: makeGet({ vaultkeeper_onboarding_done: true }),
          set: (data, cb) => cb ? cb() : Promise.resolve(),
          remove: (key, cb) => cb ? cb() : Promise.resolve(),
          onChanged: makeEventObj()
        },
        onChanged: makeEventObj()
      },
      runtime: {
        getURL: (p) => `/icons/shield.svg`,
        sendMessage: (msg, cb) => {if (cb) cb(false);return Promise.resolve(false);},
        onMessage: makeEventObj(),
        lastError: null,
        id: 'mock-extension-id'
      },
      tabs: {
        query: (opts, cb) => {
          if (cb) cb([{ url: 'https://github.com' }]);
          return Promise.resolve([{ url: 'https://github.com' }]);
        }
      }
    };
  });

  await lockPage.goto(BASE, { waitUntil: 'networkidle0', timeout: 15000 });
  await sleep(3000);
  await lockPage.screenshot({ path: path.join(OUT, 'lockview_en.png'), fullPage: false });
  console.log('✅ lockview_en.png');
  await lockPage.close();




  console.log('\n📸 3-6 Vault Views...');

  const vaultPage = await browser.newPage();


  await vaultPage.evaluateOnNewDocument(() => {
    const futureDate = new Date(Date.now() + 365 * 86400000).toISOString();
    localStorage.setItem('vaultKeeperPremiumUntil_guest', futureDate);
    localStorage.setItem('vaultkeeper_onboarding_done', 'true');
  });

  await vaultPage.goto(BASE, { waitUntil: 'networkidle0', timeout: 15000 });
  await sleep(3000);


  const skipBtn2 = await vaultPage.$('.onboarding-btn--ghost');
  if (skipBtn2) {
    console.log('  Skipping onboarding...');
    await skipBtn2.click();
    await sleep(2000);
  }


  await sleep(2000);
  let entrySelector = '.entry-card';
  let entries = await vaultPage.$$(entrySelector);
  if (entries.length === 0) {
    entrySelector = '.list-item';
    entries = await vaultPage.$$(entrySelector);
  }
  console.log(`  Found ${entries.length} entries using "${entrySelector}"`);


  const viewAll = await vaultPage.$('.list-toggle-link, .vault-show-all-link');
  if (viewAll) {
    console.log('  Expanding to show all credentials...');
    await viewAll.click();
    await sleep(1500);
    entries = await vaultPage.$$(entrySelector);
    console.log(`  Now ${entries.length} entries visible`);
  }


  console.log('\n📸 3/6 Vault list...');
  await vaultPage.screenshot({ path: path.join(OUT, 'vault_list_en.png'), fullPage: false });
  console.log('✅ vault_list_en.png');


  console.log('\n📸 4/6 GitHub + TOTP...');
  const github = await findEntry(vaultPage, 'github', entrySelector);
  if (github) {await github.click();await sleep(2000);}
  await vaultPage.screenshot({ path: path.join(OUT, 'detail_github_en.png'), fullPage: false });
  console.log('✅ detail_github_en.png');
  await goBackToList(vaultPage);


  console.log('\n📸 5/6 Binance + TOTP...');
  const binance = await findEntry(vaultPage, 'binance', entrySelector);
  if (binance) {await binance.click();await sleep(2000);}
  await vaultPage.screenshot({ path: path.join(OUT, 'detail_binance_en.png'), fullPage: false });
  console.log('✅ detail_binance_en.png');
  await goBackToList(vaultPage);


  console.log('\n📸 6/6 Settings...');
  await vaultPage.evaluate(() => {
    const el = document.querySelector(
      '[aria-label*="ettings"], [title*="ettings"], [data-testid="settings-btn"], ' +
      '.header-btn-settings, .ext-header-btn[title*="ettings"]'
    );
    if (el) (el.closest('button') || el).click();
  });
  await sleep(2000);
  await vaultPage.screenshot({ path: path.join(OUT, 'settings_en.png'), fullPage: false });
  console.log('✅ settings_en.png');

  await browser.close();
  console.log('\n🏁 Done! All 6 screenshots in:', OUT);
}

async function goBackToList(page) {
  await page.evaluate(() => {
    const backBtn = document.querySelector('.detail-back-btn, [aria-label="Retour"], [aria-label="Back"]');
    if (backBtn) {backBtn.click();return;}
    const tabs = document.querySelectorAll('.bottom-tab');
    for (const tab of tabs) {
      if (tab.textContent?.toLowerCase().includes('vault')) {tab.click();return;}
    }
  });
  await sleep(1500);
}

async function findEntry(page, name, selector = '.entry-card, .list-item') {
  const items = await page.$$(selector);
  for (const item of items) {
    const text = await item.evaluate((el) => el.textContent);
    if (text && text.toLowerCase().includes(name.toLowerCase())) {
      return item;
    }
  }
  console.log(`  ⚠️ Entry "${name}" not found among ${items.length} items`);
  return null;
}

main().catch((e) => {console.error(e);process.exit(1);});