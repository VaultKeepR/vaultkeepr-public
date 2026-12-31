













import { logger } from "@vaultkeepr/logger";
import { matchesCredentialOrigin } from "../lib/credential-origin.ts";






export const WC_SIGN_TIMEOUT_MS = 120_000;
export function isVaultKeeperTab(url) {
  if (!url) return false;
  try {
    const h = new URL(url).hostname;
    return (
      h.includes("vaultkeepr") ||
      h.includes("vault-keeper") ||
      h === "localhost" ||
      h === "127.0.0.1");

  } catch {
    return false;
  }
}







export function sanitizeForChromeMessage(obj) {
  if (obj === null || obj === undefined) return obj;
  const seen = new WeakSet();
  const replacer = (_key, value) => {
    if (typeof value === "bigint") return value.toString();
    if (typeof value === "function" || typeof value === "symbol")
    return undefined;
    if (value !== null && typeof value === "object") {
      if (seen.has(value)) return undefined;
      seen.add(value);
    }
    return value;
  };
  try {
    return JSON.parse(JSON.stringify(obj, replacer));
  } catch (e) {
    logger.warn("[VK-utils] sanitizeForChromeMessage failed:", e);
    return obj;
  }
}







/**
 * Only http(s) frames may host a login form. Checking the protocol of a
 * parsed URL covers every other scheme at once (about:, data:, blob:,
 * javascript:, vbscript:, file:, chrome-extension: …) instead of listing the
 * ones we happen to think of.
 */
export function isIframeOriginAllowed(url) {
  if (!url || typeof url !== "string") return false;
  let parsed;
  try {
    parsed = new URL(url.trim());
  } catch {
    return false;
  }
  return parsed.protocol === "http:" || parsed.protocol === "https:";
}







export function urlMatchesEntry(entryUrl, pageUrl, options) {
  return matchesCredentialOrigin(entryUrl, pageUrl, options);
}







export function uniformRandomBg(max) {
  if (max <= 0) return 0;
  const limit = 256 - 256 % max;
  let b;
  do {
    b = crypto.getRandomValues(new Uint8Array(1))[0];
  } while (b >= limit);
  return b % max;
}












export function stableEntryId(d) {
  const s = [d?.url, d?.username, d?.password, d?.notes, d?.folder].
  map((v) => v == null ? "" : String(v)).
  join("|");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return "id-" + (h >>> 0).toString(36);
}






export function generatePasswordForAlias(length = 20) {
  const U = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const L = "abcdefghijklmnopqrstuvwxyz";
  const N = "0123456789";
  const S = "!@#$%&*+-=?";
  const pool = U + L + N + S;
  const pickOne = (s) => s[uniformRandomBg(s.length)];
  const guaranteed = [pickOne(U), pickOne(L), pickOne(N), pickOne(S)];
  const remaining = length - guaranteed.length;
  const rest = [];
  for (let i = 0; i < Math.max(0, remaining); i++) {
    rest.push(pool[uniformRandomBg(pool.length)]);
  }
  const combined = guaranteed.concat(rest);

  for (let i = combined.length - 1; i > 0; i--) {
    const j = uniformRandomBg(i + 1);
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }
  return combined.join("");
}








export function waitForTabLoad(tabId, timeoutMs = 15000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }, timeoutMs);

    function listener(id, info) {
      if (id === tabId && info.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}



















let _premiumCache = { ts: 0, value: null };
const PREMIUM_CACHE_TTL_MS = 5000;

export function invalidatePremiumCache() {
  _premiumCache = { ts: 0, value: null };
}

export async function getActivePremiumUntil() {
  if (
  _premiumCache.value !== null &&
  Date.now() - _premiumCache.ts < PREMIUM_CACHE_TTL_MS)
  {
    return _premiumCache.value;
  }
  try {
    const all = await chrome.storage.local.get(null);
    const now = Date.now();

    const candidates = [];
    if (typeof all.vaultKeeperPremiumUntil === "string") {
      candidates.push(all.vaultKeeperPremiumUntil);
    }
    for (const [key, value] of Object.entries(all)) {
      if (
      key.startsWith("vaultKeeperPremiumUntil_") &&
      typeof value === "string")
      {
        candidates.push(value);
      }
    }
    let active = null;
    for (const candidate of candidates) {
      const t = Date.parse(candidate);
      if (Number.isFinite(t) && t > now) {
        active = candidate;
        break;
      }
    }
    _premiumCache = { ts: Date.now(), value: active };
    return active;
  } catch (e) {
    logger.warn("[VK-utils] getActivePremiumUntil failed:", e);
    return null;
  }
}

export function isPremiumUntilValue(until) {
  if (!until || typeof until !== "string") return false;
  const t = Date.parse(until);
  return Number.isFinite(t) && t > Date.now();
}