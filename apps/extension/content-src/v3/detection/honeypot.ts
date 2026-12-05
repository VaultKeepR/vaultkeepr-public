





















import { checkElementVisibility, parentElementAcrossShadow } from "./visibility";
import { VK_SKIP_ATTR, VK_TYPE_ATTR, getWebsiteFieldType } from "./website-rules";
import { getAutocompleteTokens, lookupWhatwgToken } from "../../autofill/field-qualifiers";

const HONEYPOT_RE = /s(?:creenreade)?r-?only|(?:move)?-?offscreen|honeypot|spam|bot.?trap/i;
const HONEYPOT_VALUES = ["0", "1", "true", "false"];







export function isHoneypot(field: HTMLInputElement | null | undefined): boolean {
  if (!field) return false;

  const ctx = `${field.name || ""} ${field.id || ""} ${field.className || ""}`;
  if (HONEYPOT_RE.test(ctx)) return true;

  if (isOffscreenStyle(field)) {

    if (HONEYPOT_VALUES.includes(field.value)) return true;
  }

  if (field.tabIndex === -1 && field.getAttribute("aria-hidden") === "true") {
    return true;
  }




  if (typeof getComputedStyle === "function") {
    let style: CSSStyleDeclaration;
    try {
      style = getComputedStyle(field);
    } catch {
      return false;
    }
    if (style.display === "none") return true;
    if (style.visibility === "hidden" || style.visibility === "collapse") return true;
    if (parseFloat(style.opacity) === 0) return true;
  }
  return false;
}


function isOffscreenStyle(field: HTMLElement): boolean {
  const style = (field as HTMLElement & {style: CSSStyleDeclaration;}).style;
  if (!style) return false;
  if (style.position !== "absolute") return false;


  const left = parseFloat(style.left);
  const top = parseFloat(style.top);
  if (Number.isFinite(left) && left < 0) return true;
  if (Number.isFinite(top) && top < 0) return true;
  return false;
}





export function filterHoneypots<T extends HTMLInputElement>(fields: T[]): T[] {
  return fields.filter((f) => !isHoneypot(f));
}

const OPT_OUT_ATTRIBUTES = [
  "data-lpignore", "data-1p-ignore", "data-bwignore",
  "data-protonpass-ignore", "data-vaultkeepr-ignore",
];

export function isFieldOptedOut(el: Element): boolean {
  let current: Element | null = el;
  while (current) {
    if (current.hasAttribute(VK_SKIP_ATTR) || current.getAttribute(VK_TYPE_ATTR) === "NOOP") return true;
    if (OPT_OUT_ATTRIBUTES.some((attribute) => current!.hasAttribute(attribute))) return true;
    current = parentElementAcrossShadow(current);
  }
  return false;
}

// Shared target eligibility: every detector and fallback must preserve this
// exclusion, not reintroduce a field rejected at an earlier seam.
export function isAutofillEligible(el: Element): boolean {
  if (isFieldOptedOut(el) || !checkElementVisibility(el as HTMLElement).visible) return false;
  const siteType = getWebsiteFieldType(el);
  if (siteType === "UNKNOWN" || siteType === "USERNAME_HIDDEN") return false;
  if ((!siteType || siteType === "IDENTITY") && getAutocompleteTokens(el).some((token) => {
    const qualifier = lookupWhatwgToken(token);
    return qualifier !== null && qualifier.type === null;
  })) return false;
  const field = el as HTMLInputElement | HTMLSelectElement;
  if (field.disabled || el.matches(":disabled")) return false;
  if (el.tagName === "INPUT") {
    const input = el as HTMLInputElement;
    if (input.type === "hidden" || input.readOnly || isHoneypot(input)) return false;
  }
  return true;
}