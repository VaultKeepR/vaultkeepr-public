
















import { getTextFromNode, VaultEntryLike } from "./utils";
import { querySelectorAllDeep, closestDeep } from "./dom-query";
import { isTrulyVisible, isLoginField, getAssociatedLabelText, isLikelySearchOrFilterInput } from "./login-detect";
import { analyzePageContext, PageContextResult } from "./page-context";
import { analyzeFormContext, FormContextResult } from "./form-context";
import { getAutocompleteTokens } from "./autofill/field-qualifiers";
import { isAutofillEligible } from "./v3/detection/honeypot";
import { getWebsiteFieldType } from "./v3/detection/website-rules";



export interface FieldSignals {
  websiteRuleMatch?: boolean;

  autocompleteMatch: boolean;

  nameIdMatch: boolean;

  nameIdPartial: boolean;

  labelMatch: boolean;

  fieldTypeBonus: number;

  penalty: number;
}

export interface ScoringContext {
  pageContext: PageContextResult;
  formContext: FormContextResult;

  totalPairs: number;

  hasPassword: boolean;

  usernameByAutocomplete: boolean;

  proximityScore: number;
}

export interface ConfidenceScore {

  score: number;

  breakdown: {
    field: number;
    form: number;
    page: number;
    proximity: number;
  };

  reason: string;
}







function scoreFieldSignals(
field: HTMLInputElement,
context: "username" | "password")
: FieldSignals {
  const ac = getAutocompleteTokens(field);
  const siteType = getWebsiteFieldType(field);
  const websiteRuleMatch = context === "username" ? siteType === "USERNAME" || siteType === "EMAIL" :
    siteType === "PASSWORD_CURRENT" || siteType === "PASSWORD_NEW" || siteType === "PASSWORD_CONFIRM";
  const name = (field.name || "").toLowerCase();
  const id = (field.id || "").toLowerCase();
  const nameId = `${name} ${id}`;


  let autocompleteMatch = false;
  if (context === "username") {
    autocompleteMatch = ac.includes("username") || ac.includes("email") || ac.includes("webauthn");
  } else {
    autocompleteMatch = ac.includes("current-password") || ac.includes("new-password");
  }


  const usernamePatterns = /^(user[-_]?name|e[-_]?mail|login|identifiant|utilisateur|courriel|pseudo|account|member|session|log[-_]?on|id|user[-_]?id|user[-_]?login)$/i;
  const passwordPatterns = /^(pass(?:word|wd|w)?|pwd|mot[-_]?de[-_]?pass|kennwort|contrasena)$/i;

  const nameIdExact = context === "username" ?
  usernamePatterns.test(name) || usernamePatterns.test(id) :
  passwordPatterns.test(name) || passwordPatterns.test(id);

  const nameIdPartial = context === "username" ?
  /user[-_]?name|e[-_]?mail|login|identif|account|member|log[-_]?on/i.test(nameId) :
  /pass|pwd|mot[-_]?de[-_]?pass/i.test(nameId);


  const label = getAssociatedLabelText(field);
  const labelMatch = context === "username" ?
  /email|e-mail|utilisateur|identifiant|login|username|courriel|compte/i.test(label) :
  /mot de passe|password|passwort|contrasena|pwd/i.test(label);


  let fieldTypeBonus = 0;
  if (context === "password" && field.type === "password") {
    fieldTypeBonus = 5;
  } else if (context === "username" && (field.type === "email" || field.type === "tel")) {
    fieldTypeBonus = 3;
  }


  let penalty = 0;
  if (isLikelySearchOrFilterInput(field)) {
    penalty = 20;
  }
  const formCtx = closestDeep(field, "form");
  if (formCtx) {
    const formText = (formCtx.className || "").toLowerCase() + " " + (formCtx.id || "").toLowerCase();
    if (/newsletter|subscribe|contact|support|feedback|comment|ticket/i.test(formText)) {
      penalty += 10;
    }
  }

  return {
    websiteRuleMatch,
    autocompleteMatch,
    nameIdMatch: nameIdExact,
    nameIdPartial,
    labelMatch,
    fieldTypeBonus,
    penalty
  };
}




function fieldSignalsToScore(signals: FieldSignals): number {
  let score = 0;
  if (signals.websiteRuleMatch) score += 25;
  if (signals.autocompleteMatch) score += 15;
  if (signals.nameIdMatch) score += 12;else
  if (signals.nameIdPartial) score += 6;
  if (signals.labelMatch) score += 4;
  score += signals.fieldTypeBonus;
  score -= signals.penalty;
  return Math.max(0, Math.min(40, score));
}






function scoreFormContext(fc: FormContextResult): number {

  if (fc.intent === "login" && fc.confidence >= 50) {
    return Math.round(25 * (fc.confidence / 100));
  }
  if (fc.intent === "login" && fc.confidence >= 25) {
    return Math.round(15 * (fc.confidence / 100));
  }

  if (fc.intent === "signup" || fc.intent === "checkout") {
    return Math.round(5 * (1 - fc.confidence / 100));
  }

  if (fc.intent === "unknown") {
    return 5;
  }
  return 0;
}






function scorePageContext(pc: PageContextResult): number {
  // A change-password page must not credit the login picker: recovery/reset
  // forms are email-only and the changePassword overlay owns that page.
  if (pc.intent === "changePassword") {
    return 0;
  }
  if (pc.intent === "login" && pc.confidence >= 50) {
    return Math.round(20 * (pc.confidence / 100));
  }
  if (pc.intent === "login" && pc.confidence >= 25) {
    return Math.round(12 * (pc.confidence / 100));
  }
  if (pc.intent === "signup" || pc.intent === "checkout") {
    return Math.round(3 * (1 - pc.confidence / 100));
  }
  return 3;
}






function proximityFromPass(pass: number): number {




  const map: Record<number, number> = { 1: 15, 2: 12, 3: 10, 4: 7 };
  return map[pass] || 5;
}











export function computeConfidence(
pair: {usernameInput: HTMLInputElement | null;passwordInput: HTMLInputElement | null;form: HTMLFormElement | null;},
pass: number,
ctx: ScoringContext)
: ConfidenceScore {
  if ((pair.usernameInput && !isAutofillEligible(pair.usernameInput)) || (pair.passwordInput && !isAutofillEligible(pair.passwordInput))) {
    return { score: 0, breakdown: { field: 0, form: 0, page: 0, proximity: 0 }, reason: "pair contains an excluded field" };
  }
  if (pair.usernameInput && !pair.passwordInput && !isLoginField(pair.usernameInput)) {
    return { score: 0, breakdown: { field: 0, form: 0, page: 0, proximity: 0 }, reason: "username step is not a credential field" };
  }
  let fieldScore = 0;
  if (pair.usernameInput) {
    const userSignals = scoreFieldSignals(pair.usernameInput, "username");
    fieldScore += fieldSignalsToScore(userSignals);
  }
  if (pair.passwordInput) {
    const pwSignals = scoreFieldSignals(pair.passwordInput, "password");
    fieldScore += fieldSignalsToScore(pwSignals);
  }

  if (pair.usernameInput && pair.passwordInput) {
    fieldScore += 3;
  }

  const usernameTokens = pair.usernameInput ? getAutocompleteTokens(pair.usernameInput) : [];
  const usernameRule = pair.usernameInput ? getWebsiteFieldType(pair.usernameInput) : null;
  if (ctx.usernameByAutocomplete || usernameRule === "USERNAME" || usernameRule === "EMAIL" || usernameTokens.some((token) => token === "username" || token === "email" || token === "webauthn")) {
    fieldScore += 5;
  }
  fieldScore = Math.min(40, fieldScore);


  const formScore = scoreFormContext(ctx.formContext);


  const pageScore = scorePageContext(ctx.pageContext);


  const proximityScore = ctx.proximityScore || proximityFromPass(pass);


  const raw = fieldScore + formScore + pageScore + proximityScore;
  const score = Math.max(0, Math.min(100, raw));


  const reasons: string[] = [];
  if (fieldScore >= 30) reasons.push("strong field signals");else
  if (fieldScore >= 15) reasons.push("moderate field signals");else
  reasons.push("weak field signals");
  if (formScore >= 15) reasons.push("form context confirms login");
  if (pageScore >= 12) reasons.push("page context confirms login");
  if (proximityScore >= 12) reasons.push("fields close in DOM");else
  if (proximityScore <= 7) reasons.push("fallback detection");

  return {
    score,
    breakdown: { field: fieldScore, form: formScore, page: pageScore, proximity: proximityScore },
    reason: reasons.join("; ")
  };
}



let _cachedPageContext: PageContextResult | null = null;
let _pageContextTimestamp = 0;
const PAGE_CONTEXT_TTL_MS = 2000;




export function getCachedPageContext(): PageContextResult {
  const now = Date.now();
  if (_cachedPageContext && now - _pageContextTimestamp < PAGE_CONTEXT_TTL_MS) {
    return _cachedPageContext;
  }
  _cachedPageContext = analyzePageContext();
  _pageContextTimestamp = now;
  return _cachedPageContext;
}




export function _resetPageContextCacheForTesting(): void {
  _cachedPageContext = null;
  _pageContextTimestamp = 0;
}