











import { detectCardField, type CardFieldType } from "../card-detect";
import {
  detectIdentityField,
  type IdentityFieldType } from
"../identity-detect";
import {
  isLoginField,
  isTrulyVisible,
  detectFormIntent,
  enumerateLoginPairs } from
"../login-detect";
import type { LoginPair } from "../login-detect";
import { closestDeep, querySelectorAllDeep, getAutofillGroupKey } from "../dom-query";
import { parseAutocompleteTokens, getAutocompleteTokens, lookupWhatwgToken } from "./field-qualifiers";
import { isTotpField } from "../totp-detector";
import { isAutofillEligible, isFieldOptedOut } from "../v3/detection/honeypot";
export { isFieldOptedOut } from "../v3/detection/honeypot";
import { getWebsiteFieldType } from "../v3/detection/website-rules";























export type FieldType =

"username" |
"email" |
"password-current" |
"password-new" |
"password-confirm" |

"card-number" |
"card-expiry" |
"card-expiry-month" |
"card-expiry-year" |
"card-cvv" |
"card-holder" |
"card-type" |

"identity-firstName" |
"identity-lastName" |
"identity-fullName" |
"identity-email" |
"identity-phone" |
"identity-address" |
"identity-address2" |
"identity-address3" |
"identity-city" |
"identity-zip" |
"identity-state" |
"identity-country" |
"identity-company" |
"identity-birthDate" |
"identity-civility" |
"identity-middleName" |
"identity-title" |
"identity-gender" |
"identity-jobTitle" |
"identity-department" |
"identity-bankAccount" |
"identity-routingNumber" |
"identity-iban" |
"identity-bic" |
"identity-vat" |
"identity-occupation" |

"totp";


export type FieldSource =
"website-rule" |
"autocomplete" |
"structural" |
"name-id" |
"label" |
"fuzzy";


export interface AutofillField {

  el: HTMLInputElement | HTMLSelectElement;

  type: FieldType;




  confidence: number;

  source: FieldSource;





  groupKey: string;
}




const SOURCE_PRECEDENCE: Record<FieldSource, number> = {
  "website-rule": 6,
  autocomplete: 5,
  structural: 4,
  "name-id": 3,
  label: 2,
  fuzzy: 1
};






function resolveConflict(
candidates: Array<{type: FieldType;confidence: number;source: FieldSource;}>)
: {type: FieldType;confidence: number;source: FieldSource;} {
  if (candidates.length === 1) return candidates[0];


  candidates.sort((a, b) => {
    if (b.confidence !== a.confidence) return b.confidence - a.confidence;
    return SOURCE_PRECEDENCE[b.source] - SOURCE_PRECEDENCE[a.source];
  });

  const winner = candidates[0];
  const tied = candidates.filter(
    (c) =>
    c.confidence === winner.confidence &&
    SOURCE_PRECEDENCE[c.source] === SOURCE_PRECEDENCE[winner.source] &&
    c.type !== winner.type
  );

  if (tied.length > 0) {

    if (typeof window !== "undefined" && (window as any).__vk_detection_stats) {
      (window as any).__vk_detection_stats.recordFieldConflict?.(
        winner.type,
        tied.map((t) => t.type)
      );
    }
  }

  return winner;
}







function getFieldGroupKey(el: HTMLElement): string {
  return getAutofillGroupKey(el);
}




function websiteFieldToModelType(el: Element): FieldType | null {
  switch (getWebsiteFieldType(el)) {
    case "USERNAME": return "username";
    case "EMAIL": return "email";
    case "PASSWORD_CURRENT": return "password-current";
    case "PASSWORD_NEW": return "password-new";
    case "PASSWORD_CONFIRM": return "password-confirm";
    case "OTP": return "totp";
    case "CREDIT_CARD_NUMBER": return "card-number";
    case "CREDIT_CARD_EXP": return "card-expiry";
    case "CREDIT_CARD_CSC": return "card-cvv";
    // Generic IDENTITY has no address/name subtype; do not invent one.
    default: return null;
  }
}

function cardToFieldType(ct: CardFieldType): FieldType | null {
  switch (ct) {
    case "number":return "card-number";
    case "expiry":return "card-expiry";
    case "expiryMonth":return "card-expiry-month";
    case "expiryYear":return "card-expiry-year";
    case "cvv":return "card-cvv";
    case "holder":return "card-holder";
    case "type":return "card-type";
    default:return null;
  }
}


function identityToFieldType(it: IdentityFieldType): FieldType | null {
  if (!it) return null;
  switch (it) {
    case "firstName":return "identity-firstName";
    case "lastName":return "identity-lastName";
    case "fullName":return "identity-fullName";
    case "email":return "identity-email";
    case "phone":return "identity-phone";
    case "address":return "identity-address";
    case "address2":return "identity-address2";
    case "address3":return "identity-address3";
    case "city":return "identity-city";
    case "zip":return "identity-zip";
    case "state":return "identity-state";
    case "country":return "identity-country";
    case "company":return "identity-company";
    case "birthDate":return "identity-birthDate";
    case "civility":return "identity-civility";
    case "middleName":return "identity-middleName";
    case "title":return "identity-title";
    case "gender":return "identity-gender";
    case "jobTitle":return "identity-jobTitle";
    case "department":return "identity-department";
    case "bankAccount":return "identity-bankAccount";
    case "routingNumber":return "identity-routingNumber";
    case "iban":return "identity-iban";
    case "bic":return "identity-bic";
    case "vat":return "identity-vat";
    case "occupation":return "identity-occupation";
    default:return null;
  }
}





function cardConfidence(
el: HTMLInputElement | HTMLSelectElement,
ct: CardFieldType)
: {confidence: number;source: FieldSource;} {
  if (!ct) return { confidence: 0, source: "fuzzy" };
  const ac = getAutocompleteTokens(el);
  if (
  ct === "number" && ac.includes("cc-number") ||
  ct === "expiry" && ac.includes("cc-exp") ||
  ct === "expiryMonth" && ac.includes("cc-exp-month") ||
  ct === "expiryYear" && ac.includes("cc-exp-year") ||
  ct === "cvv" && ac.includes("cc-csc") ||
  ct === "holder" && (ac.includes("cc-name") || ac.includes("cc-full-name")))
  {
    return { confidence: 100, source: "autocomplete" };
  }

  return { confidence: 70, source: "name-id" };
}




function identityConfidence(
el: HTMLInputElement | HTMLSelectElement,
it: IdentityFieldType)
: {confidence: number;source: FieldSource;} {
  if (!it) return { confidence: 0, source: "fuzzy" };
  const ac = getAutocompleteTokens(el);

  const identityAutocompleteTokens = [
  "given-name", "family-name", "name", "email", "tel",
  "street-address", "address-line1", "address-line2", "address-level1",
  "address-level2", "postal-code", "country-name", "country",
  "organization", "bday", "honorific-prefix"];

  if (identityAutocompleteTokens.some((t) => ac.includes(t))) {
    return { confidence: 100, source: "autocomplete" };
  }
  return { confidence: 60, source: "label" };
}













export function classifyFields(root: Document | HTMLElement = document): AutofillField[] {
  return classifyFieldsInternal(root, false);
}






export function classifyFieldsLite(root: Document | HTMLElement = document): AutofillField[] {
  return classifyFieldsInternal(root, true);
}

function classifyFieldsInternal(root: Document | HTMLElement, lite: boolean): AutofillField[] {
  const fields: AutofillField[] = [];
  const seen = new Set<HTMLInputElement | HTMLSelectElement>();

  const pwCurrent = new Set<HTMLInputElement>();
  const pwNew = new Set<HTMLInputElement>();
  const inputsInRoot = new Set(querySelectorAllDeep<HTMLInputElement>("input", root));

  if (!lite) {

    const loginPairs = enumerateLoginPairs();


    const unmarkedPwFields: Array<{pw: HTMLInputElement;pair: LoginPair;}> = [];
    for (const pair of loginPairs) {
      const pw = pair.passwordInput;
      if (!pw || !inputsInRoot.has(pw) || seen.has(pw)) continue;

      if (!isAutofillEligible(pw)) continue;
      const siteType = websiteFieldToModelType(pw);
      if (siteType) {
        fields.push({ el: pw, type: siteType, confidence: 100, source: "website-rule", groupKey: getFieldGroupKey(pw) });
        if (siteType === "password-new") pwNew.add(pw);
        seen.add(pw);
        continue;
      }
      const ac = getAutocompleteTokens(pw);
      if (ac.includes("current-password")) {
        fields.push({ el: pw, type: "password-current", confidence: 100, source: "autocomplete", groupKey: getFieldGroupKey(pw) });
        seen.add(pw);
        pwCurrent.add(pw);
      } else if (ac.includes("new-password")) {
        fields.push({ el: pw, type: "password-new", confidence: 100, source: "autocomplete", groupKey: getFieldGroupKey(pw) });
        seen.add(pw);
        pwNew.add(pw);
      } else {

        unmarkedPwFields.push({ pw, pair });
      }
    }


    const CONFIRM_RE = /\b(confirm|again|répéter|wiederholen|bestätigen|retype|verify)\b/i;
    for (const { pw } of unmarkedPwFields) {
      const label = [
      pw.placeholder || "",
      pw.getAttribute("aria-label") || ""].
      join(" ");
      const hasLocalNewPassword = Array.from(pwNew).some(
        (other) => getFieldGroupKey(other) === getFieldGroupKey(pw)
      );
      const isConfirm = hasLocalNewPassword && CONFIRM_RE.test(label);
      if (isConfirm) {
        fields.push({ el: pw, type: "password-confirm", confidence: 90, source: "label", groupKey: getFieldGroupKey(pw) });
      } else {
        fields.push({ el: pw, type: "password-current", confidence: 80, source: "structural", groupKey: getFieldGroupKey(pw) });
      }
      seen.add(pw);
    }
  }







  const allPwInputs = querySelectorAllDeep<HTMLInputElement>('input[type="password"]', root);
  for (const pw of allPwInputs) {
    if (seen.has(pw)) continue;
    if (!isAutofillEligible(pw)) continue;
    const siteType = websiteFieldToModelType(pw);
    if (siteType) {
      fields.push({ el: pw, type: siteType, confidence: 100, source: "website-rule", groupKey: getFieldGroupKey(pw) });
      seen.add(pw);
      continue;
    }
    if (isTotpField(pw)) {
      fields.push({ el: pw, type: "totp", confidence: 100, source: "autocomplete", groupKey: getFieldGroupKey(pw) });
      seen.add(pw);
      continue;
    }
    const pwAc = getAutocompleteTokens(pw);
    if (pwAc.includes("new-password")) {
      fields.push({ el: pw, type: "password-new", confidence: 100, source: "autocomplete", groupKey: getFieldGroupKey(pw) });
    } else if (pwAc.includes("current-password")) {
      fields.push({ el: pw, type: "password-current", confidence: 100, source: "autocomplete", groupKey: getFieldGroupKey(pw) });
    } else {
      fields.push({ el: pw, type: "password-current", confidence: 80, source: "structural", groupKey: getFieldGroupKey(pw) });
    }
    seen.add(pw);
  }


  const inputs = querySelectorAllDeep<HTMLInputElement | HTMLSelectElement>(
    "input:not([type='hidden']):not([type='submit']):not([type='button']):not([type='reset']):not([type='image']):not([type='password']), select", root
  );

  for (const el of inputs) {
    if (seen.has(el)) continue;
    if (!isAutofillEligible(el)) continue;

    const candidates: Array<{type: FieldType;confidence: number;source: FieldSource;}> = [];
    const siteType = websiteFieldToModelType(el);
    if (siteType) candidates.push({ type: siteType, confidence: 100, source: "website-rule" });


    const ac = (el.getAttribute("autocomplete") || "").toLowerCase();
    if (ac) {
      const tokens = parseAutocompleteTokens(ac);
      for (const token of tokens) {
        const q = lookupWhatwgToken(token);
        if (q?.type) {
          candidates.push({ type: q.type, confidence: 100, source: "autocomplete" });
          break;
        }
      }
    }





    if (candidates.length === 0 && el instanceof HTMLInputElement) {
      const searchCtx = [el.name, el.id, el.type, el.placeholder, el.getAttribute("aria-label") || ""].join(" ").toLowerCase();
      if (/^(q|query|search|recherche|find|filter|sort)$/.test(el.name?.toLowerCase() || "") ||
      el.type === "search" ||
      /\b(search|recherche|find|filter)\b/i.test(searchCtx)) {
        continue;
      }
    }


    const cardType = detectCardField(el);
    if (cardType) {
      const ft = cardToFieldType(cardType);
      if (ft) {
        const { confidence, source } = cardConfidence(el, cardType);
        candidates.push({ type: ft, confidence, source });
      }
    }


    const identityType = detectIdentityField(el);
    if (identityType) {
      const ft = identityToFieldType(identityType);
      if (ft) {
        const { confidence, source } = identityConfidence(el, identityType);
        candidates.push({ type: ft, confidence, source });
      }
    }


    if (el instanceof HTMLInputElement && isTotpField(el)) {
      candidates.push({ type: "totp", confidence: 100, source: "autocomplete" });
    }


    const inp = el as HTMLInputElement;
    if (el instanceof HTMLInputElement && isLoginField(inp)) {
      const ac2 = getAutocompleteTokens(el);
      if (ac2.includes("email") || (el.type || "").toLowerCase() === "email") {
        candidates.push({ type: "email", confidence: 100, source: "autocomplete" });
      } else if (ac2.includes("username")) {
        candidates.push({ type: "username", confidence: 100, source: "autocomplete" });
      } else {
        candidates.push({ type: "username", confidence: 30, source: "fuzzy" });
      }
    }

    if (candidates.length === 0) continue;

    const resolved = resolveConflict(candidates);
    fields.push({
      el,
      type: resolved.type,
      confidence: resolved.confidence,
      source: resolved.source,
      groupKey: getFieldGroupKey(el)
    });
    seen.add(el);
  }



  // Some login pages deliberately advertise new-password to defeat browser
  // autofill. The local form intent, not that token alone, governs the role.
  for (const field of fields) {
    if (field.type !== "password-new") continue;
    const form = closestDeep(field.el, "form") as HTMLFormElement | null;
    if (detectFormIntent(form ?? undefined) === "login") {
      field.type = "password-current";
      field.source = "structural";
    }
  }

  // `seen` already deduplicates by DOM identity across all passes. Attributes
  // can repeat on distinct fields, including password confirmations.
  return fields;
}