
















import { getActivePair, getActiveForm } from "../../active-pair";
import { FathomRuleset } from "./fathom";
import { extractContext } from "./fathom";
import { getDetectionStats } from "./telemetry";
import { DEFAULT_RULES } from "./rules";
import { classifyFieldsLite, isFieldOptedOut } from "../../autofill/field-model";

let _defaultRuleset: FathomRuleset | null = null;
function getDefaultRuleset(): FathomRuleset {
  if (!_defaultRuleset) {
    _defaultRuleset = new FathomRuleset().addAll(DEFAULT_RULES.slice());
  }
  return _defaultRuleset;
}

declare global {
  interface Window {
    __vk_v3?: V3DebugHook;
  }
}

export interface V3DebugHook {
  fathomPredict: (form?: HTMLFormElement | Document) => unknown;
  getActivePair: () => unknown;
  getActiveForm: () => boolean;
  telemetry: () => unknown;
  pickedIframe: () => string | null;
  classifyFields: () => Array<{
    selector: string;
    type: string;
    confidence: number;
    source: string;
    optedOut: boolean;
  }>;
}

let _exposed = false;

export function exposeV3DebugToDevTools(): void {
  if (typeof window === "undefined") return;
  if (_exposed) return;
  _exposed = true;
  try {
    const hook: V3DebugHook = {
      fathomPredict: (form) => {
        if (form && form !== document) {
          const ctx = extractContext(form as HTMLFormElement);
          const pred = getDefaultRuleset().predict(ctx);
          return { type: pred.type, confidence: pred.confidence, rulesHit: pred.rulesHit.map((r) => r.name) };
        }
        const forms = document.querySelectorAll("form");
        let bestType = "unknown";
        let bestConf = 0;
        let bestRules: string[] = [];
        for (const f of Array.from(forms)) {
          const ctx = extractContext(f);
          const pred = getDefaultRuleset().predict(ctx);
          if (pred.confidence > bestConf) {
            bestType = pred.type;
            bestConf = pred.confidence;
            bestRules = pred.rulesHit.map((r) => r.name);
          }
        }
        if (forms.length === 0) {
          const ctx = extractContext(document.body || document.documentElement);
          const pred = getDefaultRuleset().predict(ctx);
          if (pred.confidence > bestConf) {
            bestType = pred.type;
            bestConf = pred.confidence;
            bestRules = pred.rulesHit.map((r) => r.name);
          }
        }
        return { type: bestType, confidence: bestConf, rulesHit: bestRules };
      },
      getActivePair: () => {
        const pair = getActivePair();
        if (!pair) return null;
        return {
          formId: pair.form?.id ?? null,
          usernameInputName: pair.usernameInput?.getAttribute("name") ?? null,
          passwordInputName: pair.passwordInput?.getAttribute("name") ?? null,
          score: pair.score ?? null
        };
      },
      getActiveForm: () => !!getActiveForm(),
      telemetry: () => {
        const s = getDetectionStats();
        return {
          fathomPredictions: s.fathomPredictions,
          confidenceHigh: s.confidenceDistribution.high,
          confidenceMedium: s.confidenceDistribution.medium,
          confidenceLow: s.confidenceDistribution.low,
          cardContextDetected: s.cardContextDetected ?? 0,
          totpFieldsDetected: s.totpFieldsDetected ?? 0,
          honeypotsDetected: s.honeypotsDetected ?? 0,
          iframesPicked: s.iframesPicked ?? 0,
          iframesSkippedBlacklist: s.iframesSkippedBlacklist ?? 0,
          submissionsObserved: s.submissionsObserved,
          savesPrompted: s.savesPrompted,
          savesAccepted: s.savesAccepted,
          savesRejected: s.savesRejected
        };
      },
      pickedIframe: () => {
        return (window as unknown as {__vk_lastPickedIframe?: string | null;}).
        __vk_lastPickedIframe ?? null;
      },
      classifyFields: () => {
        try {
          const fields = classifyFieldsLite();
          return fields.map((f) => ({
            selector: `name="${f.el.getAttribute("name") || ""}" id="${f.el.id || ""}"`,
            type: f.type,
            confidence: f.confidence,
            source: f.source,
            optedOut: isFieldOptedOut(f.el)
          }));
        } catch {
          return [];
        }
      }
    };
    window.__vk_v3 = hook;
  } catch {

  }
}








export function installDebugBridge(): void {
  if (typeof window === "undefined") return;
  const REQ_EVENT = "vk-debug-request";
  const RES_EVENT = "vk-debug-response";
  document.addEventListener(REQ_EVENT, (e: Event) => {
    const { id, method, args = [] } = (e as CustomEvent).detail || {};
    if (!id || !method) return;
    try {
      const hook = window.__vk_v3;
      if (!hook) {
        document.dispatchEvent(new CustomEvent(RES_EVENT, { detail: { id, result: null, error: "no __vk_v3" } }));
        return;
      }
      const fn = (hook as unknown as Record<string, (...a: unknown[]) => unknown>)[method];
      if (typeof fn !== "function") {
        document.dispatchEvent(new CustomEvent(RES_EVENT, { detail: { id, result: null, error: `no method ${method}` } }));
        return;
      }
      const result = fn.apply(hook, args);
      document.dispatchEvent(new CustomEvent(RES_EVENT, { detail: { id, result } }));
    } catch (err) {
      document.dispatchEvent(new CustomEvent(RES_EVENT, { detail: { id, result: null, error: String(err) } }));
    }
  });
}






export function recordPickedIframe(name: string | null): void {
  if (typeof window === "undefined") return;
  try {
    (window as unknown as {__vk_lastPickedIframe?: string | null;}).__vk_lastPickedIframe = name;
  } catch {

  }
}