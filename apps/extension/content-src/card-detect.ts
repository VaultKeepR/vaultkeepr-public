




import { isTrulyVisible, getAssociatedLabelText } from "./login-detect";
import { simulateUserFill } from "./fill-handler";
import { querySelectorAllDeep, closestDeep, getAutofillGroupKey } from "./dom-query";
import { withMaxExecutionTime } from "./v3/detection/fathom";
import { luhnCheck, detectCardBrand, getCardBrandName, type CardBrand } from "./card-utils";
import { getAutocompleteTokens, lookupWhatwgToken } from "./autofill/field-qualifiers";
import { isAutofillEligible } from "./v3/detection/honeypot";
import { getWebsiteFieldType, getWebsiteFormType } from "./v3/detection/website-rules";

export type CardFieldType = "number" | "expiry" | "expiryMonth" | "expiryYear" | "cvv" | "holder" | "type" | null;

export interface CardData {
  fullNumber: string;
  expiry: string;
  cvv: string;
  cardholderName: string;

  brand?: string | null;
}














type Hint = string | RegExp;

const CC_NUMBER_HINTS: Hint[] = [
"cc-number", "cardnumber", "card-number", "card_number", "ccnum", "cardnum",
/num[eé]ro\s*(de\s*)?carte/i,
/n[ou]m[eé]ro\s*carte/i,
/\bpan\b/i,
/n[uú]mero\s*(de\s*)?(ta[rj]jeta|cart[aã]o)/i,
/kart[eo]nnummer|kreditkartennummer|kartennummer/i,
/numero\s*(di\s*)?carta|n[uú]mero\s*(de\s*)?la\s*(tarjeta|carta)/i];


const CC_EXPIRY_HINTS: Hint[] = [
"cc-exp", "exp-date", "exp_date", "expdate",
/\bexpir/i,
/\bvalidit[eé]\b/i,
/\bvencimiento|fecha\s*de\s*vencimiento|v[aá]lido\s*hasta/i,
/g[üu]ltig\s*bis|ablauf/i,
/\bscadenza|validit[aà]\b/i,
/\bvalidade\b/i,
/geldig\s*tot|verval/i];


const CC_MONTH_HINTS: Hint[] = [
"cc-exp-month", "exp-month", "exp_month", "expmonth", "card-month", "cardmonth",
/\bmois\b/i,
/\bmes\b/i,
/\bmonat\b/i,
/\bmese\b/i,
/m[êe]s\b/i,
/\bmaand\b/i];


const CC_YEAR_HINTS: Hint[] = [
"cc-exp-year", "exp-year", "exp_year", "expyear", "card-year", "cardyear",
/\bann[eé]e\b/i,
/\ba[qñ]o\b/i,
/\bjahr\b/i,
/\banno\b/i,
/\bano\b/i,
/\bjaar\b/i];


const CC_CVV_HINTS: Hint[] = [
"cc-csc", "security-code", "security_code", "securitycode", "card-code", "cardcode",
/\bcvv\b/i,
/\bcvc\b/i,
/\bcsc\b/i,
/\bcryptogramme\b/i,
/c[oó]digo\s*de\s*seguridad|n[uú]mero\s*de\s*seguridad/i,
/sicherheitscode|pr[üu]fziffer|kartenpr[üu]fnummer/i,
/codice\s*di\s*sicurezza|cvv2/i,
/c[oó]digo\s*de\s*seguran[çc]a/i,
/beveiligingscode|veiligheidscode|cvc2/i];


const CC_HOLDER_HINTS: Hint[] = [
"cc-name", "cc-full-name", "cardholder", "card-holder", "card_holder", "cardname", "card-name",
/\btitulaire\b/i,
/nom\s*(du\s*)?titulaire/i,
/nom\s*(de\s*)?la\s*carte/i,
/titular\s*(de\s*la\s*tarjeta)?|nombre\s*(del\s*titular)?/i,
/karteninhaber|name\s*(des\s*)?karteninhabers/i,
/intestatario/i,
/titular\s*do\s*cart[aã]o|nome/i,
/kaarthouder|naam/i];


const CC_TYPE_HINTS: Hint[] = [
"cc-type", "card-type", "cardtype", "card_type", "cardbrand", "card-brand", "brand",
/\br[ée]seau\b/i,
/\bmarque\b/i,
/\btipo.*(tarjeta|carta)/i,
/kartentyp|kartenart/i,
/\btipo.*carta\b/i,
/kaarttype/i];





function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchHints(el: HTMLInputElement | HTMLSelectElement, hints: Hint[]): boolean {
  const name = (el.name || "").toLowerCase();
  const id = (el.id || "").toLowerCase();
  const ph = (el instanceof HTMLInputElement ? el.placeholder || "" : "").toLowerCase();
  const label = getAssociatedLabelText(el as HTMLInputElement).toLowerCase();
  const combined = `${name} ${id} ${ph} ${label}`;

  for (const hint of hints) {
    if (hint instanceof RegExp) {
      if (hint.test(combined)) return true;
    } else if (hint.length <= 4) {



      const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(hint)}(?:[^a-z0-9]|$)`, "i");
      if (re.test(combined)) return true;
    } else {
      if (combined.includes(hint)) return true;
    }
  }
  return false;
}




function hasLocalBankingContext(el: HTMLInputElement | HTMLSelectElement): boolean {
  if (getWebsiteFormType(el) === "CREDIT_CARD") return true;
  const explicitHints = [...CC_EXPIRY_HINTS, ...CC_MONTH_HINTS, ...CC_YEAR_HINTS].filter(
    (hint) => typeof hint === "string" && (hint.startsWith("cc-") || hint.startsWith("card"))
  );
  if (matchHints(el, explicitHints)) return true;
  const words = [el.name, el.id, el instanceof HTMLInputElement ? el.placeholder : "", getAssociatedLabelText(el as HTMLInputElement)]
    .join(" ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/);
  if (words.some((word) => word === "card" || word === "carte" || word === "cc")) return true;
  const form = closestDeep(el, "form");
  const scope = form || closestDeep(el, "fieldset, section, [role='group'], [role='region']") || el.parentElement;
  if (!scope) return false;
  return querySelectorAllDeep<HTMLInputElement | HTMLSelectElement>("input, select", scope).some((other) => {
    if (other === el || !isAutofillEligible(other) || closestDeep(other, "form") !== form) return false;
    const rule = getWebsiteFieldType(other);
    if (rule) return rule === "CREDIT_CARD_NUMBER" || rule === "CREDIT_CARD_CSC";
    const tokens = getAutocompleteTokens(other);
    if (tokens.some((token) => lookupWhatwgToken(token)?.category === "card")) return true;
    if (tokens.some((token) => lookupWhatwgToken(token))) return false;
    return matchHints(other, CC_NUMBER_HINTS);
  });
}

export function detectCardField(el: HTMLInputElement | HTMLSelectElement): CardFieldType {
  if (!el || !isAutofillEligible(el)) return null;
  const siteType = getWebsiteFieldType(el);
  if (siteType) {
    if (siteType === "CREDIT_CARD_NUMBER") return "number";
    if (siteType === "CREDIT_CARD_EXP") return "expiry";
    if (siteType === "CREDIT_CARD_CSC") return "cvv";
    return null;
  }

  const tag = el.tagName.toLowerCase();
  const ac = getAutocompleteTokens(el);


  if (ac.includes("cc-number")) return "number";
  if (ac.includes("cc-exp")) return "expiry";
  if (ac.includes("cc-exp-month")) return "expiryMonth";
  if (ac.includes("cc-exp-year")) return "expiryYear";
  if (ac.includes("cc-csc")) return "cvv";
  if (ac.includes("cc-name") || ac.includes("cc-full-name")) return "holder";
  if (ac.includes("cc-type")) return "type";
  // A standard non-card token wins over fuzzy names such as security-code.
  if (ac.some((token) => lookupWhatwgToken(token))) return null;


  if (matchHints(el, CC_TYPE_HINTS)) return "type";
  if (matchHints(el, CC_CVV_HINTS)) return "cvv";
  if (matchHints(el, CC_MONTH_HINTS)) return hasLocalBankingContext(el) ? "expiryMonth" : null;
  if (matchHints(el, CC_YEAR_HINTS)) return hasLocalBankingContext(el) ? "expiryYear" : null;
  if (matchHints(el, CC_EXPIRY_HINTS)) return hasLocalBankingContext(el) ? "expiry" : null;
  if (matchHints(el, CC_HOLDER_HINTS)) return "holder";
  if (matchHints(el, CC_NUMBER_HINTS)) return "number";






  if (tag === "input") {
    const inp = el as HTMLInputElement;
    const type = (inp.type || "").toLowerCase();
    if ((type === "text" || type === "tel" || type === "") && inp.maxLength >= 13 && inp.maxLength <= 19) {
      const inputMode = (inp.inputMode || inp.getAttribute("inputmode") || "").toLowerCase();
      if (inputMode === "numeric") {






        const ctx = [inp.name, inp.id, inp.placeholder, inp.getAttribute("autocomplete") || ""].join(" ").toLowerCase();
        const antiFp = [

        "otp", "2fa", "twofa", "two-factor", "passcode", "pin",

        "coupon", "promo", "promotion", "discount", "gift.?card", "voucher", "loyalty", "reward", "certificate",

        "phone", "tel", "mobile", "cell", "cellular",

        "serial", "reference", "tracking", "tracking.?id", "order.?number", "order.?id",
        "invoice", "ticket", "booking", "reservation", "quote", "sku", "ean", "barcode",
        "po.?number", "purchase.?order", "confirmation",

        "iban", "swift", "bic", "rib", "account", "compte",

        "member", "customer", "policy", "contract", "loan", "citation", "application.?id", "receipt",

        "nss", "nir", "siret", "siren", "nif", "cif", "rne",

        "postal", "zip", "postcode", "post.?code",

        "date", "jour"].
        join("|");
        if (new RegExp(`(?<![a-z])(?:${antiFp})(?![a-z])`, "i").test(ctx)) return null;
        return "number";
      }
    }
  }

  return null;
}




export function isCardField(el: HTMLInputElement | HTMLSelectElement): boolean {
  return detectCardField(el) !== null;
}





export function findCardFormFields(
shouldAbort?: () => boolean)
: Map<string, Map<CardFieldType, HTMLInputElement | HTMLSelectElement>> {
  const groups = new Map<string, Map<CardFieldType, HTMLInputElement | HTMLSelectElement>>();
  const inputs = querySelectorAllDeep<HTMLInputElement | HTMLSelectElement>("input, select");

  for (const el of inputs) {


    if (shouldAbort?.()) break;
    if (!isTrulyVisible(el)) continue;
    const fieldType = detectCardField(el);
    if (!fieldType) continue;
    const key = getCardGroupKey(el);
    let group = groups.get(key);
    if (!group) {
      group = new Map();
      groups.set(key, group);
    }
    if (!group.has(fieldType)) {
      group.set(fieldType, el);
    }
  }

  return groups;
}





function getCardGroupKey(el: HTMLElement): string {
  return getAutofillGroupKey(el);
}






function pickBestCardGroup(
groups: Map<string, Map<CardFieldType, HTMLInputElement | HTMLSelectElement>>,
anchorEl?: HTMLElement | null)
: string | null {
  if (groups.size === 0) return null;
  if (groups.size === 1) return groups.keys().next().value ?? null;


  if (anchorEl) {
    const anchorKey = getCardGroupKey(anchorEl);
    if (groups.has(anchorKey)) return anchorKey;
  }


  let bestKey: string | null = null;
  let bestCount = 0;
  for (const [key, group] of groups) {
    if (group.size > bestCount) {
      bestCount = group.size;
      bestKey = key;
    }
  }
  return bestKey;
}




type PendingFill = { kind: string; result: Promise<{ ok: boolean }> };

export function fillCardForm(card: CardData, anchorEl?: HTMLElement | null): boolean {
  return runCardFill(card, anchorEl).filled;
}

/**
 * Remplit la carte et renvoie ce que la page a réellement confirmé.
 * found : un champ carte existe. failed : les champs que la page a refusés (écriture annulée).
 */
export async function fillCardFormOutcome(
  card: CardData,
  anchorEl?: HTMLElement | null
): Promise<{ found: boolean; failed: string[] }> {
  const { filled, pending } = runCardFill(card, anchorEl);
  if (!filled) return { found: false, failed: [] };
  const results = await Promise.all(pending.map((p) => p.result));
  const failed = pending.filter((_, i) => !results[i].ok).map((p) => p.kind);
  return { found: true, failed: Array.from(new Set(failed)) };
}

function runCardFill(card: CardData, anchorEl?: HTMLElement | null): { filled: boolean; pending: PendingFill[] } {
  const pending: PendingFill[] = [];
  const track = (kind: string, value: boolean | Promise<{ ok: boolean }>) => {
    pending.push({
      kind,
      result: typeof value === "boolean" ? Promise.resolve({ ok: value }) : value.catch(() => ({ ok: false }))
    });
  };
  // Déclenché par un clic de l'utilisateur : la recherche ne doit pas s'arrêter avant les champs carte.
  // (Un budget de 50 ms coupait la recherche sur les pages lourdes : rien, ou seulement le numéro, était rempli.)
  const groups = withMaxExecutionTime(
    (shouldAbort) => findCardFormFields(shouldAbort),
    { maxTimeMs: 1500, fallback: new Map() }
  );
  if (groups.size === 0) return { filled: false, pending };

  const groupKey = pickBestCardGroup(groups, anchorEl);
  if (!groupKey) return { filled: false, pending };

  const fields = groups.get(groupKey)!;
  if (fields.size === 0) return { filled: false, pending };

  let filled = false;


  const numField = fields.get("number");
  if (numField && card.fullNumber) {
    track("number", simulateUserFill(numField as HTMLInputElement, card.fullNumber));
    filled = true;
  }


  const expiryField = fields.get("expiry");
  if (expiryField && card.expiry) {
    if (expiryField.tagName.toLowerCase() === "select") {
      // Combined MM/YYYY select: try the full-year value first, then the vault's
      // raw value, so options like 01/2025 and 01/25 both resolve.
      const sel = expiryField as HTMLSelectElement;
      const parts = card.expiry.split("/");
      const y2 = parts[1] || "";
      const y4 = y2.length === 2 ? "20" + y2 : y2;
      track(
        "expiry",
        setSelectByValue(sel, `${parts[0]}/${y4}`) || setSelectByValue(sel, card.expiry)
      );
    } else {
      track("expiry", simulateUserFill(expiryField as HTMLInputElement, card.expiry));
    }
    filled = true;
  }


  const monthField = fields.get("expiryMonth");
  const yearField = fields.get("expiryYear");
  if ((monthField || yearField) && card.expiry) {
    const parts = card.expiry.split("/").map((s) => s.trim());
    const month = parts[0] || "";
    const year = parts[1] || "";

    if (monthField) {
      if (monthField.tagName.toLowerCase() === "select") {
        track("expiryMonth", setSelectByValue(monthField as HTMLSelectElement, month));
      } else {
        track("expiryMonth", simulateUserFill(monthField as HTMLInputElement, month));
      }
      filled = true;
    }
    if (yearField) {
      if (yearField.tagName.toLowerCase() === "select") {
        const y4 = year.length === 2 ? "20" + year : year;
        const y2 = year.length === 4 ? year.slice(2) : year;
        track("expiryYear", setSelectByValue(yearField as HTMLSelectElement, y4) || setSelectByValue(yearField as HTMLSelectElement, y2));
      } else {
        track("expiryYear", simulateUserFill(yearField as HTMLInputElement, year));
      }
      filled = true;
    }
  }


  const cvvField = fields.get("cvv");
  if (cvvField && card.cvv) {
    track("cvv", simulateUserFill(cvvField as HTMLInputElement, card.cvv));
    filled = true;
  }


  const holderField = fields.get("holder");
  if (holderField && card.cardholderName) {
    track("holder", simulateUserFill(holderField as HTMLInputElement, card.cardholderName));
    filled = true;
  }


  const typeField = fields.get("type");
  if (typeField && card.brand) {
    const brandName = getCardBrandName(card.brand as CardBrand);
    const brandLower = card.brand.toLowerCase();
    if (typeField.tagName.toLowerCase() === "select") {
      const sel = typeField as HTMLSelectElement;
      let matched = false;
      for (const opt of Array.from(sel.options)) {
        const v = opt.value.toLowerCase();
        const t = opt.text.toLowerCase();
        if (v === brandLower || t === brandLower || t.includes(brandLower) || t.includes(brandName.toLowerCase())) {
          sel.value = opt.value;
          sel.dispatchEvent(new Event("change", { bubbles: true }));
          matched = true;
          break;
        }
      }
      if (matched) filled = true;
      track("type", matched);
    } else {
      track("type", simulateUserFill(typeField as HTMLInputElement, brandName));
      filled = true;
    }
  }


  if (filled && card.fullNumber) {
    const valid = luhnCheck(card.fullNumber);
    const brand = detectCardBrand(card.fullNumber);
    if (!valid) {
      try {
        window.dispatchEvent(
          new CustomEvent("vk-card-invalid", {

            detail: { last4: card.fullNumber.slice(-4), brand }
          })
        );
      } catch {}


      try {
        const num = fields.get("number");
        if (num) {
          const el = num as HTMLElement;
          const prev = el.style.border;
          el.style.border = "1px solid #e5484d";
          el.style.boxShadow = "0 0 0 1px #e5484d";
          setTimeout(() => {
            el.style.border = prev;
            el.style.boxShadow = "";
          }, 3000);
        }
      } catch {}
    }
  }

  return { filled, pending };
}












export function reautofillCardOnRefocus(
card: CardData,
anchorEl?: HTMLElement | null)
: () => void {
  // Déclenché par un clic de l'utilisateur : la recherche ne doit pas s'arrêter avant les champs carte.
  // (Un budget de 50 ms coupait la recherche sur les pages lourdes : rien, ou seulement le numéro, était rempli.)
  const groups = withMaxExecutionTime(
    (shouldAbort) => findCardFormFields(shouldAbort),
    { maxTimeMs: 1500, fallback: new Map() }
  );
  if (groups.size === 0) return () => {};
  const groupKey = pickBestCardGroup(groups, anchorEl);
  if (!groupKey) return () => {};
  const fields = groups.get(groupKey)!;

  const targets: Array<{el: HTMLElement;value: string;}> = [];
  const numField = fields.get("number");
  if (numField && card.fullNumber) {
    targets.push({ el: numField as HTMLElement, value: card.fullNumber });
  }
  const cvvField = fields.get("cvv");
  if (cvvField && card.cvv) {
    targets.push({ el: cvvField as HTMLElement, value: card.cvv });
  }
  if (targets.length === 0) return () => {};

  const listeners: Array<() => void> = [];
  for (const { el, value } of targets) {
    const onFocus = () => {
      const input = el as HTMLInputElement;


      if (input.value && input.value.trim().length > 0) return;
      simulateUserFill(input, value);
    };
    el.addEventListener("focus", onFocus, true);
    listeners.push(() => el.removeEventListener("focus", onFocus, true));
  }
  return () => {
    for (const detach of listeners) detach();
  };
}

function setSelectByValue(select: HTMLSelectElement, value: string): boolean {
  const valLower = value.toLowerCase();
  const unpadded = String(parseInt(value, 10));
  const padded = value.padStart(2, "0");

  for (const opt of Array.from(select.options)) {
    const v = opt.value;
    const t = opt.text.toLowerCase();
    if (v === value || v === valLower || v === unpadded || v === padded || t.includes(valLower)) {
      select.value = opt.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
  }
  return false;
}
/**
 * Types de valeurs de carte : une de ces valeurs ne va jamais dans un champ sans rapport.
 */
const CARD_VALUE_TYPES = new Set([
  "cc-number", "cc-exp", "cc-exp-month", "cc-exp-year", "cc-csc", "cc-name", "cc-type"
]);

/**
 * Champ cible d'un message FILL_IFRAME_FIELD (une valeur de carte envoyée à une iframe de paiement).
 */
export function findIframeCardTarget(targetType: string, targetName: string): HTMLInputElement | null {
  let field: HTMLInputElement | null = null;
  if (targetName) {
    const candidates = querySelectorAllDeep<HTMLInputElement>(
      `input[name="${targetName}"], input[id="${targetName}"], input[autocomplete="${targetName}"]`
    );
    field = candidates[0] || null;
  }
  if (!field && targetType !== "text" && targetType !== "email") {
    const allInputs = querySelectorAllDeep<HTMLInputElement>("input:not([type='hidden']), select");
    for (const inp of allInputs) {
      const cardType = detectCardField(inp);
      if (
        targetType === "cc-number" && cardType === "number" ||
        targetType === "cc-exp" && cardType === "expiry" ||
        targetType === "cc-exp-month" && cardType === "expiryMonth" ||
        targetType === "cc-exp-year" && cardType === "expiryYear" ||
        targetType === "cc-csc" && cardType === "cvv" ||
        targetType === "cc-name" && cardType === "holder" ||
        targetType === "cc-type" && cardType === "type")
      {
        field = inp;
        break;
      }
    }
  }
  if (!field && CARD_VALUE_TYPES.has(targetType)) return null;
  if (!field) {
    const inputs = querySelectorAllDeep<HTMLInputElement>(
      'input[type="text"], input[type="tel"], input[type="email"], input[type="number"]'
    );
    for (const inp of inputs) {
      if (inp.offsetWidth > 0 && inp.offsetHeight > 0) {
        field = inp;
        break;
      }
    }
  }
  return field;
}
