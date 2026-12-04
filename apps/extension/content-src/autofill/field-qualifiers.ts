










import type { FieldType } from "./field-model";
import { getWebsiteFieldType } from "../v3/detection/website-rules";




export interface FieldQualifier {

  token: string;

  type: FieldType | null;

  category: "identity" | "card" | "login" | "other";
}








export const WHATWG_QUALIFIERS: FieldQualifier[] = [

{ token: "name", type: "identity-fullName", category: "identity" },
{ token: "honorific-prefix", type: "identity-title", category: "identity" },
{ token: "given-name", type: "identity-firstName", category: "identity" },
{ token: "additional-name", type: "identity-middleName", category: "identity" },
{ token: "family-name", type: "identity-lastName", category: "identity" },
{ token: "honorific-suffix", type: "identity-civility", category: "identity" },
{ token: "nickname", type: "username", category: "login" },
{ token: "organization-title", type: "identity-jobTitle", category: "identity" },
{ token: "organization", type: "identity-company", category: "identity" },


{ token: "email", type: "email", category: "login" },
{ token: "tel", type: "identity-phone", category: "identity" },
{ token: "tel-national", type: "identity-phone", category: "identity" },
{ token: "tel-country-code", type: "identity-phone", category: "identity" },
{ token: "tel-area-code", type: "identity-phone", category: "identity" },
{ token: "tel-local", type: "identity-phone", category: "identity" },
{ token: "tel-local-prefix", type: "identity-phone", category: "identity" },
{ token: "tel-local-suffix", type: "identity-phone", category: "identity" },
{ token: "tel-extension", type: "identity-phone", category: "identity" },
{ token: "impp", type: "identity-email", category: "identity" },


{ token: "street-address", type: "identity-address", category: "identity" },
{ token: "address-line1", type: "identity-address", category: "identity" },
{ token: "address-line2", type: "identity-address2", category: "identity" },
{ token: "address-line3", type: "identity-address3", category: "identity" },
{ token: "address-level1", type: "identity-state", category: "identity" },
{ token: "address-level2", type: "identity-city", category: "identity" },
{ token: "address-level3", type: "identity-city", category: "identity" },
{ token: "address-level4", type: "identity-city", category: "identity" },
{ token: "country-name", type: "identity-country", category: "identity" },
{ token: "country", type: "identity-country", category: "identity" },
{ token: "postal-code", type: "identity-zip", category: "identity" },


{ token: "bday", type: "identity-birthDate", category: "identity" },
{ token: "bday-day", type: "identity-birthDate", category: "identity" },
{ token: "bday-month", type: "identity-birthDate", category: "identity" },
{ token: "bday-year", type: "identity-birthDate", category: "identity" },
{ token: "sex", type: "identity-gender", category: "identity" },
{ token: "gender", type: "identity-gender", category: "identity" },




{ token: "username", type: "username", category: "login" },
{ token: "current-password", type: "password-current", category: "login" },
{ token: "new-password", type: "password-new", category: "login" },
{ token: "one-time-code", type: "totp", category: "login" },


{ token: "cc-name", type: "card-holder", category: "card" },
{ token: "cc-given-name", type: "card-holder", category: "card" },
{ token: "cc-additional-name", type: "card-holder", category: "card" },
{ token: "cc-family-name", type: "card-holder", category: "card" },
{ token: "cc-number", type: "card-number", category: "card" },
{ token: "cc-exp", type: "card-expiry", category: "card" },
{ token: "cc-exp-month", type: "card-expiry-month", category: "card" },
{ token: "cc-exp-year", type: "card-expiry-year", category: "card" },
{ token: "cc-csc", type: "card-cvv", category: "card" },
{ token: "cc-type", type: "card-type", category: "card" },


{ token: "transaction-amount", type: null, category: "other" },
{ token: "transaction-currency", type: null, category: "other" }];









export const X_AUTOCOMPLETETYPE_ALIASES: Record<string, FieldType> = {

  "first-name": "identity-firstName",
  "last-name": "identity-lastName",
  "full-name": "identity-fullName",
  "email": "email",
  "phone": "identity-phone",
  "address": "identity-address",
  "address2": "identity-address2",
  "address3": "identity-address3",
  "city": "identity-city",
  "state": "identity-state",
  "zip": "identity-zip",
  "country": "identity-country",
  "company": "identity-company",
  "middle-name": "identity-middleName",
  "birth-date": "identity-birthDate",
  "birthdate": "identity-birthDate",
  "iban": "identity-iban",
  "bic": "identity-bic",
  "swift": "identity-bic",
  "bank-account": "identity-bankAccount",
  "routing-number": "identity-routingNumber",

  "cc-number": "card-number",
  "cc-exp": "card-expiry",
  "cc-exp-month": "card-expiry-month",
  "cc-exp-year": "card-expiry-year",
  "cc-csc": "card-cvv",
  "cc-name": "card-holder",

  "username": "username",
  "password": "password-current",
  "new-password": "password-new"
};




const _whatwgIndex = new Map<string, FieldQualifier>();
for (const q of WHATWG_QUALIFIERS) {
  _whatwgIndex.set(q.token, q);
}





export function lookupWhatwgToken(token: string): FieldQualifier | null {
  return _whatwgIndex.get(token.toLowerCase()) || null;
}




export function lookupXAutocompletetype(token: string): FieldType | null {
  return X_AUTOCOMPLETETYPE_ALIASES[token.toLowerCase()] || null;
}





export function lookupAutocompleteToken(token: string): FieldType | null {
  const q = lookupWhatwgToken(token);
  if (q) return q.type;
  return lookupXAutocompletetype(token);
}






const AUTOCOMPLETE_MODIFIERS = new Set([
"shipping", "billing", "home", "work", "mobile", "fax", "pager"]
);






export function parseAutocompleteTokens(ac: string): string[] {
  return ac.
  toLowerCase().
  split(/\s+/).
  filter((t) => t && !AUTOCOMPLETE_MODIFIERS.has(t) && !t.startsWith("section-"));
}

// Firefox may return an empty native .autocomplete for intact credential
// attributes. All detection seams read the DOM attribute, then exact tokens.
export function getAutocompleteTokens(el: Element): string[] {
  return parseAutocompleteTokens(el.getAttribute("autocomplete") || "");
}

export function isPasswordLikeField(el: HTMLInputElement): boolean {
  const siteType = getWebsiteFieldType(el);
  if (siteType) return ["PASSWORD_CURRENT", "PASSWORD_NEW", "PASSWORD_CONFIRM"].includes(siteType);
  const tokens = getAutocompleteTokens(el);
  // A masked OTP remains an OTP, not a reusable password or confirmation.
  if (tokens.includes("one-time-code")) return false;
  return el.type === "password" || tokens.some((token) => token === "current-password" || token === "new-password");
}