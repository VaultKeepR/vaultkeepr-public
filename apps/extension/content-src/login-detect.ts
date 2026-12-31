import {
  SECTION_TAGS,
  getTextFromNode,
  VaultEntryLike,
  findMatchingEntries,
  credentialsAlreadyKnown } from
"./utils";
import { querySelectorAllDeep, closestDeep } from "./dom-query";
import { analyzeFormContext } from "./form-context";
import { analyzePageContext } from "./page-context";
import { FathomRuleset, extractContext, withMaxExecutionTime, type FathomContext } from "./v3/detection/fathom";
import { DEFAULT_RULES } from "./v3/detection/rules";
import { isHoneypot, isAutofillEligible, isFieldOptedOut } from "./v3/detection/honeypot";
import { isTotpField } from "./totp-detector";
import { checkElementVisibility, checkElementPresentation } from "./v3/detection/visibility";
import { getAutocompleteTokens, isPasswordLikeField } from "./autofill/field-qualifiers";
import { getWebsiteFieldType, getWebsiteFormScope, getWebsiteFormIntent, VK_TYPE_ATTR } from "./v3/detection/website-rules";

import { logger } from "@vaultkeepr/logger";



export const FormRegexDictionary = {
  username: [
  /user[-_]?name/i,
  /^userid$/i,
  /^login$/i,
  /e[-_]?mail/i,
  /^account$/i,
  /^member$/i,
  /^session$/i,
  /log[-_]?on/i,
  /^id$/i,
  /identifiant/i,
  /utilisateur/i,
  /courriel/i,
  /pseudo/i,
  /adresse/i,
  /connexion/i],

  ignore: [

  /search/i,
  /query/i,
  /find/i,
  /filter/i,
  /recherche/i,
  /sort/i,
  /order[-_]?by/i,

  /newsletter/i,
  /subscribe/i,
  /abonnement/i,
  /opt[-_]?in/i,
  /mailing/i,
  /notification/i,
  /digest/i,
  /waitlist/i,
  /early[-_]?access/i,

  /discount/i,
  /coupon/i,
  /promo/i,
  /gift[-_]?(card|code)/i,
  /voucher/i,
  /redeem/i,

  /contact/i,
  /support/i,
  /reach[-_]?out/i,
  /write[-_]?to/i,
  /nous[-_]?contacter/i,
  /enquiry/i,
  /inquiry/i,
  /ticket/i,
  /help[-_]?desk/i,
  /bug[-_]?report/i,
  /\bchat\b/i,
  /live[-_]?chat/i,
  /intercom/i,
  /crisp/i,
  /zendesk/i,
  /drift/i,

  /\botp\b/i,
  /\b2fa\b/i,
  /\bmfa\b/i,
  /\btotp\b/i,
  /verification[-_]?code/i,
  /security[-_]?(code|answer|question)/i,
  /\bpin\b/i,
  /\btoken\b/i,

  /comment/i,
  /\bmessage\b/i,
  /review/i,
  /feedback/i,
  /\breply\b/i,
  /\bnote\b/i,
  /\bsubject\b/i,
  /\bobjet\b/i,
  /\btopic\b/i,

  /\bcard[-_]?number\b/i,
  /\bcc[-_]/i,
  /\bcvv\b/i,
  /\bcvc\b/i,
  /\bexpir/i,
  /cardholder/i,
  /titulaire/i,

  /first[-_]?name/i,
  /last[-_]?name/i,
  /\bprenom\b/i,
  /\bnom\b/i,

  /quantity/i,
  /\bamount\b/i,
  /\bprice\b/i,
  /\btotal\b/i,

  /captcha/i,
  /recaptcha/i,
  /hcaptcha/i,

  /\bzip\b/i,
  /postal[-_]?code/i,
  /\bcity\b/i,
  /\bstate\b/i,
  /\bcountry\b/i,
  /\baddress\b(?!.*e[-_]?mail)/i,
  /\bstreet\b/i,
  /code[-_]?postal/i,
  /\bville\b/i,
  /\bpays\b/i,
  /\badresse\b(?!.*e[-_]?mail)/i]

};

const EXCLUDED_INPUT_TYPES = new Set([
"hidden",
"submit",
"button",
"reset",
"checkbox",
"radio",
"file",
"image",
"range",
"color",
"date"]
);

export interface LoginPair {
  usernameInput: HTMLInputElement | null;
  passwordInput: HTMLInputElement | null;
  form: HTMLFormElement | null;
  score: number;
}

export type FormIntent =
"login" |
"signup" |
"checkout" |
"changePassword" |
"identity" |
"unknown";




export function isTrulyVisible(el: Element): boolean {
  return checkElementVisibility(el as HTMLElement).visible;
}









function levenshtein(a: string, b: string): number {
  const aLen = a.length;
  const bLen = b.length;
  if (aLen === 0) return bLen;
  if (bLen === 0) return aLen;

  if (Math.abs(aLen - bLen) > 2) return Math.max(aLen, bLen);
  const matrix: number[] = [];
  for (let i = 0; i <= bLen; i++) matrix[i] = i;
  for (let i = 1; i <= aLen; i++) {
    let prev = i;
    for (let j = 1; j <= bLen; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(
        matrix[j] + 1,
        prev + 1,
        matrix[j - 1] + cost
      );
      matrix[j - 1] = prev;
      prev = val;
    }
    matrix[bLen] = prev;
  }
  return matrix[bLen];
}





const LOGIN_LIKE_TOKENS: {token: string;threshold: number;}[] = [
{ token: "user", threshold: 1 },
{ token: "login", threshold: 1 },
{ token: "email", threshold: 1 },
{ token: "account", threshold: 2 },
{ token: "member", threshold: 2 },
{ token: "ident", threshold: 2 },
{ token: "auth", threshold: 1 },
{ token: "signin", threshold: 2 },
{ token: "session", threshold: 2 },
{ token: "credential", threshold: 2 },
{ token: "username", threshold: 1 }];





const IGNORE_LIKE_TOKENS: {token: string;threshold: number;}[] = [
{ token: "search", threshold: 1 },
{ token: "filter", threshold: 1 },
{ token: "query", threshold: 1 },
{ token: "newsletter", threshold: 2 },
{ token: "subscribe", threshold: 2 },
{ token: "coupon", threshold: 1 },
{ token: "promo", threshold: 1 },
{ token: "contact", threshold: 1 },
{ token: "captcha", threshold: 2 },
{ token: "feedback", threshold: 2 },
{ token: "comment", threshold: 2 }];






function tokenizeField(
name: string,
id: string,
placeholder: string)
: string[] {
  const raw = [name, id, placeholder].filter(Boolean).join(" ");

  const tokens = raw.
  replace(/([a-z])([A-Z])/g, "$1 $2").
  replace(/[-_.]/g, " ").
  toLowerCase().
  split(/\s+/).
  filter((t) => t.length >= 3 && t.length <= 30);
  return [...new Set(tokens)];
}





function fuzzyMatchTokens(
tokens: string[],
knownTokens: {token: string;threshold: number;}[])
: boolean {
  for (const t of tokens) {
    for (const kt of knownTokens) {
      if (levenshtein(t, kt.token) <= kt.threshold) {
        return true;
      }
    }
  }
  return false;
}




export function isLikelySearchOrFilterInput(inp: HTMLInputElement): boolean {
  if (EXCLUDED_INPUT_TYPES.has(inp.type.toLowerCase())) return true;
  if (inp.type.toLowerCase() === "search") return true;
  if (isNonCredentialStep(inp)) return true;

  // Repo file pickers / typeahead search boxes (GitHub "Go to file", etc.)
  // are combobox widgets — never credential fields.
  if (inp.getAttribute("role") === "combobox" || inp.getAttribute("aria-expanded") !== null) {
    return true;
  }
  {
    const fileAttrs = `${inp.getAttribute("aria-label") || ""} ${inp.placeholder || ""}`.toLowerCase();
    if (/go[-_ ]?to[-_ ]?file|find[-_ ]?file|choose[-_ ]?file|browse[-_ ]?file/i.test(fileAttrs)) {
      return true;
    }
  }

  if (getAutocompleteTokens(inp).some((token) => token === "username" || token === "email" || token === "webauthn")) {
    return false;
  }

  const attrs = [
  inp.name,
  inp.id,
  inp.placeholder,
  inp.className,
  inp.getAttribute("aria-label")].
  join(" ");


  if (FormRegexDictionary.ignore.some((regex) => regex.test(attrs))) {



    const form = inp.closest("form");
    if (form) {
      const hasPassword = form.querySelector('input[type="password"]');
      if (hasPassword) return false;
      try {
        const action = (form.action || "").toLowerCase();
        if (/(login|signin|auth|connexion|logon|session)\//.test(action)) return false;
      } catch {}
    }
    return true;
  }



  const lower = attrs.toLowerCase();
  if (/\bphone\b|\btel\b/i.test(lower)) {

    if (/e[-_]?mail|email|login|user|identif|compte|mobile/i.test(lower)) {
      return false;
    }
    return true;
  }



  const tokens = tokenizeField(inp.name, inp.id, inp.placeholder);
  return fuzzyMatchTokens(tokens, IGNORE_LIKE_TOKENS);
}






function isLikelySearchOrFilterInputWithContext(
input: HTMLInputElement)
: boolean {

  if (!isLikelySearchOrFilterInput(input)) return false;



  const form = input.closest("form");
  if (!form) return true;


  const hasPassword = form.querySelector('input[type="password"]');
  if (hasPassword) return false;


  try {
    const action = (form.action || "").toLowerCase();
    if (/(login|signin|auth|connexion|logon|session)\//.test(action)) return false;
  } catch {}


  const submitBtn = form.querySelector(
    'button[type="submit"], input[type="submit"]'
  );
  if (submitBtn) {
    const btnText = (submitBtn.textContent || submitBtn.getAttribute("value") || "").toLowerCase();
    if (/sign\s*in|log\s*in|connexion|anmelden|submit/i.test(btnText)) return false;
  }


  const headings = form.querySelectorAll("h1, h2, h3, h4, legend");
  for (const h of headings) {
    if (/(sign\s*in|log\s*in|login|connexion|anmelden|welcome\s*back)/i.test(h.textContent || "")) return false;
  }

  return true;
}

export function isLoginField(input: HTMLInputElement): boolean {
  if (!isAutofillEligible(input)) return false;
  if (isPasswordInput(input)) return true;
  const siteType = getWebsiteFieldType(input);
  if (siteType) return siteType === "USERNAME" || siteType === "EMAIL";
  if (isLikelySearchOrFilterInput(input)) return false;
  if (getAutocompleteTokens(input).some((token) => token === "username" || token === "email" || token === "webauthn")) return true;

  const attrs = [
  input.name,
  input.id,
  input.placeholder].
  join(" ");


  if (FormRegexDictionary.username.some((regex) => regex.test(attrs)))
  return true;



  const tokens = tokenizeField(input.name, input.id, input.placeholder);
  return fuzzyMatchTokens(tokens, LOGIN_LIKE_TOKENS);
}











function getLabelsForInput(inp: HTMLInputElement): string[] {
  const labels: string[] = [];

  if (inp.id) {
    const forLabels = document.querySelectorAll(
      `label[for="${CSS.escape(inp.id)}"]`
    );
    for (const lbl of forLabels) labels.push(lbl.textContent || "");
  }

  const labelledBy = inp.getAttribute("aria-labelledby");
  if (labelledBy) {
    for (const id of labelledBy.split(/\s+/)) {
      const ref = document.getElementById(id);
      if (ref) labels.push(ref.textContent || "");
    }
  }

  const parentLabel = inp.closest("label");
  if (parentLabel) labels.push(parentLabel.textContent || "");

  const ariaLabel = inp.getAttribute("aria-label");
  if (ariaLabel) labels.push(ariaLabel);

  if (inp.placeholder) labels.push(inp.placeholder);
  return labels.map((l) => l.trim()).filter(Boolean);
}




function labelHasLoginContext(labels: string[]): boolean {
  const ctx = labels.join(" ").toLowerCase();
  return /(identifiant|e[\-]?mail|utilisateur|courriel|pseudo|user.?name|login|account|member|sign.?in|log.?in|connexion|connectez|connecter|authentif|s'authentif|adresse)/i.test(
    ctx
  );
}




function labelHasFilterContext(labels: string[]): boolean {
  const ctx = labels.join(" ").toLowerCase();
  return /(search|recherche|find|filter|query)/i.test(ctx);
}




function findUsernameForPassword(pw: HTMLInputElement): {
  usernameField: HTMLInputElement | null;
  fallbackField: HTMLInputElement | null;
  score: number;
} {
  const form = closestDeep(pw, "form") as HTMLFormElement | null;
  const container = form || document.body;




  const autoCompleteFields = Array.from(
    querySelectorAllDeep<HTMLInputElement>("input", container)
  ).filter((f) => {
    if (!isAutofillEligible(f) || f === pw || f.type === "password" || isTotpField(f)) return false;
    // A declared website role outranks autocomplete tokens: a card number
    // annotated autocomplete="username" is never a credential username.
    const siteType = getWebsiteFieldType(f);
    if (siteType) return siteType === "USERNAME" || siteType === "EMAIL";
    return getAutocompleteTokens(f).some((token) => token === "username" || token === "email");
  });
  if (autoCompleteFields.length > 0) {

    const usernameField = autoCompleteFields.find(
      (f) => getWebsiteFieldType(f) === "USERNAME" || getAutocompleteTokens(f).includes("username")
    );
    if (usernameField) {
      return { usernameField, fallbackField: null, score: 100 };
    }

    const allInputs = Array.from(
      querySelectorAllDeep<HTMLInputElement>("input", container)
    );
    const pwIndex = allInputs.indexOf(pw);
    let best: HTMLInputElement | null = null;
    let bestDist = Infinity;
    for (const f of autoCompleteFields) {
      const idx = allInputs.indexOf(f);
      const dist = Math.abs(idx - pwIndex);
      if (idx < pwIndex && dist < bestDist) {
        best = f;
        bestDist = dist;
      }
    }
    if (best) {
      return { usernameField: best, fallbackField: null, score: 100 };
    }
  }



  const formInputs = Array.from(
    querySelectorAllDeep<HTMLInputElement>(
      'input:not([type="password"])', container
    )
  ).filter((f) => isAutofillEligible(f) && !isLikelySearchOrFilterInput(f));

  for (const inp of formInputs) {
    const inpSiteType = getWebsiteFieldType(inp);
    if (inpSiteType && inpSiteType !== "USERNAME" && inpSiteType !== "EMAIL") continue;
    const labels = getLabelsForInput(inp);
    if (labelHasLoginContext(labels)) {
      return { usernameField: inp, fallbackField: null, score: 100 };
    }
  }


  const allInputs = Array.from(
    querySelectorAllDeep<HTMLInputElement>("input", container)
  );
  const pwIndex = allInputs.indexOf(pw);

  let usernameField: HTMLInputElement | null = null;
  let fallbackField: HTMLInputElement | null = null;

  for (let i = pwIndex - 1; i >= 0; i--) {
    const inp = allInputs[i];
    if (
    !isAutofillEligible(inp) ||
    isLikelySearchOrFilterInput(inp) ||
    inp.type === "password")

    continue;

    const walkSiteType = getWebsiteFieldType(inp);
    if (walkSiteType && walkSiteType !== "USERNAME" && walkSiteType !== "EMAIL") continue;

    if (isLoginField(inp)) {
      usernameField = inp;
      break;
    }

    if (!fallbackField) {

      const labels = getLabelsForInput(inp);
      if (!labelHasFilterContext(labels)) {
        fallbackField = inp;
      }
    }
  }

  if (usernameField) {
    return { usernameField, fallbackField: null, score: 100 };
  }
  if (fallbackField) {
    return { usernameField: null, fallbackField, score: 80 };
  }




  const pageWide = querySelectorAllDeep<HTMLInputElement>(
    'input[autocomplete="username"], input[autocomplete="email"], input[type="email"]'
  ).filter((f) => {
    if (!isAutofillEligible(f) || f === pw || f.type === "password") return false;
    // Same role priority as the scoped path above: a declared non-credential
    // website role (card, OTP, identity, …) is never a username candidate.
    const siteType = getWebsiteFieldType(f);
    return !siteType || siteType === "USERNAME" || siteType === "EMAIL";
  });
  for (const f of pageWide) {

    const fForm = closestDeep(f, "form") as HTMLFormElement | null;
    if (form && fForm === form) {
      return { usernameField: f, fallbackField: null, score: 90 };
    }

    if (!form && !fForm) {
      const containerEl = container === document.body ? document.body : container;
      if (containerEl && containerEl.contains(f)) {
        return { usernameField: f, fallbackField: null, score: 85 };
      }
    }
  }

  return { usernameField: null, fallbackField: null, score: 50 };
}





function isPasswordInput(input: HTMLInputElement): boolean {
  return isPasswordLikeField(input);
}

function isNonCredentialStep(field: HTMLInputElement): boolean {
  const form = closestDeep(field, "form") as HTMLFormElement | null;
  if (!form) return false;
  if (querySelectorAllDeep<HTMLInputElement>("input", form).some((input) => isPasswordInput(input) && isAutofillEligible(input))) return false;
  const headings = querySelectorAllDeep<HTMLElement>("h1, h2, h3, h4, legend", form)
    .filter((heading) => checkElementPresentation(heading).visible && !isFieldOptedOut(heading))
    .map((heading) => heading.textContent || "");
  const context = [form.id, form.className, form.action, form.getAttribute("name"), ...headings].join(" ");
  return /contact|newsletter|subscribe|support|feedback|comment|inquiry|enquiry|ticket|chat/i.test(context);
}

function findMultiStepLoginFields(): LoginPair[] {
  const pairs: LoginPair[] = [];
  const candidates = querySelectorAllDeep<HTMLInputElement>(
    "input"
  ).filter((field) => ["text", "email", "tel"].includes(field.type));
  logger.debug(
    "[VK-DEBUG] findMultiStepLoginFields: scanning",
    candidates.length,
    "text/email inputs"
  );
  for (const field of candidates) {
    if (!isAutofillEligible(field)) {
      logger.debug(
        "[VK-DEBUG] Skipping invisible:",
        field.id || field.name || field.placeholder
      );
      continue;
    }
    if (isLikelySearchOrFilterInput(field)) {
      logger.debug(
        "[VK-DEBUG] Skipping search/filter:",
        field.id || field.name || field.placeholder
      );
      continue;
    }

    const form = closestDeep(field, "form") as HTMLFormElement | null;
    const siteType = getWebsiteFieldType(field);
    const declaredUsername = siteType === "USERNAME" || siteType === "EMAIL";
    if (siteType && !declaredUsername) continue;
    // No form at all: only strong autocomplete signals qualify (multi-step
    // logins live inside a form; bare text fields are search boxes, address
    // lookups, etc. — e.g. GitHub's "Go to file" bar).
    if (!form) {
      const ac0 = getAutocompleteTokens(field);
      const strongName =
        /^(login|log[-_]?in|identifier|identifiant|signin|sign[-_]?in|username|user[-_]?login|user[-_]?id|logon|log[-_]?on|email|mail)$/i.test(
          (field.name || "").trim()
        ) ||
        /^(login|log[-_]?in|identifier|identifiant|signin|sign[-_]?in|username|user[-_]?login|user[-_]?id|logon|log[-_]?on|email|mail)/i.test(
          (field.id || "").trim()
        );
      if (!declaredUsername && !ac0.includes("username") && !ac0.includes("webauthn") && !strongName) continue;
    }
    let signals = 0;
    if (declaredUsername) signals += 2;
    const ac = getAutocompleteTokens(field);
    if (ac.includes("username")) signals += 2;

    const fieldName = field.name || "";
    const fieldId = field.id || "";
    if (
    /^(login|log[-_]?in|identifier|identifiant|signin|sign[-_]?in|username|user[-_]?login|user[-_]?id|logon|log[-_]?on|email)$/i.test(
      fieldName
    ))

    signals += 2;
    if (
    /^(login|log[-_]?in|identifier|identifiant|signin|sign[-_]?in|username|user[-_]?login|user[-_]?id|logon|log[-_]?on|email)/i.test(
      fieldId
    ))

    signals += 2;

    const nameId = `${fieldName} ${fieldId}`.toLowerCase();
    if (
    /identifier|identifiant|login[-_]?field|signin[-_]?field|ap[-_]?email|ap[-_]?login/i.test(
      nameId
    ))

    signals += 2;
    if (ac.includes("email")) signals += 1;

    if (field.type === "email") {
      const parent = field.closest(
        'form, section, [role="dialog"]'
      );
      if (parent) {
        const ctx = parent.textContent?.slice(0, 300)?.toLowerCase() || "";
        if (
        /sign.?in|log.?in|connexion|se connecter|identifi|connectez|connecter|authentif/i.test(
          ctx
        ))
        signals += 1;
      }
    }

    if (ac.includes("webauthn") && !ac.includes("username")) signals += 2;

    if (fieldName.toLowerCase() === "email" || field.type === "email") {
      const parent = field.closest(
        'form, section, [role="dialog"]'
      );
      if (parent) {
        const ctx = parent.textContent?.slice(0, 300)?.toLowerCase() || "";
        if (
        /sign.?in|log.?in|connexion|se connecter|identifi|connectez|connecter|authentif|bienvenue|welcome/i.test(
          ctx
        ))

        signals += 1;
      }
    }

    if (/\b(login|signin|sign[-_]?in|log[-_]?on)\b/i.test(nameId)) signals += 1;




    const nearbyContainer =
    form ||
    field.closest('section, [role="dialog"]') ||
    document.body;
    const allButtons = nearbyContainer.querySelectorAll(
      'button, a, [role="button"]'
    );
    let hasOAuthButton = false;
    for (const btn of allButtons) {
      const btnCtx = (btn.textContent || "").toLowerCase();
      if (
      /google|apple|facebook|twitter|github|microsoft|sso|oauth/i.test(btnCtx))
      {
        hasOAuthButton = true;
        break;
      }
    }
    if (hasOAuthButton) signals += 2;

    if (form) {
      const submitBtn = form.querySelector(
        'button[type="submit"], input[type="submit"]'
      );
      const btnText = (
      submitBtn?.textContent ||
      (submitBtn as HTMLInputElement)?.value ||
      "").
      toLowerCase();
      if (
      /subscribe|s'abonner|abonnement|send|envoyer|contact|nous \u00e9crire|message|comment|feedback|join|rejoindre/i.test(
        btnText
      ))

      continue;

      const visibleFields = form.querySelectorAll(
        'input:not([type="hidden"]), select, textarea'
      ).length;
      if (visibleFields > 6 && !form.querySelector('input[type="password"]'))
      continue;
    }


    const labels = getLabelsForInput(field);
    if (labelHasFilterContext(labels)) continue;



    if (signals < 2) continue;

    pairs.push({
      usernameInput: field,
      passwordInput: null,
      form,
      score: 50 + signals * 10
    });
  }

  return pairs;
}




export function enumerateLoginPairs(): LoginPair[] {
  logger.debug(
    "[VaultKeepR] \u26a1 Algorithme Statique / Proximit\u00e9 activ\u00e9 !"
  );
  const pairs: LoginPair[] = [];
  const seenUsernames = new Set<HTMLInputElement>();


  const passwords = querySelectorAllDeep<HTMLInputElement>(
    "input"
  ).filter(isPasswordInput);



  const safePasswords = passwords.filter(isAutofillEligible);
  logger.debug(
    "[VK-DEBUG] enumerateLoginPairs Phase 1: found",
    passwords.length,
    "password fields,",
    safePasswords.length,
    "after honeypot filter"
  );

  for (const pw of safePasswords) {
    if (!isTrulyVisible(pw)) {
      logger.debug(
        "[VK-DEBUG] Skipping hidden password field:",
        pw.id || pw.name || pw.type
      );
      continue;
    }

    const form = closestDeep(pw, "form") as HTMLFormElement | null;
    const { usernameField, fallbackField, score } = findUsernameForPassword(pw);

    const finalUsername = usernameField || fallbackField;
    if (finalUsername) seenUsernames.add(finalUsername);

    pairs.push({
      usernameInput: finalUsername,
      passwordInput: pw,
      form,
      score: usernameField ? 100 : fallbackField ? 80 : 50
    });
  }
  logger.debug("[VK-DEBUG] Phase 1 result:", pairs.length, "pairs found");






  const visiblePasswordCount = pairs.filter((p) => p.passwordInput).length;
  logger.debug(
    "[VK-DEBUG] Phase 2 condition:",
    pairs.length,
    "pairs,",
    visiblePasswordCount,
    "visible passwords"
  );
  // A password in another form must not suppress a username-only step.
  {
    logger.debug("[VK-DEBUG] Running Phase 2: findMultiStepLoginFields");
    const multiStep = findMultiStepLoginFields();
    logger.debug(
      "[VK-DEBUG] Phase 2 found",
      multiStep.length,
      "multi-step fields"
    );
    for (const ms of multiStep) {
      const hasLocalPassword = pairs.some((p) => p.passwordInput && p.form === ms.form);
      if (!hasLocalPassword && !seenUsernames.has(ms.usernameInput!)) {
        seenUsernames.add(ms.usernameInput!);
        pairs.push(ms);
      }
    }
  }
  logger.debug("[VK-DEBUG] Final pairs:", pairs.length);

  return pairs.sort((a, b) => b.score - a.score);
}




export function findLoginForm(): LoginPair | null {
  const pairs = enumerateLoginPairs();
  return pairs.length > 0 ? pairs[0] : null;
}

export function hasLoginForm(): boolean {
  return enumerateLoginPairs().length > 0;
}

export function findLoginPairForAnchor(
anchor: HTMLInputElement)
: LoginPair | null {
  const pairs = enumerateLoginPairs();
  return (
    pairs.find(
      (p) => p.usernameInput === anchor || p.passwordInput === anchor
    ) || null);

}

export function findLoginPairForForm(form: HTMLFormElement): LoginPair | null {
  const pairs = enumerateLoginPairs();
  return pairs.find((p) => p.form === form) || null;
}

export function collectCredentialsForPair(
pair: LoginPair)
: {url: string;username: string;password: string;} | null {
  if (!pair || !pair.passwordInput) return null;


  const usernameInput =
  pair.usernameInput && !isHoneypot(pair.usernameInput) ?
  pair.usernameInput :
  null;
  return {
    url: window.location.href.split("#")[0],
    username: usernameInput ? usernameInput.value : "",
    password: pair.passwordInput.value
  };
}

export function collectCredentials(): {
  url: string;
  username: string;
  password: string;
} | null {
  const found = findLoginForm();
  if (!found) return null;
  return collectCredentialsForPair(found);
}

export function shouldOfferCredentialSave(
entries: VaultEntryLike[],
data: {url?: string;username?: string;password?: string;})
: boolean {
  if (!data || !data.password) return false;
  const list = Array.isArray(entries) ? entries : [];
  const matching = findMatchingEntries(list, data.url || window.location.href);
  if (matching.length === 0) return true;
  return !credentialsAlreadyKnown(list, data);
}






















export function decideSaveKind(
entries: VaultEntryLike[],
data: {url?: string;username?: string;password?: string;})
: "add" | "update" | null {
  if (!data || !data.password) return null;
  const dataUser = (data.username || "").trim();
  if (!dataUser) return null;
  const list = Array.isArray(entries) ? entries : [];
  const matching = findMatchingEntries(list, data.url || window.location.href);
  if (matching.length === 0) return "add";
  const sameUser = matching.find(
    (e) => (e.username || "").trim() === dataUser
  );
  if (sameUser) {
    if (sameUser.password === data.password) return null;
    return "update";
  }



  if (matching.some((e) => e.password === data.password)) return null;
  return "add";
}

/**
 * Mot de passe généré par l'overlay : on propose de l'enregistrer même sans nom d'utilisateur
 * (la proposition permet de le saisir). Rien si ce mot de passe est déjà enregistré pour le site.
 */
export function decideGeneratedSaveKind(
  entries: VaultEntryLike[],
  data: { url?: string; username?: string; password?: string; }
): "add" | null {
  if (!data || !data.password) return null;
  const list = Array.isArray(entries) ? entries : [];
  const matching = findMatchingEntries(list, data.url || window.location.href);
  if (matching.some((e) => e.password === data.password)) return null;
  return "add";
}










let _fathomRuleset: FathomRuleset | null = null;
function getFathomRuleset(): FathomRuleset {
  if (_fathomRuleset) return _fathomRuleset;
  _fathomRuleset = new FathomRuleset().addAll(DEFAULT_RULES.slice());
  return _fathomRuleset;
}

export function detectFormIntent(scope?: HTMLElement): FormIntent {
  const root = scope ? (closestDeep(scope, "form") as HTMLElement | null) || (getWebsiteFormScope(scope) as HTMLElement | null) || scope : document;
  const passwords = Array.from(
    querySelectorAllDeep<HTMLInputElement>("input", root)
  ).filter((field) => isPasswordInput(field) && isAutofillEligible(field));

  // Web-component password fields (Reddit faceplate-text-input, Lit-based
  // design systems): the HOST element carries type/autocomplete semantics
  // while the real <input> lives in its shadow root.
  const customPasswords = Array.from(
    querySelectorAllDeep<HTMLElement>('[type="password"], [autocomplete]', root)
  ).filter((el) => el.tagName !== "INPUT" && el.tagName !== "TEXTAREA" && isAutofillEligible(el) &&
    (el.getAttribute("type") === "password" || getAutocompleteTokens(el).some((token) => token === "current-password" || token === "new-password")) &&
    !querySelectorAllDeep<HTMLInputElement>("input", el).some(isPasswordInput));
  const allPasswords: HTMLElement[] = [...passwords, ...customPasswords];


  // Never infer a workflow from the sum of independent forms. Without an
  // anchor, report only a consensus of the local, non-unknown intentions.
  const groups = new Map<Document | HTMLElement, HTMLElement[]>();
  for (const password of allPasswords) {
    const localRoot = (closestDeep(password, "form") as HTMLFormElement | null) || (getWebsiteFormScope(password) as HTMLElement | null) || root;
    const group = groups.get(localRoot) ?? [];
    group.push(password);
    groups.set(localRoot, group);
  }
  const annotated = querySelectorAllDeep<HTMLElement>(`[${VK_TYPE_ATTR}]`, root);
  if (root instanceof HTMLElement) annotated.push(root);
  for (const element of annotated) {
    const declared = getWebsiteFormScope(element) as HTMLElement | null;
    if (!declared) continue;
    const localRoot = (closestDeep(declared, "form") as HTMLFormElement | null) || declared;
    if (!groups.has(localRoot)) groups.set(localRoot, []);
  }
  const intents = new Set(
    Array.from(groups, ([localRoot, fields]) => detectIntentInScope(localRoot, fields))
      .filter((intent) => intent !== "unknown")
  );
  if (intents.size === 1) return Array.from(intents)[0];
  // Username/email-first steps (signup or login) carry no password field at
  // all. Classify them from the scoped form and page context instead of
  // returning "unknown" forever; recovery/change-password contexts stay out
  // of this branch so the picker keeps abstaining on them.
  const hasAnyPasswordField = querySelectorAllDeep<HTMLElement>('input[type="password"], [type="password"]', root).length > 0;
  const hasEligibleLoginField = querySelectorAllDeep<HTMLInputElement>("input", root).some((field) => isLoginField(field));
  if (allPasswords.length === 0 && !hasAnyPasswordField && hasEligibleLoginField) {
    const scopeEl = root instanceof HTMLElement ? root : null;
    const form = (scopeEl instanceof HTMLFormElement ? scopeEl : scopeEl ? closestDeep(scopeEl, "form") as HTMLFormElement | null : null) ?? null;
    try {
      const pageCtx = analyzePageContext();
      if ((pageCtx.intent === "login" || pageCtx.intent === "signup") && pageCtx.confidence >= 50) return pageCtx.intent;
    } catch {}
    try {
      const formCtx = analyzeFormContext(form);
      if ((formCtx.intent === "login" || formCtx.intent === "signup") && formCtx.confidence >= 50) return formCtx.intent;
    } catch {}
  }
  return "unknown";
}

function detectIntentInScope(root: Document | HTMLElement, allPasswords: HTMLElement[]): FormIntent {
  const scope = root instanceof HTMLElement ? root : undefined;
  const owningForm = root instanceof HTMLFormElement ? root : null;



  const allFields = Array.from(
    querySelectorAllDeep<HTMLInputElement>("input", root)
  ).filter((field) => isAutofillEligible(field) && closestDeep(field, "form") === owningForm);
  const siteIntent = getWebsiteFormIntent(scope || allPasswords[0] || allFields[0]);
  if (siteIntent && allFields.length > 0) return siteIntent;
  if (allPasswords.length === 0) return "unknown";
  const hasCardFields = allFields.some((inp) => {
    const ac = getAutocompleteTokens(inp);
    if (
    ac.includes("cc-number") ||
    ac.includes("cc-csc") ||
    ac.includes("cc-exp") ||
    ac.includes("cc-name"))

    return true;
    const ctx = [inp.name, inp.id, inp.placeholder].join(" ").toLowerCase();
    return (
      /(card|carte)[-_ ]?(number|num\w*)/.test(ctx) ||
      /\bcc[-_]?num/.test(ctx) ||
      /\bcvv\b|\bcvc\b/.test(ctx) ||
      /\bcc[-_]exp/.test(ctx) ||
      /((card|carte)[^a-z0-9]{0,3})?(expir|expires)/.test(ctx) && /(card|carte|cc)/.test(ctx));
  });
  if (hasCardFields) return "checkout";



  if (allPasswords.length >= 2) {



    const hasChangePasswordContext = allPasswords.some((p) => {
      const ac = getAutocompleteTokens(p);

      if (ac.includes("current-password")) return true;

      const ctx = [p.getAttribute("name") || (p as HTMLInputElement).name, p.id, (p as HTMLInputElement).placeholder, p.getAttribute("aria-label")].
      filter(Boolean).
      join(" ").
      toLowerCase();



      return /(current|old|ancien).*pass|change.*pass|changer.*mot.*passe|aktuelles.*passwort/i.test(
        ctx
      );
    });
    if (hasChangePasswordContext) return "changePassword";
  }



  // NOTE: autocomplete="new-password" alone is NOT a signup signal — modern
  // sites set it on login fields to break password managers. The Fathom rules
  // (signup-new-password-ac / signup-single-new-pw) exclude forms whose
  // submit button carries an exact login verb ("Log in" / "Se connecter").








  try {
    // Anchor the context on the PASSWORD field, not the form scope: signup
    // forms often contain a "Log in" link inside their scope, and a
    // form-centered context let that link outvote the signup rules
    // (fathom said signup, final answer said login — user-visible miss).
    const focusEl = (allPasswords[0] as HTMLElement) ?? scope ?? null;
    const ctx = extractContext(focusEl);
    ctx.passwordCount = allPasswords.length;
    ctx.textFieldCount = allFields.filter((field) => ["text", "email", "tel", "number"].includes(field.type)).length;
    const prediction = withMaxExecutionTime(
      () => getFathomRuleset().predict(ctx),
      {
        maxTimeMs: 50,
        fallback: { type: "unknown" as const, confidence: 0, scores: [], rulesHit: [] }
      }
    );
    if (prediction.type !== "unknown" && prediction.confidence >= 50) {
      // Page-level signals (title/URL/headings/meta) also fire on signup
      // pages that HOST a login form (Gandi /signup shows auth.username +
      // current-password). autocomplete=current-password on the form's own
      // password field is form-level and always wins over page-level
      // signup — no signup form ever marks its password current-password.
      if (prediction.type === "signup") {
        const formEl = scope instanceof HTMLFormElement ?
        scope :
        (scope?.closest?.("form") as HTMLFormElement | null) ?? null;
        const pwList = allPasswords;
        const hasCurrentPw = pwList.some(
          (p) => getAutocompleteTokens(p).includes("current-password")
        );
        if (hasCurrentPw) return "login";
        // Page says login (URL/title) and the form carries NO strong signup
        // signal (no identity fields, no signup submit verb): bare
        // autocomplete=new-password is the anti-password-manager trick, not
        // a signup form (Proton /login marks its password new-password).
        const submitBtn = formEl ? querySelectorAllDeep<HTMLElement>(
          'button[type="submit"], input[type="submit"], button:not([type])', formEl
        ).find((button) => checkElementPresentation(button).visible && !isFieldOptedOut(button)) ?? null : null;
        const btnText = (
          submitBtn?.textContent ||
          (submitBtn as HTMLInputElement)?.value ||
          ""
        ).toLowerCase();
        const hasSignupVerb =
          /sign\s?up|s['']inscrire|je m['']inscris|create (an|your|a|un|mon)\s?(account|compte)|cr\u00e9er (un|mon) (compte|identifiant)|\bregister\b/i.test(
            btnText
          );
        const hasIdentityFields = allFields.some((inp) => {
          const a = [inp.name, inp.id, inp.placeholder].join(" ").toLowerCase();
          return (
            /first[-_]?name|last[-_]?name|full[-_]?name|\bprenom\b|nom[-_ ]?(de[-_ ]famille|complet)/.test(a) ||
            getAutocompleteTokens(inp).some((token) => token === "given-name" || token === "family-name")
          );
        });
        const pageUrl = (typeof window !== "undefined" && window.location?.href) || "";
        const pageTitle = (typeof document !== "undefined" && document?.title) || "";
        const pageSaysLogin =
          /\/(login|signin|sign-in|connexion|logon)(\/|[?#]|$)/i.test(pageUrl) ||
          /log\s?in|connexion|se\s?connecter|identifiez/i.test(pageTitle.toLowerCase());
        if (pageSaysLogin && !hasSignupVerb && !hasIdentityFields) return "login";
      }
      // Symmetry with the login-verb exclusion in the fathom signup rules: a
      // STRONG signup submit verb on the PRIMARY submit button outvotes any
      // login call — OAuth context also fires on signup pages (Zoho's
      // "S'inscrire maintenant" with Google/Facebook buttons).
      if (prediction.type === "login") {
        try {
          const formEl = scope instanceof HTMLFormElement ?
          scope :
          (scope?.closest?.("form") as HTMLFormElement | null) ?? null;
          const submitBtn = formEl ? querySelectorAllDeep<HTMLElement>(
            'button[type="submit"], input[type="submit"], button:not([type])', formEl
          ).find((button) => checkElementPresentation(button).visible && !isFieldOptedOut(button)) ?? null : null;
          const btnText = (
            submitBtn?.textContent ||
            (submitBtn as HTMLInputElement)?.value ||
            ""
          ).toLowerCase();
          if (
            /sign\s?up|s['']inscrire|je m['']inscris|create (an|your|a|un|mon)\s?(account|compte)|cr\u00e9er (un|mon) (compte|identifiant)|\bregister\b/i.test(
              btnText
            )
          ) {
            return "signup";
          }
        } catch (_) {}
      }
      return prediction.type;
    }
  } catch (_) {

  }



  try {
    const fc = analyzeFormContext(owningForm);
    // A bare majority is not enough to flip the default login assumption —
    // footer newsletter/search forms on login pages made confidence 1-2 win.
    if (fc?.intent === "signup" && fc.confidence >= 60) return "signup";
    if (fc?.intent === "changePassword" && fc.confidence >= 60) return "changePassword";
  } catch (_) {

  }


  // Structural fallback, after explicit reset/change signals have had a vote.
  if (allPasswords.length >= 2) return "signup";

  // Signup-name fallback: STRONG identity tokens only. Bare "nom" matches
  // "nom d'utilisateur" on every French login page (the fathom training set
  // dropped bare nom for the same reason — see BASELINE.md).
  const hasRegisterFields = allFields.some((inp) => {
    const attrs = [inp.name, inp.id, inp.placeholder].join(" ").toLowerCase();
    return (
      /first[-_]?name/.test(attrs) ||
      /last[-_]?name/.test(attrs) ||
      /full[-_]?name/.test(attrs) ||
      /\bprenom\b/.test(attrs) ||
      /nom[-_ ]?(de[-_ ]famille|complet)/.test(attrs));

  });
  if (hasRegisterFields) return "signup";

  return "login";
}




export function getAssociatedLabelText(input: HTMLInputElement): string {
  const parts: string[] = [];
  if (input.labels && input.labels.length) {
    for (let i = 0; i < input.labels.length; i++)
    parts.push(getTextFromNode(input.labels[i]));
  }
  const id = input.id;
  if (id) {
    const label = querySelectorAllDeep<HTMLLabelElement>("label[for]").find(
      (l) => l.getAttribute("for") === id
    );
    if (label) parts.push(getTextFromNode(label));
  }
  if (input.name) {
    const label = querySelectorAllDeep<HTMLLabelElement>("label[for]").find(
      (l) => l.getAttribute("for") === input.name
    );
    if (label) parts.push(getTextFromNode(label));
  }
  const parent = input.closest("label");
  if (parent) parts.push(getTextFromNode(parent));
  const prev = input.previousElementSibling;
  if (prev && prev.matches("label")) parts.push(getTextFromNode(prev));
  const ariaLabel = input.getAttribute("aria-label");
  if (ariaLabel) parts.push(ariaLabel);
  return parts.join(" ").toLowerCase();
}

export function getLabelLeftText(input: HTMLElement): string {
  const texts: string[] = [];
  let el: ChildNode | null = input.previousSibling;
  while (el) {
    if (
    el.nodeType === Node.ELEMENT_NODE &&
    SECTION_TAGS.has((el as Element).tagName?.toLowerCase()))

    break;
    texts.unshift(getTextFromNode(el));
    el = el.previousSibling;
  }
  return texts.join(" ").toLowerCase();
}

export function getLabelRightText(input: HTMLElement): string {
  const texts: string[] = [];
  let el: ChildNode | null = input.nextSibling;
  while (el) {
    if (
    el.nodeType === Node.ELEMENT_NODE &&
    SECTION_TAGS.has((el as Element).tagName?.toLowerCase()))

    break;
    texts.push(getTextFromNode(el));
    el = el.nextSibling;
  }
  return texts.join(" ").toLowerCase();
}

export function getLabelTopText(input: HTMLElement): string {
  const td = input.closest("td") as HTMLTableCellElement | null;
  if (td) {
    const tr = td.closest("tr");
    const prevRow = tr?.previousElementSibling as HTMLTableRowElement | null;
    if (prevRow?.cells && td.cellIndex >= 0) {
      const cell = prevRow.cells[td.cellIndex];
      if (cell) return getTextFromNode(cell).toLowerCase();
    }
  }
  const fieldset = input.closest("fieldset");
  if (fieldset) {
    const legend = fieldset.querySelector("legend");
    if (legend) return getTextFromNode(legend).toLowerCase();
  }
  let el: HTMLElement | null = input.parentElement;
  while (el) {
    const prev = el.previousElementSibling;
    if (prev && prev.matches?.("label"))
    return getTextFromNode(prev).toLowerCase();
    if (prev) {
      const lab = prev.querySelector?.("label");
      if (lab) return getTextFromNode(lab).toLowerCase();
    }
    el = el.parentElement;
    if (el && el.tagName?.toLowerCase() === "form") break;
  }
  return "";
}

export function findContainerByLabelText(searchText: string): Element | null {
  const lower = searchText.toLowerCase().replace(/\*/g, " ").trim();
  const walk = (node: Element): Element | null => {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return null;
    const text = getTextFromNode(node).toLowerCase();
    if (text.includes(lower)) return node;
    for (const child of Array.from(node.children)) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  };
  const root = document.body;
  for (const child of Array.from(root.children)) {
    const found = walk(child);
    if (found) return found;
  }
  return null;
}