

















import { logger } from "@vaultkeepr/logger";
export interface PhishingConfig {
  version: number;
  tolerance: number;
  fuzzylist: string[];
  whitelist: string[];
  blacklist: string[];
  lastFetched?: number;
}

export interface PhishingResult {
  isPhishing: boolean;
  type: "blocklist" | "fuzzy" | null;
  matchedDomain?: string;
  legitimateDomain?: string;
}















const EMBEDDED_FUZZYLIST: string[] = [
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
"trust.wallet"];






const EMBEDDED_BLACKLIST: string[] = [

"metamask.pro", "metamask.top", "metamask.cc", "metamask.co",
"metamask.eu", "metamask.us", "metamask.dev", "metamask.site",
"metamask.app", "metamask.shop", "metamask.store", "metamask.cloud",
"metamask.live", "metamask.exchange", "metamask.digital", "metamask.one",
"metamask.info", "meta-mask.io", "metamask.global", "metamask.fun",
"metamask.tech", "metamask.help", "metamask.business", "metamask.expert",
"metemask.io", "metemask.com", "metamaski.io", "metamcsk.io",
"metamask1.org", "metamask2.io", "metamask3.io", "metamasks.io",
"metamask.bond", "metamask.bid", "metamask.casino",

"opensea.org", "open-sea.io", "opensea.app", "0pensea.io",
"openseaa.com", "openseea.com", "opensea.best", "opensea.cc",
"opensel.art", "opensel.pro", "opencea.io",

"uniswap-app.org", "uniswap.app", "uniswap-trade.web.app",
"uniswap.exchange", "uniswap-org.vercel.app",

"wallet-connect.org", "walletconnect.to",
"coinbasec.com", "coinbasego.com", "coinbase.top",
"etherscan.com", "etherscam.io",
"pancakeswap.finances", "pancakeswap.exchange",
"airdrop-claim.xyz", "free-airdrop.xyz",
"defi-claim.com", "web3-claim.com",
"nft-mint.xyz", "nft-airdrop.xyz"];


const EMBEDDED_WHITELIST: string[] = [
"metamask.io", "opensea.io", "app.uniswap.org", "etherscan.io",
"uniswap.org", "aave.com", "lido.fi", "curve.fi", "compound.finance",
"sushiswap.fi", "pancakeswap.finance", "1inch.io", "dydx.exchange",
"raydium.io", "phantom.app", "kraken.com", "binance.com",
"myetherwallet.com", "trezor.io", "ledger.com", "trust.wallet",
"cryptokitties.co", "satoshilabs.com", "makerfoundation.com",
"launchpad.ethereum.org",
"walletconnect.com", "walletconnect.org", "coinbase.com",
"revoke.cash", "vaultkeepr.xyz", "app.vaultkeepr.xyz",
"localhost", "127.0.0.1"];




let _config: PhishingConfig | null = null;
let _blacklistSet: Set<string> | null = null;
let _whitelistSet: Set<string> | null = null;










export async function getPhishingConfig(): Promise<PhishingConfig> {
  if (_config) return _config;
  _config = _buildEmbeddedConfig();
  _rebuildSets();
  return _config;
}






export async function refreshPhishingConfig(): Promise<boolean> {
  if (_config) return true;
  _config = _buildEmbeddedConfig();
  _rebuildSets();
  return true;
}




export function checkPhishingDomain(hostname: string): PhishingResult {
  if (!hostname) return { isPhishing: false, type: null };

  const host = hostname.toLowerCase().replace(/^www\./, "");


  if (_whitelistSet && _isWhitelisted(host)) {
    return { isPhishing: false, type: null };
  }


  if (_blacklistSet?.has(host)) {
    return {
      isPhishing: true,
      type: "blocklist",
      matchedDomain: host,
      legitimateDomain: _findClosestLegitimate(host)
    };
  }


  if (_config?.fuzzylist) {
    const tolerance = _config.tolerance || 1;
    const hostBase = _getBaseDomain(host);

    for (const legit of _config.fuzzylist) {

      if (host === legit) continue;

      const legitBase = _getBaseDomain(legit);
      const dist = _levenshtein(hostBase, legitBase);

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




export function getPhishingStats(): {blocked: number;fuzzy: number;lastFetched: number | null;} {
  return {
    blocked: _config?.blacklist?.length ?? EMBEDDED_BLACKLIST.length,
    fuzzy: _config?.fuzzylist?.length ?? EMBEDDED_FUZZYLIST.length,
    lastFetched: _config?.lastFetched ?? null
  };
}



function _buildEmbeddedConfig(): PhishingConfig {
  return {
    version: 2,
    tolerance: 1,
    fuzzylist: EMBEDDED_FUZZYLIST,
    whitelist: EMBEDDED_WHITELIST,
    blacklist: EMBEDDED_BLACKLIST,
    lastFetched: 0
  };
}

function _rebuildSets(): void {
  if (!_config) return;
  _blacklistSet = new Set(_config.blacklist);
  _whitelistSet = new Set([
  ...new Set([..._config.whitelist, ..._config.fuzzylist])]);
}

function _isWhitelisted(host: string): boolean {
  if (!_whitelistSet) return false;
  if (_whitelistSet.has(host)) return true;
  for (const w of _whitelistSet) {
    if (host.endsWith("." + w)) return true;
  }
  return false;
}





function _levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;


  let prev = new Array(b.length + 1);
  let curr = new Array(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}





function _getBaseDomain(hostname: string): string {
  const parts = hostname.split(".");

  const tlds = new Set(["com", "org", "net", "io", "co", "xyz", "app", "dev", "fi", "finance", "exchange", "top", "site", "pro", "cc", "info"]);
  while (parts.length > 1 && tlds.has(parts[parts.length - 1])) {
    parts.pop();
  }

  const subs = new Set(["www", "app", "dapp", "web", "m"]);
  while (parts.length > 1 && subs.has(parts[0])) {
    parts.shift();
  }
  return parts.join(".");
}





function _findClosestLegitimate(phishingDomain: string): string | undefined {
  if (!_config?.fuzzylist) return undefined;
  const base = _getBaseDomain(phishingDomain);
  let best: string | undefined;
  let bestDist = Infinity;

  for (const legit of _config.fuzzylist) {
    const legitBase = _getBaseDomain(legit);
    const dist = _levenshtein(base, legitBase);
    if (dist < bestDist) {
      bestDist = dist;
      best = legit;
    }
  }
  return bestDist <= 3 ? best : undefined;
}