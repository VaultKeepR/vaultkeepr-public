






























import { logger } from "@vaultkeepr/logger";
import { getAutocompleteTokens, isPasswordLikeField } from "../../autofill/field-qualifiers";
import { isAutofillEligible, isFieldOptedOut } from "./honeypot";
import { checkElementPresentation } from "./visibility";
import { closestDeep, querySelectorAllDeep } from "../../dom-query";
import { getWebsiteFormScope } from "./website-rules";
export type FormIntent =
"login" |
"signup" |
"changePassword" |
"checkout" |
"identity" |
"unknown";






export type FathomPredicate = (ctx: FathomContext) => boolean;






export interface FathomContext {

  type: string;

  attrs: string;

  autocomplete: string;

  text: string;

  buttonTexts: string;

  pageTitle: string;

  pageUrl: string;

  headings: string;

  meta: string;

  passwordCount: number;

  textFieldCount: number;

  hasRememberMe: boolean;

  hasOAuth: boolean;
}

export interface FathomRule {
  type: FormIntent;

  name: string;

  weight: number;

  when: FathomPredicate;
}

export interface FathomScore {
  type: FormIntent;
  total: number;
  rulesHit: FathomRule[];
}

export interface FathomPrediction {
  type: FormIntent;

  confidence: number;

  scores: FathomScore[];

  rulesHit: FathomRule[];
}




export function asciiNormalize(s: string): string {
  if (!s) return "";
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}










export function rule(
type: FormIntent,
when: FathomPredicate,
weight: number,
name?: string)
: FathomRule {
  if (weight <= 0) {
    throw new Error(`Fathom rule weight must be > 0, got ${weight}`);
  }
  return Object.freeze({
    type,
    name: name ?? `${type}-${weight}`,
    weight,
    when
  });
}



export class FathomRuleset {
  private _rules: FathomRule[] = [];

  add(r: FathomRule): this {
    this._rules.push(r);
    return this;
  }

  addAll(rs: FathomRule[]): this {
    for (const r of rs) this._rules.push(r);
    return this;
  }

  get rules(): readonly FathomRule[] {
    return this._rules;
  }

  size(): number {
    return this._rules.length;
  }





  score(ctx: FathomContext): FathomScore[] {
    const byType = new Map<FormIntent, FathomScore>();
    for (const r of this._rules) {
      let hit = false;
      try {
        hit = r.when(ctx);
      } catch {


        hit = false;
      }
      if (!hit) continue;
      const entry = byType.get(r.type) ?? {
        type: r.type,
        total: 0,
        rulesHit: []
      };
      entry.total += r.weight;
      entry.rulesHit.push(r);
      byType.set(r.type, entry);
    }
    return Array.from(byType.values()).sort((a, b) => b.total - a.total);
  }









  predict(ctx: FathomContext): FathomPrediction {
    const scores = this.score(ctx);
    if (scores.length === 0) {
      return { type: "unknown", confidence: 0, scores: [], rulesHit: [] };
    }

    const totalAll = scores.reduce((acc, s) => acc + s.total, 0);



    for (let i = 1; i < scores.length; i++) {
      const prev = scores[i - 1];
      const cur = scores[i];
      if (cur.total === prev.total && tiePriority(cur.type) < tiePriority(prev.type)) {
        scores[i - 1] = cur;
        scores[i] = prev;
      }
    }

    const winner = scores[0];
    const confidence = Math.min(
      100,
      Math.round(winner.total / totalAll * 100)
    );

    return {
      type: winner.type,
      confidence,
      scores,
      rulesHit: winner.rulesHit
    };
  }
}

const TIE_PRIORITY: Record<FormIntent, number> = {
  login: 0,
  signup: 1,
  changePassword: 2,
  checkout: 3,
  identity: 4,
  unknown: 99
};
function tiePriority(t: FormIntent): number {
  return TIE_PRIORITY[t] ?? 99;
}







export function extractContext(el: Element | null): FathomContext {
  const empty: FathomContext = {
    type: "",
    attrs: "",
    autocomplete: "",
    text: "",
    buttonTexts: "",
    pageTitle: "",
    pageUrl: "",
    headings: "",
    meta: "",
    passwordCount: 0,
    textFieldCount: 0,
    hasRememberMe: false,
    hasOAuth: false
  };
  if (!el) return empty;
  if (typeof el.querySelector !== "function") return empty;
  if (isFieldOptedOut(el) || !checkElementPresentation(el).visible || (el.tagName === "INPUT" && !isAutofillEligible(el))) {
    // Preserve descriptive native type for debug callers, but no evidence from
    // an excluded/detached field may participate in a workflow prediction.
    return { ...empty, type: ((el as HTMLInputElement).type || el.getAttribute("type") || "").toLowerCase() };
  }


  const tag = el.tagName?.toLowerCase() ?? "";
  const type = ((el as HTMLInputElement).type || el.getAttribute?.("type") || "").toLowerCase();
  const name = (el as HTMLInputElement).name || el.getAttribute?.("name") || "";
  const id = el.id ?? "";
  const placeholder = (el as HTMLInputElement).placeholder || el.getAttribute?.("placeholder") || "";
  const ariaLabel = el.getAttribute?.("aria-label") ?? "";
  const autocomplete = (
  el.getAttribute?.("autocomplete") || "").toLowerCase();
  const text = asciiNormalize(el.textContent ?? "");
  const attrs = asciiNormalize(
    [name, id, placeholder, ariaLabel].filter(Boolean).join(" ")
  );


  const form = (el as HTMLInputElement).form || closestDeep(el, "form") ||
    getWebsiteFormScope(el) || closestDeep(el, 'section, [role="form"], [role="dialog"]');
  let passwordCount = 0;
  let textFieldCount = 0;
  let buttonTexts = "";
  let hasRememberMe = false;
  let hasOAuth = false;
  if (form) {
    const inputs = querySelectorAllDeep<HTMLInputElement>("input", form);
    for (const inp of Array.from(inputs)) {
      if (!isAutofillEligible(inp)) continue;
      const t = (inp as HTMLInputElement).type?.toLowerCase?.() ?? "";
      if (isPasswordLikeField(inp)) passwordCount++;else
      if (
      t === "text" ||
      t === "email" ||
      t === "tel" ||
      t === "number")

      textFieldCount++;
      if (t === "checkbox") {
        const ctxt = asciiNormalize(
          `${(inp as HTMLInputElement).name} ${inp.id} ${
          inp.closest?.("label")?.textContent ?? ""}`

        );
        if (/(remember[-_ ]?me|rester|rester|garder|connexion)/i.test(ctxt))
        hasRememberMe = true;
      }
    }
    const buttons = querySelectorAllDeep<HTMLElement>(
      'button[type="submit"], input[type="submit"], button:not([type])', form
    );
    const btnTexts: string[] = [];
    for (const btn of Array.from(buttons).slice(0, 5)) {
      if (!checkElementPresentation(btn).visible || isFieldOptedOut(btn) || (btn as HTMLButtonElement).disabled) continue;
      const bt = asciiNormalize(
        btn.textContent ||
        (btn as HTMLInputElement).value ||
        btn.getAttribute?.("aria-label") ||
        ""
      ).trim();
      if (bt) btnTexts.push(bt);
    }
    buttonTexts = btnTexts.join(" | ");

    const allButtons = querySelectorAllDeep<HTMLElement>(
      'button, a[role="button"], [role="button"]', form
    );
    for (const b of Array.from(allButtons)) {
      if (!checkElementPresentation(b).visible || isFieldOptedOut(b)) continue;
      const t = asciiNormalize(b.textContent ?? "");
      if (
      /(google|apple|facebook|twitter|github|microsoft|linkedin|continue\s+with|sign\s+in\s+with|connexion\s+avec|continuer\s+avec|anmelden\s+mit)/i.test(
        t
      ))
      {
        hasOAuth = true;
        break;
      }
    }
  } else {

    const allInputs = querySelectorAllDeep<HTMLInputElement>("input").filter((input) => !closestDeep(input, "form"));
    for (const inp of Array.from(allInputs)) {
      if (!isAutofillEligible(inp)) continue;
      const t = ((inp as HTMLInputElement).type || inp.getAttribute?.("type") || "").toLowerCase();
      if (isPasswordLikeField(inp)) passwordCount++;else
      if (t === "text" || t === "email") textFieldCount++;
    }
    // Web-component hosts (Reddit faceplate-text-input, Lit design systems):
    // the HOST carries type/autocomplete semantics, the real <input> lives
    // in its shadow root — count them too, without double-counting.
    const customHosts = querySelectorAllDeep<HTMLElement>('[type="password"], [autocomplete="current-password"], [autocomplete="new-password"]');
    passwordCount += Array.from(customHosts).filter(
      (h) => h.tagName !== "INPUT" && h.tagName !== "TEXTAREA" && isAutofillEligible(h) && !closestDeep(h, "form") &&
        !querySelectorAllDeep<HTMLInputElement>("input", h).some((input) => input.type === "password" || getAutocompleteTokens(input).some((token) => token === "current-password" || token === "new-password"))
    ).length;
  }


  const pageTitle = asciiNormalize(document?.title ?? "");
  const pageUrl = asciiNormalize(
    typeof window !== "undefined" ? window.location?.href ?? "" : ""
  );
  let headings = "";
  if (typeof document?.querySelectorAll === "function") {
    const hEls = querySelectorAllDeep<HTMLElement>("h1, h2, h3", form ?? document);
    const hTexts: string[] = [];
    for (const h of Array.from(hEls).filter((heading) => checkElementPresentation(heading).visible && !isFieldOptedOut(heading)).slice(0, 5)) {
      const t = asciiNormalize(h.textContent ?? "");
      if (t) hTexts.push(t);
    }
    headings = hTexts.join(" | ");
  }
  let meta = "";
  if (typeof document?.querySelector === "function") {
    const metaSel = [
    'meta[name="description"]',
    'meta[property="og:title"]',
    'meta[property="og:description"]'];

    const metaParts: string[] = [];
    for (const sel of metaSel) {
      const m = document.querySelector(sel);
      const c = m?.getAttribute?.("content");
      if (c) metaParts.push(asciiNormalize(c));
    }
    meta = metaParts.join(" | ");
  }

  return {
    type,
    attrs,
    autocomplete,
    text,
    buttonTexts,
    pageTitle,
    pageUrl,
    headings,
    meta,
    passwordCount,
    textFieldCount,
    hasRememberMe,
    hasOAuth
  };
}






















export function withMaxExecutionTime<T>(
fn: (shouldAbort: () => boolean) => T,
options: {maxTimeMs?: number;hardKillMs?: number;fallback: T;})
: T {
  const maxTime = options.maxTimeMs ?? 50;
  const deadline = performance.now() + maxTime;
  const shouldAbort = (): boolean => performance.now() > deadline;

  let hardKillTimer: ReturnType<typeof setTimeout> | null = null;
  if (options.hardKillMs && options.hardKillMs > 0) {
    hardKillTimer = setTimeout(() => {
      throw new Error("VK detection hard-kill: exceeded max execution time");
    }, options.hardKillMs);
  }

  try {
    return fn(shouldAbort);
  } catch (err) {
    logger.warn("[Mini-Fathom] Detection aborted:", err);
    return options.fallback;
  } finally {
    if (hardKillTimer) clearTimeout(hardKillTimer);
  }
}