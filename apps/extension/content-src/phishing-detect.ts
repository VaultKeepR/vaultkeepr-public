






import { getTextFromNode } from "./utils";
import { querySelectorAllDeep } from "./dom-query";



const URGENCY_KEYWORDS = [

"your account will be suspended",
"account has been compromised",
"verify your identity immediately",
"unauthorized access",
"act now",
"your account will be closed",
"confirm your password",
"unusual sign-in activity",
"verify your account",
"click here immediately",
"limited time",
"expires today",
"within 24 hours",
"within 48 hours",
"failure to verify",
"will result in suspension",
"permanently disabled",
"security alert",
"we detected unusual activity",
"update your payment",
"re-enter your credentials",
"confirm your identity",

"votre compte sera suspendu",
"votre compte a été compromis",
"vérifiez votre identité immédiatement",
"accès non autorisé",
"agissez maintenant",
"votre compte sera fermé",
"confirmez votre mot de passe",
"activité de connexion inhabituelle",
"vérifiez votre compte",
"cliquez ici immédiatement",
"temps limité",
"expire aujourd'hui",
"dans les 24 heures",
"dans les 48 heures",
"sera définitivement désactivé",
"alerte de sécurité",
"activité inhabituelle détectée",
"mettez à jour votre paiement",
"re-saisissez vos identifiants",
"confirmer votre identité",
"action requise immédiatement",
"votre session a expiré",
"connexion suspecte détectée"];


const REWARD_KEYWORDS = [
"congratulations you've won",
"you are the lucky winner",
"claim your prize",
"free gift",
"you have been selected",
"félicitations vous avez gagné",
"réclamez votre prix",
"cadeau gratuit",
"vous avez été sélectionné"];


const THREAT_KEYWORDS = [
"your data will be deleted",
"legal action will be taken",
"we will report to authorities",
"your ip has been logged",
"vos données seront supprimées",
"des poursuites judiciaires",
"nous signalerons aux autorités",
"votre ip a été enregistrée"];





const SUSPICIOUS_TLDS = [
".tk",
".ml",
".ga",
".cf",
".gq",
".buzz",
".top",
".icu",
".club",
".work",
".loan",
".click",
".link",
".surf"];




const PAYMENT_PROCESSORS = [
"stripe.com",
"paypal.com",
"braintreegateway.com",
"checkout.com",
"adyen.com",
"square.com",
"worldpay.com",
"authorize.net",
"mollie.com",
"checkout.stripe.com"];




const KNOWN_BRANDS: Record<string, string[]> = {
  google: ["google.com", "google.fr", "accounts.google.com"],
  facebook: ["facebook.com", "fb.com"],
  apple: ["apple.com", "icloud.com", "appleid.apple.com"],
  amazon: ["amazon.com", "amazon.fr", "amazon.co.uk"],
  microsoft: ["microsoft.com", "live.com", "outlook.com", "office.com"],
  paypal: ["paypal.com"],
  netflix: ["netflix.com"],
  instagram: ["instagram.com"],
  twitter: ["twitter.com", "x.com"],
  linkedin: ["linkedin.com"],
  binance: ["binance.com"],
  coinbase: ["coinbase.com"],
  metamask: ["metamask.io"],
  banque: [
  "bnpparibas.com",
  "credit-agricole.fr",
  "societegenerale.fr",
  "lcl.fr",
  "caisse-epargne.fr",
  "labanquepostale.fr"]

};



const BRAND_SAFE_DOMAINS = new Set([
"google-analytics.com",
"googletagmanager.com",
"googleapis.com",
"googleusercontent.com",
"googlesyndication.com",
"googleadservices.com",
"google.co.uk",
"google.de",
"google.es",
"google.it",
"google.ca",
"google.com.au",
"facebook.github.io",
"facebookcorewwwi.onion",
"amazon-adsystem.com",
"amazonws.com",
"amazonaws.com",
"apple.stackexchange.com",
"apple.news",
"microsoft.github.io",
"microsoftonline.com",
"microsoftedge.com",
"linkedin.github.io",
"paypal.me"]
);



interface PhishingSignal {
  type: "url" | "content" | "technical";
  weight: number;
  detail: string;
}

export interface PhishingResult {
  isPhishing: boolean;
  score: number;
  reason: string;
  signals: PhishingSignal[];
  durationMs: number;
}



function analyzeURL(url: string, lang: string): PhishingSignal[] {
  const signals: PhishingSignal[] = [];

  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();

    if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) {

      const isPrivate =
      /^127\./.test(hostname) ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
      hostname === "0.0.0.0";
      if (!isPrivate) {

        signals.push({
          type: "url",
          weight: 4,
          detail:
          lang === "fr" ?
          "URL basée sur une adresse IP publique au lieu d'un nom de domaine." :
          "Public IP-based URL detected instead of a domain name."
        });
      }
    }

    if (
    parsed.protocol === "http:" &&
    hostname !== "localhost" &&
    !hostname.endsWith(".local"))
    {
      signals.push({
        type: "url",
        weight: 5,
        detail:
        lang === "fr" ?
        "Page de connexion non sécurisée (HTTP)." :
        "Insecure login page (HTTP)."
      });
    }

    const tld = "." + hostname.split(".").slice(-1)[0];
    const fullTld = "." + hostname.split(".").slice(-2).join(".");
    if (SUSPICIOUS_TLDS.includes(tld) || SUSPICIOUS_TLDS.includes(fullTld)) {
      signals.push({
        type: "url",
        weight: 4,
        detail:
        lang === "fr" ?
        `Extension de domaine suspecte détectée : ${tld}` :
        `Suspicious domain extension detected: ${tld}`
      });
    }

    const parts = hostname.split(".");
    if (parts.length > 4) {
      signals.push({
        type: "url",
        weight: 3,
        detail:
        lang === "fr" ?
        `Nombre excessif de sous-domaines (${parts.length} niveaux).` :
        `Excessive number of subdomains (${parts.length} levels).`
      });
    }

    for (const [brand, legitimateDomains] of Object.entries(KNOWN_BRANDS)) {


      const parts = hostname.split(".");
      const sld = parts.length >= 2 ? parts[parts.length - 2] : hostname;
      const firstPart = parts[0];

      if (sld === brand || firstPart === brand) {

        if (BRAND_SAFE_DOMAINS.has(hostname)) continue;
        const isLegitimate = legitimateDomains.some(
          (d) => hostname === d || hostname.endsWith("." + d)
        );
        if (!isLegitimate) {
          signals.push({
            type: "url",
            weight: 8,
            detail:
            lang === "fr" ?
            `Domaine trompeur imitant la marque "${brand}".` :
            `Deceptive domain imitating "${brand}".`
          });
        }
      }
    }

    if (
    /[0оО]/.test(hostname.replace(/\.com|\.fr|\.org|\.net/g, "")) &&
    /[lI1]/.test(hostname))
    {
      signals.push({
        type: "url",
        weight: 5,
        detail:
        lang === "fr" ?
        "Caractères visuellement trompeurs détectés (homoglyphes)." :
        "Visually deceptive characters detected (homoglyphs)."
      });
    }

    if (url.length > 300) {
      signals.push({
        type: "url",
        weight: 2,
        detail:
        lang === "fr" ? "URL anormalement longue." : "Abnormally long URL."
      });
    }
  } catch {

  }

  return signals;
}



function analyzeContent(pageText: string, lang: string): PhishingSignal[] {
  const signals: PhishingSignal[] = [];
  const lower = pageText.toLowerCase();

  let urgencyCount = 0;
  const matchedUrgency: string[] = [];
  for (const kw of URGENCY_KEYWORDS) {
    if (lower.includes(kw)) {
      urgencyCount++;
      if (matchedUrgency.length < 3) matchedUrgency.push(kw);
    }
  }
  if (urgencyCount >= 3) {
    signals.push({
      type: "content",
      weight: 8,
      detail:
      lang === "fr" ?
      "Plusieurs signaux d'urgence artificielle détectés dans le texte." :
      "Multiple artificial urgency signals detected in text."
    });
  } else if (urgencyCount >= 1) {
    signals.push({
      type: "content",
      weight: 4,
      detail:
      lang === "fr" ?
      "Création d'un faux sentiment d'urgence détectée." :
      "Creation of a false sense of urgency detected."
    });
  }

  let rewardCount = 0;
  for (const kw of REWARD_KEYWORDS) {
    if (lower.includes(kw)) rewardCount++;
  }
  if (rewardCount >= 1) {
    signals.push({
      type: "content",
      weight: 6,
      detail:
      lang === "fr" ?
      "Promesse de gain ou de récompense irréaliste." :
      "Unrealistic reward or prize promise detected."
    });
  }

  let threatCount = 0;
  for (const kw of THREAT_KEYWORDS) {
    if (lower.includes(kw)) threatCount++;
  }
  if (threatCount >= 1) {
    signals.push({
      type: "content",
      weight: 7,
      detail:
      lang === "fr" ?
      "Menace ou tentative d'intimidation détectée." :
      "Threat or intimidation attempt detected."
    });
  }

  return signals;
}



function analyzeTechnical(lang: string): PhishingSignal[] {
  const signals: PhishingSignal[] = [];

  const forms = querySelectorAllDeep<HTMLFormElement>("form");
  const currentHost = window.location.hostname;

  forms.forEach((form) => {
    const action = form.getAttribute("action");
    if (action) {
      try {
        const actionUrl = new URL(action, window.location.href);
        if (
        actionUrl.hostname !== currentHost &&
        actionUrl.hostname !== "localhost")
        {

          const targetHost = actionUrl.hostname.toLowerCase();
          const isPaymentProcessor = PAYMENT_PROCESSORS.some((p) =>
          targetHost.includes(p)
          );

          if (isPaymentProcessor) {

            signals.push({
              type: "technical",
              weight: 2,
              detail:
              lang === "fr" ?
              `Formulaire envoyé vers le processeur de paiement (${actionUrl.hostname}).` :
              `Form sent to payment processor (${actionUrl.hostname}).`
            });
          } else {

            signals.push({
              type: "technical",
              weight: 7,
              detail:
              lang === "fr" ?
              `Le formulaire envoie secrètement vos données vers un autre site (${actionUrl.hostname}).` :
              `Form secretly sends your data to another site (${actionUrl.hostname}).`
            });
          }
        }
      } catch {

      }
    }
  });

  const pwFields = querySelectorAllDeep<HTMLInputElement>(
    'input[type="password"]'
  );
  if (pwFields.length > 2) {
    signals.push({
      type: "technical",
      weight: 4,
      detail:
      lang === "fr" ?
      `Nombre suspect de champs de mot de passe (${pwFields.length}).` :
      `Suspicious number of password fields (${pwFields.length}).`
    });
  }

  const hiddenInputs = querySelectorAllDeep<HTMLInputElement>(
    'input[type="hidden"]'
  );
  if (hiddenInputs.length > 15) {
    signals.push({
      type: "technical",
      weight: 3,
      detail:
      lang === "fr" ?
      `Trop de champs cachés collectant des données à votre insu (${hiddenInputs.length}).` :
      `Too many hidden fields collecting data without your knowledge (${hiddenInputs.length}).`
    });
  }

  if (
  window.location.protocol === "data:" ||
  window.location.protocol === "blob:")
  {
    signals.push({
      type: "technical",
      weight: 9,
      detail:
      lang === "fr" ?
      "Page chargée frauduleusement depuis une URL masquée." :
      "Page fraudulently loaded from a masked URL."
    });
  }

  return signals;
}



export function detectPhishing(lang: string = "en"): PhishingResult {
  const t0 = performance.now();

  const title = document.title || "";
  const h1s = Array.from(querySelectorAllDeep<HTMLElement>("h1")).
  map((h) => getTextFromNode(h)).
  join(". ");
  const h2s = Array.from(querySelectorAllDeep<HTMLElement>("h2")).
  map((h) => getTextFromNode(h)).
  join(". ");
  const ps = Array.from(querySelectorAllDeep<HTMLElement>("p")).
  map((p) => getTextFromNode(p)).
  join(". ");
  const pageText = `${title} ${h1s} ${h2s} ${ps}`;

  const signals: PhishingSignal[] = [
  ...analyzeURL(window.location.href, lang),
  ...analyzeContent(pageText, lang),
  ...analyzeTechnical(lang)];








  const currentHost = window.location.hostname.toLowerCase();
  const isCheckoutPage = PAYMENT_PROCESSORS.some((p) =>
  currentHost.includes(p)
  );
  const PHISHING_THRESHOLD = isCheckoutPage ? 8 : 6;



  const maxWeight =
  signals.length > 0 ? Math.max(...signals.map((s) => s.weight)) : 0;
  const bonusForMultiple = Math.min(2, Math.floor(signals.length / 2));
  const finalScore =
  signals.length === 0 ? 0 : Math.min(10, maxWeight + bonusForMultiple);







  const distinctTypes = new Set(signals.map((s) => s.type)).size;




  const isPhishing = finalScore >= PHISHING_THRESHOLD && distinctTypes >= 2;
  let reason: string;

  if (signals.length === 0) {
    reason =
    lang === "fr" ?
    "Aucun signal suspect détecté." :
    "No suspicious signals detected.";
  } else {
    const topSignal = signals.sort((a, b) => b.weight - a.weight)[0];
    reason = topSignal.detail;
  }

  const durationMs = Math.round((performance.now() - t0) * 100) / 100;


  const logger = document.getElementById("debug-log");
  if (logger) {
    const logLine = document.createElement("div");
    logLine.textContent = `[detectPhishing] Scan heuristique terminé en ${durationMs}ms. Score: ${finalScore}/10. Signaux: ${signals.length}`;
    logger.appendChild(logLine);
    signals.forEach((s) => {
      const signalLine = document.createElement("div");
      signalLine.textContent = `  → [${s.type}] (poids ${s.weight}) ${s.detail}`;
      logger.appendChild(signalLine);
    });
  }

  return { isPhishing, score: finalScore, reason, signals, durationMs };
}