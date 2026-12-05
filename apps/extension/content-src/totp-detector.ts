






import { getAutocompleteTokens, lookupWhatwgToken } from "./autofill/field-qualifiers";
import { isAutofillEligible, isFieldOptedOut } from "./v3/detection/honeypot";
import { getWebsiteFieldType } from "./v3/detection/website-rules";
import { querySelectorAllDeep, closestDeep } from "./dom-query";
import { checkElementPresentation } from "./v3/detection/visibility";

const TOTP_KEYWORDS = /totp|otp|2fa|mfa|verification.?code|auth.?code|security.?code|\btoken\b|authenticator|challenge|sign.?in.?code/i;
const EXCLUDED_KEYWORDS = /coupon|promo|discount|gift.?card|phone|tel|mobile|cell|voucher|loyalty|reward|certificate|serial|reference|tracking|order.?number|invoice|ticket|booking|reservation/i;





const TOTP_CONTEXT_RULES: {hostRegex: RegExp;pathRegex?: RegExp;}[] = [
{ hostRegex: /(^|\.)github\.com$/i, pathRegex: /\/sessions\/two-factor/i },
{ hostRegex: /(^|\.)github\.com$/i, pathRegex: /\/sessions\/verified-device/i }];


function getFieldContext(el: HTMLInputElement): string {
  return `${el.name || ""} ${el.id || ""} ${el.placeholder || ""} ${(el.getAttribute("aria-label") || "").toLowerCase()} ${el.getAttribute("inputmode") || ""} ${el.getAttribute("pattern") || ""}`;
}













function isGeneric2faContext(el: HTMLInputElement): boolean {
  if (
  (el.getAttribute("inputmode") || "").toLowerCase() !== "numeric")
  {
    return false;
  }


  const max = el.maxLength;
  const pattern = (el.getAttribute("pattern") || "").toLowerCase();
  const looksShort =
  max > 0 && max <= 8 ||
  max < 0 && /\d{4,8}/.test(pattern) ||
  max < 0 && !pattern;
  if (!looksShort) return false;




  const vocab =
  /\b(two[- ]?factor|two[- ]?step|2[- ]?step|2fa|mfa|authenticator|verification.?code|enter.{0,8}code|security.?code|sign.?in.?code|auth.?code|one[- ]?time)\b/i;






  const safeId = String(el.id || "").replace(/[^a-zA-Z0-9_-]/g, (c) => "\\" + c);
  try {
    if (vocab.test(document.title || "")) return true;

    if (el.id) {
      const lbl = querySelectorAllDeep<HTMLElement>(`label[for="${safeId}"]`, el.getRootNode() as Document | ShadowRoot)
        .find((label) => checkElementPresentation(label).visible && !isFieldOptedOut(label));
      if (lbl && vocab.test(lbl.textContent || "")) return true;
    }
    const parentLabel = closestDeep(el, "label");
    if (parentLabel && checkElementPresentation(parentLabel).visible && !isFieldOptedOut(parentLabel) && vocab.test(parentLabel.textContent || "")) return true;

    const scope = (closestDeep(el, "form, fieldset, [role='form']") ||
    document.body) as HTMLElement;
    const headings = querySelectorAllDeep<HTMLElement>("h1, h2, h3, legend, [role='heading']", scope)
      .filter((heading) => checkElementPresentation(heading).visible && !isFieldOptedOut(heading));
    let n = 0;
    for (const h of Array.from(headings)) {
      if (++n > 50) break;
      if (vocab.test((h.textContent || "").slice(0, 200))) return true;
    }
  } catch (_) {

  }
  return false;
}

export function isTotpField(el: HTMLInputElement): boolean {
  if (el.tagName !== "INPUT" || !isAutofillEligible(el)) return false;
  const ty = (el.type || "").toLowerCase();
  const siteType = getWebsiteFieldType(el);
  const explicitOtp = siteType === "OTP" || (!siteType && getAutocompleteTokens(el).includes("one-time-code"));
  if (explicitOtp) return ["text", "tel", "number", "password"].includes(ty);
  if (siteType || (ty !== "text" && ty !== "tel" && ty !== "number")) return false;
  if (getAutocompleteTokens(el).some((token) => lookupWhatwgToken(token))) return false;

  const ctx = getFieldContext(el);


  if (EXCLUDED_KEYWORDS.test(ctx)) return false;

  if (TOTP_KEYWORDS.test(ctx)) return true;





  if (isGeneric2faContext(el)) return true;





  if (
  (el.getAttribute("inputmode") || "").toLowerCase() === "numeric" &&
  el.maxLength > 0 && el.maxLength <= 8)
  {
    for (const rule of TOTP_CONTEXT_RULES) {
      if (
      rule.hostRegex.test(location.hostname) && (
      !rule.pathRegex || rule.pathRegex.test(location.pathname)))
      {
        return true;
      }
    }
  }

  return false;
}

export function findTotpInput(root: Document | HTMLElement | ShadowRoot = document): HTMLInputElement | null {
  const inputs = querySelectorAllDeep<HTMLInputElement>("input", root).filter(isAutofillEligible);
  for (const input of inputs) {
    if (isTotpField(input)) return input;
  }


  for (const rule of TOTP_CONTEXT_RULES) {
    if (
    rule.hostRegex.test(location.hostname) && (
    !rule.pathRegex || rule.pathRegex.test(location.pathname)))
    {
      for (const input of inputs) {
        const ty = (input.type || "").toLowerCase();
        if (ty !== "text" && ty !== "tel" && ty !== "number") continue;
        if (!(input instanceof HTMLInputElement)) continue;
        if (!input.offsetParent && !input.offsetWidth) continue;
        if (input.maxLength > 0 && input.maxLength <= 8) return input;
      }
    }
  }
  return null;
}






export function expectedTotpLength(el: HTMLInputElement | null | undefined): 6 | 8 {
  if (!el) return 6;
  const ml = el.maxLength;
  if (ml === 8) return 8;
  if (ml > 0 && ml <= 8) return 6;
  return 6;
}