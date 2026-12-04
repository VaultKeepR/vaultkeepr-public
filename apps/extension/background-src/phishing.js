























const PHISHING_CONFIG_FILENAME = "phishing-config.json";


const EMBEDDED_FUZZYLIST = [
"metamask.io",
"etherscan.io",
"opensea.io",
"uniswap.org",
"app.uniswap.org",
"aave.com",
"lido.fi",
"curve.fi",
"compound.finance",
"sushiswap.fi",
"pancakeswap.finance",
"1inch.io",
"dydx.exchange",
"raydium.io",
"phantom.app",
"walletconnect.com",
"coinbase.com",
"kraken.com",
"binance.com",
"myetherwallet.com",
"trezor.io",
"ledger.com",
"trust.wallet",
"cryptokitties.co",
"satoshilabs.com",
"makerfoundation.com",
"launchpad.ethereum.org"];


const EMBEDDED_WHITELIST = [
"metamask.io",
"opensea.io",
"app.uniswap.org",
"etherscan.io",
"uniswap.org",
"aave.com",
"lido.fi",
"curve.fi",
"compound.finance",
"sushiswap.fi",
"pancakeswap.finance",
"1inch.io",
"dydx.exchange",
"raydium.io",
"phantom.app",
"kraken.com",
"binance.com",
"myetherwallet.com",
"trezor.io",
"ledger.com",
"trust.wallet",
"cryptokitties.co",
"satoshilabs.com",
"makerfoundation.com",
"launchpad.ethereum.org",
"walletconnect.com",
"walletconnect.org",
"coinbase.com",
"revoke.cash",
"vaultkeepr.xyz",
"app.vaultkeepr.xyz",
"localhost",
"127.0.0.1"];



let _phishingConfig = null;
let _phishingBlacklistSet = null;
let _phishingWhitelistSet = null;

function _phishingBuildEmbedded(cfg) {
  const base = cfg || {};
  return {
    version: base.version || 2,
    tolerance: base.tolerance || 1,
    fuzzylist: base.fuzzylist || EMBEDDED_FUZZYLIST,
    whitelist: [
    ...new Set([...(base.whitelist || []), ...EMBEDDED_WHITELIST])],

    blacklist: base.blacklist || [],
    lastFetched: 0
  };
}


async function _phishingLoadConfig() {
  try {
    const res = await fetch(chrome.runtime.getURL(PHISHING_CONFIG_FILENAME));
    if (!res.ok) throw new Error("HTTP " + res.status);
    const cfg = await res.json();
    _phishingConfig = _phishingBuildEmbedded(cfg);
  } catch (e) {
    _phishingConfig = _phishingBuildEmbedded(null);
    logger.warn(
      "[VK-phishing] bundled config unavailable — using embedded fallback:",
      e?.message
    );
  }
  _phishingRebuildSets();
}

function _phishingRebuildSets() {
  if (!_phishingConfig) return;
  _phishingBlacklistSet = new Set(_phishingConfig.blacklist);
  _phishingWhitelistSet = new Set([
  ...new Set([..._phishingConfig.whitelist, ..._phishingConfig.fuzzylist])]);
}

function _phishingIsWhitelisted(host) {
  if (!_phishingWhitelistSet) return false;
  if (_phishingWhitelistSet.has(host)) return true;
  for (const w of _phishingWhitelistSet) {
    if (host.endsWith("." + w)) return true;
  }
  return false;
}


function _phishingLevenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}


function _phishingGetBase(hostname) {
  const parts = hostname.split(".");
  const tlds = new Set([
  "com",
  "org",
  "net",
  "io",
  "co",
  "xyz",
  "app",
  "dev",
  "fi",
  "finance",
  "exchange",
  "top",
  "site",
  "pro",
  "cc",
  "info"]
  );
  while (parts.length > 1 && tlds.has(parts[parts.length - 1])) parts.pop();
  const subs = new Set(["www", "app", "dapp", "web", "m"]);
  while (parts.length > 1 && subs.has(parts[0])) parts.shift();
  return parts.join(".");
}


function _phishingFindLegit(domain) {
  if (!_phishingConfig?.fuzzylist) return undefined;
  const base = _phishingGetBase(domain);
  let best,
    bestDist = Infinity;
  for (const legit of _phishingConfig.fuzzylist) {
    const d = _phishingLevenshtein(base, _phishingGetBase(legit));
    if (d < bestDist) {
      bestDist = d;
      best = legit;
    }
  }
  return bestDist <= 3 ? best : undefined;
}





import { logger } from "@vaultkeepr/logger";
export function phishingCheckDomain(hostname) {
  if (!hostname) return { isPhishing: false, type: null };
  const host = hostname.toLowerCase().replace(/^www\./, "");


  if (_phishingIsWhitelisted(host))
  return { isPhishing: false, type: null };


  if (_phishingBlacklistSet?.has(host)) {
    return {
      isPhishing: true,
      type: "blocklist",
      matchedDomain: host,
      legitimateDomain: _phishingFindLegit(host)
    };
  }


  if (_phishingConfig?.fuzzylist) {
    const tolerance = _phishingConfig.tolerance || 1;
    const hostBase = _phishingGetBase(host);
    for (const legit of _phishingConfig.fuzzylist) {
      if (host === legit) continue;
      const dist = _phishingLevenshtein(hostBase, _phishingGetBase(legit));
      if (dist > 0 && dist <= tolerance) {
        return {
          isPhishing: true,
          type: "fuzzy",
          matchedDomain: host,
          legitimateDomain: legit
        };
      }
    }
  }

  return { isPhishing: false, type: null };
}






export async function phishingRefreshConfig() {
  if (_phishingConfig) return;
  await _phishingLoadConfig();
  logger.debug(
    `[VK-phishing] Bundled config loaded: ${_phishingConfig.blacklist.length} blocked, ${_phishingConfig.fuzzylist.length} fuzzy`
  );
}





export async function setupPhishingDetection() {




  void phishingRefreshConfig();


  chrome.webNavigation.onCommitted.addListener(async (details) => {

    if (details.frameId !== 0) return;

    let hostname;
    try {
      const url = new URL(details.url);

      if (
      url.protocol === "chrome-extension:" ||
      url.protocol === "chrome:" ||
      url.protocol === "about:")

      return;
      hostname = url.hostname;
    } catch {
      return;
    }
    if (!hostname) return;


    const isIPv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
    const isIPv6 = hostname.startsWith("[");
    const isLocalhost = hostname === "localhost" || hostname.endsWith(".local");
    if (isIPv4 || isIPv6 || isLocalhost) return;


    if (!_phishingConfig) {
      _phishingConfig = _phishingBuildEmbedded(null);
      _phishingRebuildSets();
    }

    const result = phishingCheckDomain(hostname);
    if (result.isPhishing) {


      if (typeof __DEV__ !== "undefined" && __DEV__) {
        logger.warn(
          `[VK-phishing] ⚠️ BLOCKED: ${hostname} (${result.type}) → legit: ${result.legitimateDomain || "unknown"}`
        );
      }



      try {
        if (chrome.declarativeNetRequest?.updateDynamicRules) {
          const ruleId = 100000 + hostname.length % 10000;
          await chrome.declarativeNetRequest.updateDynamicRules({
            removeRuleIds: [ruleId],
            addRules: [
            {
              id: ruleId,
              priority: 1,
              action: { type: "block" },
              condition: {
                urlFilter: `||${hostname}^`,
                resourceTypes: [
                "main_frame", "sub_frame", "script", "xmlhttprequest",
                "image", "stylesheet", "font", "media", "websocket"]

              }
            }]

          });
        }
      } catch (e) {
        logger.warn("[VK-phishing] DNR block failed:", e?.message);
      }

      let locale = "en";
      try {
        const lr = await chrome.storage.local.get("vaultkeeper_locale");
        if (lr?.vaultkeeper_locale === "fr") locale = "fr";
      } catch {}
      const msg = { type: "VK_PHISHING_WARNING", data: result, locale };
      try {
        await chrome.tabs.sendMessage(details.tabId, msg);
      } catch {

        setTimeout(async () => {
          try {
            await chrome.tabs.sendMessage(details.tabId, msg);
          } catch (e) {
            logger.warn(
              "[VK-phishing] Could not send warning to tab:",
              e?.message
            );
          }
        }, 1000);
      }
    }
  });

  logger.debug("[VK-phishing] Phishing detection initialized");
}