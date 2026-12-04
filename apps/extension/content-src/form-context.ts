














import { getTextFromNode, stripDiacritics } from "./utils";
import { querySelectorAllDeep, closestDeep } from "./dom-query";
import { getAutocompleteTokens, isPasswordLikeField } from "./autofill/field-qualifiers";
import { isAutofillEligible, isFieldOptedOut } from "./v3/detection/honeypot";
import { checkElementPresentation } from "./v3/detection/visibility";
import { getWebsiteFormIntent } from "./v3/detection/website-rules";




















export type SignalIntent =
"login" |
"signup" |
"checkout" |
"changePassword" |
"identity" |
"neutral";

export interface FormSignal {
  type: "heading" | "button" | "surrounding" | "oauth" | "structure";
  intent: SignalIntent;
  weight: number;
  detail: string;
}

export interface FormContextResult {
  intent: "login" | "signup" | "checkout" | "changePassword" | "identity" | "unknown";
  confidence: number;
  signals: FormSignal[];
}














const LOGIN_KEYWORDS = [
"sign in",
"signin",
"log in",
"login",
"se connecter",
"connexion",
"anmelden"];


const SIGNUP_KEYWORDS = [
"sign up",
"signup",
"create account",
"register",
"inscription",
"creer un compte",
"creer votre compte",
"registrieren"];


const CHECKOUT_KEYWORDS = ["checkout", "payment", "paiement", "bestellung", "order"];

const CHANGE_PASSWORD_KEYWORDS = [
"change password",
"forgot password",
"reset password",
"changer le mot de passe",
"mot de passe oublie"];


const LOGIN_BUTTON_PATTERNS = [

/sign\s?in/i, /log\s?in/i, /log\s?on/i, /authenticate/i,
/continue/i, /submit/i, /enter/i, /access/i, /unlock/i,
/next/i, /proceed/i,

/se connecter/i, /connexion/i, /connecter/i, /connectez/i,
/authentifier/i, /soumettre/i, /acceder/i, /entrez/i,
/continuer/i, /suivant/i,

/anmelden/i, /einloggen/i, /weiter/i];


const SIGNUP_BUTTON_PATTERNS = [

/sign\s?up/i, /create\s?(an?\s?)?account/i, /register/i,
/join/i, /get\s?started/i, /create\s?profile/i,
/start/i, /free\s?trial/i,



/creer\s+(?:mon|ton|son|votre|un|une|le|la|mes|tes|ses|nos|vos)\s+compte/i,
/s'?inscrire/i, /inscription/i,
/rejoindre/i, /commencer/i, /demarrer/i,

/registrieren/i, /konto\s?erstellen/i];


const CHECKOUT_BUTTON_PATTERNS = [

/place\s?order/i, /complete\s?(your\s?)?order/i, /pay\s?now/i,
/confirm\s?payment/i, /submit\s?order/i, /buy\s?now/i,
/proceed\s?to\s?payment/i, /finalize/i,

/valider\s?(la\s?)?commande/i, /payer/i, /finaliser/i,
/confirmer\s?le\s?paiement/i, /commander/i,

/bestellen/i, /zahlung/i];


const CHANGE_PASSWORD_BUTTON_PATTERNS = [

/change\s?password/i, /update\s?password/i, /save\s?password/i,
/reset\s?password/i, /set\s?password/i,

/changer\s?(le\s?)?mot\s?de\s?pass/i, /enregistrer\s?(le\s?)?mot/i,
/reinitialiser/i];



const OAUTH_PROVIDER_PATTERNS = [
/google/i, /apple/i, /facebook/i, /twitter/i, /github/i,
/microsoft/i, /linkedin/i, /sso/i, /oauth/i,
/sign\s?in\s?with/i, /connecter\s?avec/i, /continuer\s?avec/i,
/connexion\s?avec/i, /anmelden\s?mit/i];



const REMEMBER_ME_PATTERNS = [
/remember\s?me/i, /rester\s?connect/i, /garder\s?la\s?session/i,
/angemeldet\s?bleiben/i, /no\s?me\s?olvides/i];




function analyzeFormHeading(form: HTMLFormElement | null): FormSignal[] {
  const signals: FormSignal[] = [];
  if (!form) return signals;


  const legend = querySelectorAllDeep<HTMLElement>("legend", form)[0];
  if (legend && checkElementPresentation(legend).visible && !isFieldOptedOut(legend)) {
    const text = stripDiacritics(getTextFromNode(legend).toLowerCase());
    addKeywordSignals(signals, text, "heading");
  }


  const headings = querySelectorAllDeep<HTMLElement>("h1, h2, h3, h4", form);
  for (const h of headings.filter((heading) => checkElementPresentation(heading).visible && !isFieldOptedOut(heading)).slice(0, 3)) {
    const text = stripDiacritics(getTextFromNode(h).toLowerCase());
    if (text) addKeywordSignals(signals, text, "heading");
  }


  const formLabel = stripDiacritics((form.getAttribute("aria-label") || "").toLowerCase());
  if (formLabel) addKeywordSignals(signals, formLabel, "heading");

  const formTitle = stripDiacritics((form.getAttribute("title") || "").toLowerCase());
  if (formTitle) addKeywordSignals(signals, formTitle, "heading");

  return signals;
}

function analyzeSubmitButton(form: HTMLFormElement | null): FormSignal[] {
  const signals: FormSignal[] = [];
  if (!form) return signals;

  const submitBtns = querySelectorAllDeep<HTMLButtonElement | HTMLInputElement>(
    'button[type="submit"], input[type="submit"], button:not([type])', form
  );

  for (const btn of Array.from(submitBtns).slice(0, 3)) {
    if (!checkElementPresentation(btn).visible || isFieldOptedOut(btn) || btn.disabled) continue;
    const text = stripDiacritics(
      (
      btn.textContent ||
      (btn as HTMLInputElement).value ||
      btn.getAttribute("aria-label") ||
      "").
      toLowerCase().trim()
    );

    if (!text) continue;


    for (const pat of LOGIN_BUTTON_PATTERNS) {
      if (pat.test(text)) {
        signals.push({ type: "button", intent: "login", weight: 5, detail: `Submit button matches login: "${text}"` });
        return signals;
      }
    }
    for (const pat of SIGNUP_BUTTON_PATTERNS) {
      if (pat.test(text)) {
        signals.push({ type: "button", intent: "signup", weight: 5, detail: `Submit button matches signup: "${text}"` });
        return signals;
      }
    }
    for (const pat of CHECKOUT_BUTTON_PATTERNS) {
      if (pat.test(text)) {
        signals.push({ type: "button", intent: "checkout", weight: 4, detail: `Submit button matches checkout: "${text}"` });
        return signals;
      }
    }
    for (const pat of CHANGE_PASSWORD_BUTTON_PATTERNS) {
      if (pat.test(text)) {
        signals.push({ type: "button", intent: "changePassword", weight: 4, detail: `Submit button matches changePassword: "${text}"` });
        return signals;
      }
    }
  }

  return signals;
}

// Adjacent explanatory text is useful; code, templates and another form's
// contents are not context for this form, even when textContent is nonempty.
function surroundingContextText(el: Element): string {
  if (el.matches("form, script, style, template, noscript")) return "";
  if (!checkElementPresentation(el).visible || isFieldOptedOut(el)) return "";
  return Array.from(el.childNodes).map((node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
    if (node.nodeType === Node.ELEMENT_NODE) return surroundingContextText(node as Element);
    return "";
  }).join(" ");
}

function analyzeSurroundingText(form: HTMLFormElement | null): FormSignal[] {
  const signals: FormSignal[] = [];
  if (!form) return signals;


  const container = form.parentElement || form;
  let surroundingText = "";


  let prev = form.previousElementSibling;
  let count = 0;
  while (prev && count < 5) {
    surroundingText += " " + stripDiacritics(surroundingContextText(prev).toLowerCase());
    prev = prev.previousElementSibling;
    count++;
  }


  let next = form.nextElementSibling;
  count = 0;
  while (next && count < 5) {
    surroundingText += " " + stripDiacritics(surroundingContextText(next).toLowerCase());
    next = next.nextElementSibling;
    count++;
  }


  const parentPrev = container.previousElementSibling;
  if (parentPrev) {
    surroundingText += " " + stripDiacritics(surroundingContextText(parentPrev).toLowerCase());
  }

  if (!surroundingText) return signals;

  addKeywordSignals(signals, surroundingText, "surrounding");

  return signals;
}

function analyzeOAuthButtons(form: HTMLFormElement | null): FormSignal[] {
  const signals: FormSignal[] = [];
  if (!form) return signals;

  const container = closestDeep(form, "form") || form.parentElement || form;
  const buttons = querySelectorAllDeep<HTMLButtonElement | HTMLAnchorElement>(
    'button, a, [role="button"]', container
  );

  let hasOAuth = false;
  for (const btn of Array.from(buttons)) {
    if (!checkElementPresentation(btn).visible || isFieldOptedOut(btn)) continue;
    const text = stripDiacritics((btn.textContent || "").toLowerCase());
    for (const pat of OAUTH_PROVIDER_PATTERNS) {
      if (pat.test(text)) {
        hasOAuth = true;
        break;
      }
    }
    if (hasOAuth) break;
  }

  if (hasOAuth) {
    signals.push({ type: "oauth", intent: "login", weight: 6, detail: "OAuth/SSO provider buttons found near form" });
  }

  return signals;
}

function analyzeFormStructure(form: HTMLFormElement | null): FormSignal[] {
  const signals: FormSignal[] = [];
  if (!form) return signals;


  const checkboxes = querySelectorAllDeep<HTMLInputElement>(
    'input[type="checkbox"]', form
  );
  for (const cb of Array.from(checkboxes)) {
    const label = stripDiacritics((cb.closest("label")?.textContent || "").toLowerCase());
    const name = stripDiacritics((cb.name || "").toLowerCase());
    const id = stripDiacritics((cb.id || "").toLowerCase());
    const combined = `${label} ${name} ${id}`;

    for (const pat of REMEMBER_ME_PATTERNS) {
      if (pat.test(combined)) {
        signals.push({ type: "structure", intent: "login", weight: 6, detail: "'Remember me' checkbox found — strong login signal" });
        break;
      }
    }

  }


  const pwFields = querySelectorAllDeep<HTMLInputElement>("input", form).filter(
    (field) => isAutofillEligible(field) && isPasswordLikeField(field)
  );
  if (pwFields.length === 1) {

    signals.push({ type: "structure", intent: "login", weight: 2, detail: "Single password field in form" });
  } else if (pwFields.length === 2) {


    const hasNew = Array.from(pwFields).some(
      (p) => getAutocompleteTokens(p).includes("new-password")
    );
    const hasCurrent = Array.from(pwFields).some(
      (p) => getAutocompleteTokens(p).includes("current-password")
    );
    if (hasNew && hasCurrent) {
      signals.push({ type: "structure", intent: "changePassword", weight: 4, detail: "Current + new password fields — changePassword signal" });
    } else {
      signals.push({ type: "structure", intent: "signup", weight: 3, detail: "Two password fields — signup signal" });
    }
  }


  const textFields = querySelectorAllDeep<HTMLInputElement>("input", form)
    .filter((field) => isAutofillEligible(field) && ["text", "email", "tel"].includes(field.type));
  if (textFields.length >= 4) {



    signals.push({ type: "structure", intent: "identity", weight: 2, detail: "Many text fields — likely identity/checkout form" });
  }

  return signals;
}












function matchKeywordIntent(text: string): SignalIntent | null {
  for (const kw of LOGIN_KEYWORDS) {
    if (text.includes(kw)) return "login";
  }
  for (const kw of SIGNUP_KEYWORDS) {
    if (text.includes(kw)) return "signup";
  }
  for (const kw of CHECKOUT_KEYWORDS) {
    if (text.includes(kw)) return "checkout";
  }
  for (const kw of CHANGE_PASSWORD_KEYWORDS) {
    if (text.includes(kw)) return "changePassword";
  }
  return null;
}

function addKeywordSignals(signals: FormSignal[], text: string, source: FormSignal["type"]): void {



  const intent = matchKeywordIntent(text);
  if (!intent) return;
  const weight = intent === "checkout" || intent === "changePassword" ? 3 : 4;
  signals.push({
    type: source,
    intent,
    weight,
    detail: `${source} contains ${intent} keyword`
  });
}















export function classifyFormSignals(signals: FormSignal[]): {intent: FormContextResult["intent"];confidence: number;} {
  const totals = { login: 0, signup: 0, checkout: 0, changePassword: 0 };

  for (const s of signals) {
    if (s.intent === "login") totals.login += s.weight;else
    if (s.intent === "signup") totals.signup += s.weight;else
    if (s.intent === "checkout") totals.checkout += s.weight;else
    if (s.intent === "changePassword") totals.changePassword += s.weight;


  }

  let bestIntent: FormContextResult["intent"] = "unknown";
  let bestScore = 0;
  const total = totals.login + totals.signup + totals.checkout + totals.changePassword;

  if (totals.login > bestScore) {bestScore = totals.login;bestIntent = "login";}
  if (totals.signup > bestScore) {bestScore = totals.signup;bestIntent = "signup";}
  if (totals.checkout > bestScore) {bestScore = totals.checkout;bestIntent = "checkout";}
  if (totals.changePassword > bestScore) {bestScore = totals.changePassword;bestIntent = "changePassword";}

  if (bestScore === 0 || total === 0) return { intent: "unknown", confidence: 0 };

  const confidence = Math.min(100, Math.round(bestScore / total * 100));

  return { intent: bestIntent, confidence };
}







export function analyzeFormContext(form: HTMLFormElement | null): FormContextResult {
  if (!form || isFieldOptedOut(form) || !checkElementPresentation(form).visible) return { intent: "unknown", confidence: 0, signals: [] };
  const declaredIntent = getWebsiteFormIntent(form);
  if (declaredIntent && declaredIntent !== "unknown" && querySelectorAllDeep<HTMLInputElement>("input", form).some(isAutofillEligible)) {
    return { intent: declaredIntent, confidence: 100, signals: [{ type: "structure", intent: declaredIntent, weight: 8, detail: "Website rule declares local form intent" }] };
  }
  const signals: FormSignal[] = [
  ...analyzeFormHeading(form),
  ...analyzeSubmitButton(form),
  ...analyzeSurroundingText(form),
  ...analyzeOAuthButtons(form),
  ...analyzeFormStructure(form)];


  const { intent, confidence } = classifyFormSignals(signals);

  return { intent, confidence, signals };
}