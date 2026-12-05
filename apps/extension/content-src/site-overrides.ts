















import { logger } from "@vaultkeepr/logger";
export interface SiteOverrideSelectors {
  username?: string;
  password?: string;
  submit?: string;
  cardNumber?: string;
  expiry?: string;
  cvc?: string;
}

export interface SiteOverrideRule {
  id: string;
  domains: string[];
  paths?: string[];
  intent?: "login" | "signup" | "checkout" | "changePassword";
  selectors: SiteOverrideSelectors;
  scoreBoost?: number;
  notes?: string;
}

export interface SiteOverridesData {
  version: number;
  updatedAt: string;
  rules: SiteOverrideRule[];
}

export interface SiteOverrideMatch {
  rule: SiteOverrideRule;
  matchedDomain: string;
  matchedPath?: string;
}

export interface AppliedOverrideResult {

  matched: boolean;

  rule?: SiteOverrideRule;

  usernameInput?: HTMLInputElement | null;

  passwordInput?: HTMLInputElement | null;

  submitButton?: HTMLElement | null;

  intent?: SiteOverrideRule["intent"];

  scoreBoost: number;
}



let _overridesCache: SiteOverridesData | null = null;
let _overridesPromise: Promise<SiteOverridesData> | null = null;
let _currentPageOverride: AppliedOverrideResult | null = null;



function normalizeDomain(domain: string): string {
  return domain.toLowerCase().replace(/^www\./, "");
}








export function domainMatches(pattern: string, hostname: string): boolean {
  const pat = normalizeDomain(pattern);
  const host = normalizeDomain(hostname);

  if (pat === "*") return true;


  if (pat.endsWith(".*")) {
    const prefix = pat.slice(0, -2);
    return host === prefix || host.startsWith(prefix + ".");
  }


  if (pat.startsWith("*.")) {
    const suffix = pat.slice(2);
    return host === suffix || host.endsWith("." + suffix);
  }

  return pat === host;
}



function pathMatches(pattern: string, pathname: string): boolean {
  if (pattern === "/*" || pattern === "*") return true;
  const p = pathname.toLowerCase();
  const pat = pattern.toLowerCase();
  if (pat.endsWith("*")) {
    return p.startsWith(pat.slice(0, -1));
  }
  return p === pat || p.startsWith(pat + "/");
}



export function matchRules(
data: SiteOverridesData,
url: URL)
: SiteOverrideMatch | null {
  for (const rule of data.rules) {
    const domainMatch = rule.domains.some((d) => domainMatches(d, url.hostname));
    if (!domainMatch) continue;

    if (!rule.paths || rule.paths.length === 0) {
      return { rule, matchedDomain: url.hostname };
    }

    const pathMatch = rule.paths.some((p) => pathMatches(p, url.pathname));
    if (pathMatch) {
      return { rule, matchedDomain: url.hostname, matchedPath: url.pathname };
    }
  }
  return null;
}









import overridesJson from "../site-overrides.json";

export async function loadSiteOverrides(): Promise<SiteOverridesData> {
  if (_overridesCache) return _overridesCache;
  if (_overridesPromise) return _overridesPromise;

  _overridesPromise = (async () => {
    try {
      const json = overridesJson as unknown as SiteOverridesData;
      _overridesCache = json;
      return json;
    } catch (e) {
      logger.warn("[VK] Failed to load site-overrides.json:", e);
      const empty: SiteOverridesData = { version: 0, updatedAt: "", rules: [] };
      _overridesCache = empty;
      return empty;
    }
  })();

  return _overridesPromise;
}




export function getCachedSiteOverrides(): SiteOverridesData | null {
  return _overridesCache;
}




export function setSiteOverridesForTesting(data: SiteOverridesData): void {
  _overridesCache = data;
  _overridesPromise = Promise.resolve(data);
  refreshCurrentPageOverride();
}




export function resetSiteOverridesCache(): void {
  _overridesCache = null;
  _overridesPromise = null;
  _currentPageOverride = null;
}



function querySelector<T extends HTMLElement>(selector?: string): T | null {
  if (!selector) return null;

  const all = document.querySelectorAll<T>(selector);
  for (const el of Array.from(all)) {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden") {
      return el;
    }
  }
  return all[0] || null;
}







export function getCurrentPageOverride(): AppliedOverrideResult {
  if (_currentPageOverride) return _currentPageOverride;

  const data = getCachedSiteOverrides();
  if (!data) {
    return { matched: false, scoreBoost: 0 };
  }

  const match = matchRules(data, new URL(window.location.href));

  if (!match) {
    _currentPageOverride = { matched: false, scoreBoost: 0 };
    return _currentPageOverride;
  }

  const rule = match.rule;
  const result: AppliedOverrideResult = {
    matched: true,
    rule,
    usernameInput: rule.selectors.username ?
    querySelector<HTMLInputElement>(rule.selectors.username) :
    undefined,
    passwordInput: rule.selectors.password ?
    querySelector<HTMLInputElement>(rule.selectors.password) :
    undefined,
    submitButton: rule.selectors.submit ?
    querySelector<HTMLElement>(rule.selectors.submit) :
    undefined,
    intent: rule.intent,
    scoreBoost: rule.scoreBoost || 0
  };

  _currentPageOverride = result;
  return result;
}





export async function ensureCurrentPageOverride(): Promise<AppliedOverrideResult> {
  await loadSiteOverrides();
  return getCurrentPageOverride();
}




export function getCachedCurrentPageOverride(): AppliedOverrideResult {
  return _currentPageOverride || { matched: false, scoreBoost: 0 };
}




export function refreshCurrentPageOverride(): AppliedOverrideResult {
  _currentPageOverride = null;
  return getCurrentPageOverride();
}






export function hasSiteOverride(): boolean {
  return getCurrentPageOverride().matched;
}




export function applyScoreBoost(baseScore: number, boost: number): number {
  return Math.min(100, Math.max(0, baseScore + boost));
}