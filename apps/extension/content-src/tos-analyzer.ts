


















import { logger } from "@vaultkeepr/logger";
import { querySelectorAllDeep } from "./dom-query";
import { overlayManager } from "./overlays-v2";
import type { TosIndicator, TosPhase } from "./overlays-v2/overlays/tos-banner";
import type { TosAnalysisResult, TosFlags } from "../tos-types";
import { t as tI18n } from "@vaultkeepr/i18n";
import { fr as frMessages } from "@vaultkeepr/i18n";
import { registerMessages } from "@vaultkeepr/i18n";

registerMessages("fr", frMessages);
import type { Locale } from "@vaultkeepr/i18n";








const TOS_URL_KEYWORDS = [

"terms",
"privacy",
"tos",
"conditions",
"cookies",
"gdpr",
"ccpa",
"legal",
"license",
"licence",
"eula",
"acceptable-use",
"disclaimer",

"cgu",
"cgv",
"cgs",
"mentions-legales",
"mentions_legales",
"conditions-generales",
"conditions-utilisation",
"conditions-vente",
"politique-confidentialite",
"vie-privee",
"donnees-personnelles",

"datenschutz",
"impressum",
"agb",
"nutzungsbedingungen",
"widerrufsbelehrung",

"aviso-legal",
"politica-de-privacidad",
"terminos-y-condiciones",
"proteccion-de-datos",

"informativa-privacy",
"termini-e-condizioni",
"note-legali",

"politica-de-privacidade",
"termos-de-uso"];



let _inFlight = false;
let _completed = false;

export function isTosAnalysisInFlight(): boolean {
  return _inFlight;
}

export function isTosAnalysisComplete(): boolean {
  return _completed;
}






export function markTosComplete(): void {
  _completed = true;
  _inFlight = false;
}


export function __resetTosAnalyzerForTests(): void {
  _inFlight = false;
  _completed = false;
}










function buildIndicators(flags: TosFlags, locale: Locale): TosIndicator[] {
  const out: TosIndicator[] = [];
  out.push({
    label: flags.dataSelling ?
    tI18n(locale, "contentScript.tos.dataSharingDanger") :
    tI18n(locale, "contentScript.tos.dataSharingSafe"),
    severity: flags.dataSelling ? "danger" : "safe"
  });
  out.push({
    label: flags.hardDeletion ?
    tI18n(locale, "contentScript.tos.deletionWarning") :
    tI18n(locale, "contentScript.tos.deletionSafe"),
    severity: flags.hardDeletion ? "warning" : "safe"
  });
  out.push({
    label: flags.tracking ?
    tI18n(locale, "contentScript.tos.trackingDanger") :
    tI18n(locale, "contentScript.tos.trackingSafe"),
    severity: flags.tracking ? "warning" : "safe"
  });
  out.push({
    label: flags.bindingArbitration ?
    tI18n(locale, "contentScript.tos.arbitrDanger") :
    tI18n(locale, "contentScript.tos.arbitrSafe"),
    severity: flags.bindingArbitration ? "warning" : "safe"
  });
  out.push({
    label: flags.unilateralChanges ?
    tI18n(locale, "contentScript.tos.unilateralDanger") :
    tI18n(locale, "contentScript.tos.unilateralSafe"),
    severity: flags.unilateralChanges ? "warning" : "safe"
  });
  out.push({
    label: flags.liabilityLimitation ?
    tI18n(locale, "contentScript.tos.liabilityDanger") :
    tI18n(locale, "contentScript.tos.liabilitySafe"),
    severity: flags.liabilityLimitation ? "warning" : "safe"
  });
  return out;
}

function isTosLink(a: HTMLAnchorElement): boolean {
  const href = (a.href || "").toLowerCase();
  if (!href || !href.startsWith("http")) return false;
  if (href === window.location.href || href.endsWith("#")) return false;
  return TOS_URL_KEYWORDS.some((kw) => href.includes(kw));
}

function collectTosUrls(): string[] {
  const anchors = querySelectorAllDeep<HTMLAnchorElement>("a");
  const out: string[] = [];
  for (const a of anchors) {
    if (!isTosLink(a)) continue;
    const href = a.href;
    if (!out.includes(href)) out.push(href);
    if (out.length >= 3) break;
  }
  return out;
}

function resolveLang(): Locale {






  let stored: string | null = null;
  try {
    stored = localStorage.getItem("vaultkeeper_locale");
  } catch {}
  if (stored === "fr" || stored === "en") return stored;
  const nav =
  typeof navigator !== "undefined" &&
  (navigator.language || "").slice(0, 2) ||
  "en";
  return nav === "fr" ? "fr" : "en";
}











export function triggerTosAnalysis(): void {
  try {
    if (_inFlight || _completed) return;


    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get(
        ["vk_tos_analysis_enabled", "vaultkeeper_locale"],
        (r) => {
          if (r?.vk_tos_analysis_enabled !== true) return;
          const stored = r?.vaultkeeper_locale;
          runTosAnalysis(stored === "fr" || stored === "en" ? stored : undefined);
        }
      );
    } else {
      runTosAnalysis();
    }
  } catch (err) {
    logger.error("[VK] triggerTosAnalysis failed", err);
    _inFlight = false;
  }
}

function runTosAnalysis(preferredLocale?: Locale): void {
  try {
    if (_inFlight || _completed) return;

    const tosUrls = collectTosUrls();
    if (tosUrls.length === 0) return;




    overlayManager.open("tos", {
      props: {
        url: location.href,
        phase: "loading" as TosPhase
      }
    });
    _inFlight = true;

    const lang = preferredLocale ?? resolveLang();

    const showTosOverlay = (
      phase: TosPhase,
      props: Partial<{ indicators: TosIndicator[]; summary: string; riskScore: number; matchedClauses: unknown; mode: string; complete: boolean; error: string }>
    ): void => {
      overlayManager.open("tos", {
        props: {
          url: location.href,
          phase,
          ...props
        }
      });
      if (phase !== "loading") markTosComplete();
    };

    const handleTosResponse = (response?: { ok?: boolean; data?: unknown; error?: string }): void => {
      queueMicrotask(() => {

        void chrome.runtime.lastError;
        if (chrome.runtime.lastError) {
          showTosOverlay("error", { error: chrome.runtime.lastError.message || "TOS analysis failed" });
          return;
        }
        if (!response || response.ok === false || !response.data) {
          _inFlight = false;
          showTosOverlay("error", { error: response?.error || "TOS analysis failed" });
          return;
        }
        const data = response.data as TosAnalysisResult;
        const indicators = buildIndicators(data.flags, lang);
        showTosOverlay("result", {
          indicators,
          summary: data.summary,
          riskScore: data.riskScore,
          matchedClauses: data.matchedClauses,
          mode: data.mode,
          complete: data.coverage?.complete
        });
      });
    };

    const sameOriginUrls = tosUrls.filter((u) => {
      try {
        return new URL(u).origin === location.origin;
      } catch {
        return false;
      }
    });
    const remoteUrls = tosUrls.filter((u) => !sameOriginUrls.includes(u));

    const analyzeRemote = (): void => {
      if (remoteUrls.length === 0) {
        showTosOverlay("error", { error: "TOS analysis failed" });
        return;
      }
      chrome.runtime.sendMessage(
        {
          type: "ANALYZE_TOS",
          urls: remoteUrls,
          pageUrl: location.href,
          lang
        },
        (response) => {
          handleTosResponse(response);
        }
      );
    };

    // Same-origin candidates: le SW ne peut pas fetch un site tiers (CSP extension
    // + CORS), ici le content script est sur l'origine elle-meme.
    const trySameOrigin = (i: number): void => {
      if (i >= sameOriginUrls.length) {
        analyzeRemote();
        return;
      }
      const url = sameOriginUrls[i];
      fetch(url, { credentials: "omit", redirect: "follow" }).
        then((res) => {
          if (!res.ok) throw new Error(String(res.status));
          return res.text();
        }).
        then((html) => {
          chrome.runtime.sendMessage(
            {
              type: "ANALYZE_TOS_HTML",
              html,
              url,
              pageUrl: location.href,
              lang
            },
            (response) => {
              queueMicrotask(() => {
                const failed = chrome.runtime.lastError ||
                  !response || response.ok === false || !response.data;
                if (failed) {
                  trySameOrigin(i + 1);
                  return;
                }
                handleTosResponse(response);
              });
            }
          );
        }).
        catch(() => {
          trySameOrigin(i + 1);
        });
    };

    if (sameOriginUrls.length > 0) {
      trySameOrigin(0);
    } else {
      analyzeRemote();
    }
  } catch (err) {
    logger.error("[VK] triggerTosAnalysis failed", err);
    _inFlight = false;
  }
}

