













import { getTextFromNode, stripDiacritics } from "./utils";
import { querySelectorAllDeep } from "./dom-query";
import { checkElementPresentation } from "./v3/detection/visibility";
import { isFieldOptedOut } from "./v3/detection/honeypot";



export interface PageSignal {
  type: "title" | "url" | "meta" | "heading" | "schema";
  intent: PageContextResult["intent"];
  weight: number;
  detail: string;
}

export interface PageContextResult {

  intent: "login" | "signup" | "checkout" | "changePassword" | "unknown";

  confidence: number;

  signals: PageSignal[];
}



const LOGIN_KEYWORDS = [

"sign in", "signin", "sign-in", "log in", "login", "log-in",
"log on", "logon", "log-on", "authenticate", "authentication",
"welcome back", "enter your password", "enter your credentials",
"enter your email", "continue to", "access your account",
"unlock your account", "welcome back",




"se connecter", "connexion", "connectez-vous", "connecter",
"s'identifier", "identification", "identifiez-vous", "authentification",
"bon retour", "saisissez votre mot de passe", "saisissez vos identifiants",
"entrez votre email", "accedez a votre compte",

"iniciar sesion", "iniciar sesion",

"anmelden", "einloggen"];


const SIGNUP_KEYWORDS = [

"sign up", "signup", "sign-up", "create account", "create an account",
"register", "registration", "join", "get started",
"create your account", "new account", "create your profile",
"let's get started", "start your free trial",

"creer un compte", "inscription", "s'inscrire", "creer votre compte",
"nouveau compte", "commencer", "demarrer",
"rejoindre", "debuter",

"crear cuenta", "registrarse",

"registrieren", "konto erstellen", "konto anlegen"];


const CHECKOUT_KEYWORDS = [

"checkout", "check out", "payment", "billing", "order summary",
"place order", "complete your order", "shipping address",
"billing address", "payment method", "credit card",
"add your payment", "enter payment",

"paiement", "payer", "commande", "adresse de facturation",
"adresse de livraison", "moyen de paiement", "carte bancaire",
"finaliser la commande", "valider la commande",

"pago", "facturacion", "direccion de envio",

"zahlung", "rechnungsadresse", "lieferadresse", "bestellung"];


const CHANGE_PASSWORD_KEYWORDS = [

"change password", "reset password", "forgot password",
"update password", "new password", "current password",
"set password", "choose a password", "create a password",
"confirm your password", "re-enter your password",

"changer le mot de passe", "reinitialiser le mot de passe",
"mot de passe oublie", "nouveau mot de passe",
"mot de passe actuel", "definir un mot de passe"];




function analyzeTitle(): PageSignal[] {
  const signals: PageSignal[] = [];
  const title = stripDiacritics((document.title || "").toLowerCase().trim());
  if (!title) return signals;

  for (const kw of LOGIN_KEYWORDS) {
    if (title.includes(kw)) {
      signals.push({ type: "title", intent: "login", weight: 6, detail: `Title contains login keyword: "${kw}"` });
      break;
    }
  }
  for (const kw of SIGNUP_KEYWORDS) {
    if (title.includes(kw)) {
      signals.push({ type: "title", intent: "signup", weight: 6, detail: `Title contains signup keyword: "${kw}"` });
      break;
    }
  }
  for (const kw of CHECKOUT_KEYWORDS) {
    if (title.includes(kw)) {
      signals.push({ type: "title", intent: "checkout", weight: 5, detail: `Title contains checkout keyword: "${kw}"` });
      break;
    }
  }
  for (const kw of CHANGE_PASSWORD_KEYWORDS) {
    if (title.includes(kw)) {
      signals.push({ type: "title", intent: "changePassword", weight: 5, detail: `Title contains change-password keyword: "${kw}"` });
      break;
    }
  }

  return signals;
}

function analyzeURL(): PageSignal[] {
  const signals: PageSignal[] = [];
  const path = stripDiacritics(window.location.pathname.toLowerCase());
  const fullUrl = stripDiacritics(window.location.href.toLowerCase());

  // Recovery/reset URLs win over a login match: a path like /login/forgot-password
  // is a reset flow hosted under a login prefix, not a login page.
  const urlPatterns: Array<{pattern: RegExp;intent: PageContextResult["intent"];weight: number;}> = [
  { pattern: /(?:^|\/|-)(forgot-password|reset-password|change-password|mot-de-passe-oublie|mot-de-passe|neues-passwort)/, intent: "changePassword", weight: 6 },
  { pattern: /\/(login|signin|sign-in|log-in|logon|auth|authenticate|connexion|se-connecter|anmelden|einloggen)/, intent: "login", weight: 7 },
  { pattern: /\/(register|signup|sign-up|create-account|inscription|creer-compte|creer-un-compte|registrieren|konto-erstellen)/, intent: "signup", weight: 7 },
  { pattern: /\/(checkout|check-out|payment|paiement|pay|bestellung|zahlung)/, intent: "checkout", weight: 7 },
  { pattern: /\/(profile|settings|account|compte|parametres|profil)/, intent: "unknown", weight: 1 }];


  for (const { pattern, intent, weight } of urlPatterns) {
    if (pattern.test(path) || pattern.test(fullUrl)) {
      signals.push({ type: "url", intent, weight, detail: `URL path matches ${intent} pattern` });
      break;
    }
  }


  const params = stripDiacritics(window.location.search.toLowerCase());
  if (/[?&](action|mode)=(login|signin|auth)/.test(params)) {
    signals.push({ type: "url", intent: "login", weight: 5, detail: "URL query param indicates login" });
  }
  if (/[?&](action|mode)=(register|signup|create)/.test(params)) {
    signals.push({ type: "url", intent: "signup", weight: 5, detail: "URL query param indicates signup" });
  }

  return signals;
}

function analyzeMetaTags(): PageSignal[] {
  const signals: PageSignal[] = [];

  const metaSelectors = [
  'meta[name="description"]',
  'meta[property="og:title"]',
  'meta[property="og:description"]',
  'meta[name="twitter:title"]',
  'meta[name="twitter:description"]'];


  let combinedMetaText = "";
  for (const sel of metaSelectors) {
    const meta = document.querySelector(sel) as HTMLMetaElement | null;
    const content = stripDiacritics((meta?.content || "").toLowerCase());
    if (content) combinedMetaText += " " + content;
  }

  if (!combinedMetaText) return signals;

  for (const kw of LOGIN_KEYWORDS) {
    if (combinedMetaText.includes(kw)) {
      signals.push({ type: "meta", intent: "login", weight: 4, detail: `Meta tags contain login keyword: "${kw}"` });
      break;
    }
  }
  for (const kw of SIGNUP_KEYWORDS) {
    if (combinedMetaText.includes(kw)) {
      signals.push({ type: "meta", intent: "signup", weight: 4, detail: `Meta tags contain signup keyword: "${kw}"` });
      break;
    }
  }
  for (const kw of CHECKOUT_KEYWORDS) {
    if (combinedMetaText.includes(kw)) {
      signals.push({ type: "meta", intent: "checkout", weight: 3, detail: `Meta tags contain checkout keyword: "${kw}"` });
      break;
    }
  }

  return signals;
}

function analyzeHeadings(): PageSignal[] {
  const signals: PageSignal[] = [];

  const headings = querySelectorAllDeep<HTMLElement>("h1, h2");
  let combinedHeadingText = "";
  for (const h of headings.filter((heading) => checkElementPresentation(heading).visible && !isFieldOptedOut(heading)).slice(0, 5)) {
    combinedHeadingText += " " + stripDiacritics(getTextFromNode(h).toLowerCase());
  }

  if (!combinedHeadingText) return signals;

  for (const kw of LOGIN_KEYWORDS) {
    if (combinedHeadingText.includes(kw)) {
      signals.push({ type: "heading", intent: "login", weight: 5, detail: `Heading text contains login keyword: "${kw}"` });
      break;
    }
  }
  for (const kw of SIGNUP_KEYWORDS) {
    if (combinedHeadingText.includes(kw)) {
      signals.push({ type: "heading", intent: "signup", weight: 5, detail: `Heading text contains signup keyword: "${kw}"` });
      break;
    }
  }
  for (const kw of CHECKOUT_KEYWORDS) {
    if (combinedHeadingText.includes(kw)) {
      signals.push({ type: "heading", intent: "checkout", weight: 4, detail: `Heading text contains checkout keyword: "${kw}"` });
      break;
    }
  }
  for (const kw of CHANGE_PASSWORD_KEYWORDS) {
    if (combinedHeadingText.includes(kw)) {
      signals.push({ type: "heading", intent: "changePassword", weight: 4, detail: `Heading text contains change-password keyword: "${kw}"` });
      break;
    }
  }

  return signals;
}

function analyzeSchema(): PageSignal[] {
  const signals: PageSignal[] = [];

  const scripts = querySelectorAllDeep<HTMLScriptElement>('script[type="application/ld+json"]');
  for (const script of scripts.slice(0, 3)) {
    try {
      const data = JSON.parse(script.textContent || "");
      const type = (data?.["@type"] || "").toLowerCase();
      if (type === "loginpage" || type === "signinpage") {
        signals.push({ type: "schema", intent: "login", weight: 8, detail: "Schema.org: LoginPage detected" });
      } else if (type === "registrationpage" || type === "signuppage") {
        signals.push({ type: "schema", intent: "signup", weight: 8, detail: "Schema.org: RegistrationPage detected" });
      } else if (type === "checkoutpage" || type === "paymentpage") {
        signals.push({ type: "schema", intent: "checkout", weight: 7, detail: "Schema.org: CheckoutPage detected" });
      }
    } catch {

    }
  }

  return signals;
}



function classifySignals(signals: PageSignal[]): {intent: PageContextResult["intent"];confidence: number;} {
  const totals: Record<string, number> = { login: 0, signup: 0, checkout: 0, changePassword: 0 };

  for (const s of signals) {
    if (s.intent !== "unknown") totals[s.intent] += s.weight;
  }


  let bestIntent: PageContextResult["intent"] = "unknown";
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







export function analyzePageContext(): PageContextResult {
  const signals: PageSignal[] = [
  ...analyzeTitle(),
  ...analyzeURL(),
  ...analyzeMetaTags(),
  ...analyzeHeadings(),
  ...analyzeSchema()];


  const { intent, confidence } = classifySignals(signals);

  return { intent, confidence, signals };
}