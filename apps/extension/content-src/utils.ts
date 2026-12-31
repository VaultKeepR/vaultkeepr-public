



import { matchesCredentialOrigin, type CredentialOriginMatchOptions } from "../lib/credential-origin";
import { closestDeep } from "./dom-query";
import { logger } from "@vaultkeepr/logger";
export const VAULT_APP_DEFAULT_URL = "https://app.vaultkeepr.xyz";

export const SECTION_TAGS = new Set(["form", "button", "input", "select", "textarea", "table", "iframe"]);

export function sanitizeForChromeMessage(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  const seen = new WeakSet();
  const replacer = (_key: string, value: unknown): unknown => {
    if (typeof value === "bigint") return value.toString();
    if (typeof value === "function" || typeof value === "symbol") return undefined;
    if (value !== null && typeof value === "object") {
      if (seen.has(value as object)) return undefined;
      seen.add(value as object);
    }
    return value;
  };
  try {
    return JSON.parse(JSON.stringify(obj, replacer));
  } catch (e) {
    logger.warn("[VK] sanitizeForChromeMessage failed:", e);
    return {};
  }
}

export function getTextFromNode(n: Node | null): string {
  if (!n) return "";
  const el = n as HTMLElement;
  const t = (el.textContent || el.innerText || "").replace(/\s+/g, " ").trim();
  return t;
}

export function escapeHtml(s: string): string {







  return s.
  replace(/&/g, "&amp;").
  replace(/</g, "&lt;").
  replace(/>/g, "&gt;").
  replace(/"/g, "&quot;").
  replace(/'/g, "&#39;");
}





export function includesIgnoreAccents(haystack: string, needle: string): boolean {
  if (!needle) return true;
  const h = stripDiacritics(haystack).toLowerCase();
  const n = stripDiacritics(needle).toLowerCase();
  return h.includes(n);
}








export function stripDiacritics(s: string): string {
  if (!s) return "";
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function setHTML(el: HTMLElement, htmlString: string) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, "text/html");
  el.replaceChildren(...doc.head.childNodes, ...doc.body.childNodes);
}

export function getSiteName(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function urlMatches(entry: {url?: string;}, pageUrl: string, options?: CredentialOriginMatchOptions): boolean {
  return matchesCredentialOrigin(entry.url, pageUrl, options);
}





export function scoreEntry(entry: VaultEntryLike, pageUrl: string): number {
  let score = 0;
  try {
    const entryUrl = entry.url?.startsWith("http") ? entry.url : "https://" + entry.url;
    const entryHost = new URL(entryUrl).hostname.replace(/^www\./, "").toLowerCase();
    const pageHost = new URL(pageUrl).hostname.replace(/^www\./, "").toLowerCase();


    if (entryHost === pageHost) score += 100;else

    if (pageHost.endsWith("." + entryHost)) {
      const depth = pageHost.split(".").length - entryHost.split(".").length;
      score += 50 + Math.min(depth, 5) * 5;
    } else

    if (entryHost.endsWith("." + pageHost)) {
      score += 30;
    } else

    {
      score += 10;
    }


    const pageSegments = pageHost.split(".");
    score += Math.min(pageSegments.length, 5) * 2;


    if (entry.lastUsedAt) {
      const daysSinceUse = (Date.now() - new Date(entry.lastUsedAt as string).getTime()) / 86400000;
      if (daysSinceUse < 1) score += 30;else
      if (daysSinceUse < 7) score += 20;else
      if (daysSinceUse < 30) score += 10;
    }
  } catch {}
  return score;
}

export interface VaultEntryLike {
  id?: string;
  url?: string;
  username?: string;
  password?: string;
  folder?: string;
  lastUsedAt?: string;
  lastUsedUrl?: string;
  [key: string]: unknown;
}

export function findMatchingEntries(entries: VaultEntryLike[], pageUrl: string): VaultEntryLike[] {
  return entries.filter((e) => {
    if (e.folder === "seeds") return false;
    return urlMatches(e, pageUrl);
  });
}





export function findBestEntry(entries: VaultEntryLike[], pageUrl: string): VaultEntryLike | undefined {
  const matching = findMatchingEntries(entries, pageUrl);
  if (matching.length === 0) return undefined;
  if (matching.length === 1) return matching[0];
  matching.sort((a, b) => scoreEntry(b, pageUrl) - scoreEntry(a, pageUrl));
  return matching[0];
}

export function credentialsAlreadyKnown(
entries: VaultEntryLike[],
data: {username?: string;password?: string;url?: string;})
: boolean {
  if (!data.password) return false;

  const rawUrl = (data.url || window.location.href).split("#")[0];
  const matching = findMatchingEntries(entries, rawUrl);
  for (const e of matching) {
    if ((e.username || "").trim() === (data.username || "").trim() && e.password === data.password) return true;
  }
  return false;
}





const VK_TRUSTED_HOSTS = new Set(["app.vaultkeepr.xyz", "localhost", "127.0.0.1"]);
export function isVaultKeeperPage(): boolean {
  try {
    return VK_TRUSTED_HOSTS.has(window.location.hostname);
  } catch {
    return false;
  }
}


let activeLoginAnchor: HTMLElement | null = null;
const _anchorListeners = new Set<(el: HTMLElement | null) => void>();
const _anchorsByGroup = new Map<string, HTMLElement>();
let _lastAnchorGroup: string | null = null;





export function isVaultKeeperUiEvent(event: Event): boolean {
  return event.composedPath().some(node => node instanceof Element &&
    node.matches("[data-vk-isolated-host], vaultkeepr-root, #vault-keeper-overlay-root"));
}

function getAnchorGroupKey(el: HTMLElement | null): string | null {
  if (!el) return null;
  try {
    const form = closestDeep(el, "form") as HTMLFormElement | null;
    if (!form) return null;
    const formKey = form.id || form.getAttribute("name") || `f${Array.from(document.forms).indexOf(form)}`;
    return formKey;
  } catch {
    return null;
  }
}

export function getActiveLoginAnchor(groupKey?: string): HTMLElement | null {
  if (groupKey && _anchorsByGroup.has(groupKey)) {
    const anchor = _anchorsByGroup.get(groupKey);
    if (anchor?.isConnected) return anchor;
  }
  return activeLoginAnchor;
}
export function onActiveLoginAnchorChange(
listener: (el: HTMLElement | null) => void)
: () => void {
  _anchorListeners.add(listener);
  return () => {
    _anchorListeners.delete(listener);
  };
}
export function setActiveLoginAnchor(el: HTMLElement | null) {
  activeLoginAnchor = el;

  const groupKey = getAnchorGroupKey(el);
  if (groupKey && el) {
    _anchorsByGroup.set(groupKey, el);
    _lastAnchorGroup = groupKey;
  }
  for (const l of _anchorListeners) {
    try {
      l(el);
    } catch {}
  }
}


export function getLastAnchorGroup(): string | null {
  return _lastAnchorGroup;
}

let justFilledFromOverlay = false;
let justFilledResetTimer: number | null = null;

export function getJustFilledFromOverlay(): boolean {
  return justFilledFromOverlay;
}
export function setJustFilledFromOverlay(val: boolean) {
  justFilledFromOverlay = val;
}
export function getJustFilledResetTimer(): number | null {
  return justFilledResetTimer;
}
export function setJustFilledResetTimer(val: number | null) {
  justFilledResetTimer = val;
}