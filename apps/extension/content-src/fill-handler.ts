













import {
  findLoginForm,
  hasLoginForm,
  collectCredentials,
  findLoginPairForAnchor,
  isTrulyVisible,
  isLoginField,
  enumerateLoginPairs,
  type LoginPair } from
"./login-detect";
import { fillIdentityForm, type IdentityData } from "./identity-fill";
import { fillCardForm, type CardData } from "./card-detect";
import { matchesCredentialOrigin, parseCredentialUrl } from "../lib/credential-origin";
import { requestClipboardClear } from "./clipboard-clear";
import { closestDeep } from "./dom-query";
import { isTotpField, findTotpInput } from "./totp-detector";
import { parseAutocompleteTokens } from "./autofill/field-qualifiers";
import {
  getActiveLoginAnchor,
  setJustFilledFromOverlay,
  getJustFilledResetTimer,
  setJustFilledResetTimer,
  isVaultKeeperPage } from
"./utils";
import { InteractivityController } from "./v3/form/interactivity";
import { fillMaskedInput } from "./v3/autofill/masked";
import { pasteFill, valuesMatchAfterMask } from "./v3/autofill/paste";
import { setupReAutofill } from "./v3/autofill/re-autofill";
import { classifyFields, type AutofillField, isFieldOptedOut } from "./autofill/field-model";
import { fillContentEditable, isRichEditor, findRichEditorRoot } from "./autofill/rich-editor";
import { fillCustomDropdown, isCustomDropdown, findCustomDropdownRoot } from "./autofill/custom-dropdown";
import { buildFillScript, executeFillScript, type FillScriptOptions } from "./autofill/fill-script";
import { startMultiStepLogin, checkMultiStepPage } from "./multi-step-controller";
import { logger } from "@vaultkeepr/logger";
import {
  recordFillAttempt,
  recordFillSuccess,
  recordFillMismatch } from
"./v3/detection/telemetry";


export type FillStrategy = "setter" | "masked" | "paste" | "execCommand" | "clipboard";


export interface FillOptions {




  prefer?: FillStrategy;

  delayMs?: number;






  hiddenFields?: Array<{selector: string;fieldType: string;}>;




  autoSubmit?: boolean;
}





function hasCaptcha(): boolean {
  const captchaSelectors = [
  'iframe[src*="google.com/recaptcha"]',
  'iframe[src*="recaptcha.net"]',
  'iframe[src*="hcaptcha.com"]',
  'iframe[src*="challenges.cloudflare.com"]',
  ".g-recaptcha",
  ".h-captcha",
  ".cf-turnstile",
  '[data-sitekey]'];

  for (const sel of captchaSelectors) {
    try {
      if (document.querySelector(sel)) return true;
    } catch {}
  }
  return false;
}







export function fillHiddenField(
field: HTMLInputElement,
value: string)
: void {
  if (!field || field.type !== "hidden") return;

  try {

    const isOffscreen =
    field.offsetWidth === 0 &&
    field.offsetHeight === 0 &&
    field.tabIndex === -1;
    if (isOffscreen) return;
  } catch (_) {}

  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  );
  if (descriptor?.set) {
    descriptor.set.call(field, value);
  } else {
    field.value = value;
  }
  try {
    dispatchFillEvent(field, "input");
    dispatchFillEvent(field, "change");
  } catch (_) {}
}


export interface FillResult {

  ok: boolean;

  strategy: FillStrategy;

  attempts: number;
}


import { dispatchFillEvent } from "./fill-events";

const interactivity = new InteractivityController();

// Firefox X-ray: events constructed inside the content-script compartment make
// the page's own delegated listeners crash (React 19 reads fiber expandos off
// the target: "Permission denied to access property"). Build fill events in
// the page world when it is reachable (Firefox wrappedJSObject); Chrome and
// plain jsdom keep the local constructors.
function yieldToMicrotasks(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}


function verifyFill(
field: HTMLInputElement | HTMLTextAreaElement,
target: string)
: boolean {
  if (field.value === target) return true;
  return valuesMatchAfterMask(field.value, target);
}






function nativeSetterFill(
element: HTMLInputElement | HTMLTextAreaElement,
value: string)
: boolean {

  try {element.focus();} catch (_) {}


  try {
    dispatchFillEvent(element, "keydown", { bubbles: true, cancelable: true, key: value.slice(-1) || "a" });
    dispatchFillEvent(element, "keypress", { bubbles: true, cancelable: true, key: value.slice(-1) || "a" });
  } catch (_) {}


  const hadValue = element.value.length > 0;
  const inputType = hadValue ? "insertReplacementText" : "insertText";


  if (!dispatchFillEvent(element, "beforeinput", {
    bubbles: true, cancelable: true, inputType, data: value
  })) return false;




  const isInput = element instanceof HTMLInputElement;
  const descriptor = isInput ?
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") :
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
  if (descriptor && descriptor.set) {
    try {
      descriptor.set.call(element, value);
    } catch (_) {

      element.value = value;
    }
  } else {
    element.value = value;
  }
  try {element.setAttribute("value", value);} catch (_) {}


  try {
    dispatchFillEvent(element, "keyup", { bubbles: true, cancelable: true, key: value.slice(-1) || "a" });
  } catch (_) {}


  dispatchFillEvent(element, "input", { bubbles: true, cancelable: true, inputType, data: value });


  dispatchFillEvent(element, "change");


  Promise.resolve().then(() => {
    try {
      if (element.value !== value) {
        const d =
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") ||
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
        if (d && d.set) d.set.call(element, value);else
        element.value = value;
      }
    } catch (_) {}
  });

  return true;
}


function scheduleOverlayFlagReset(): void {
  if (getJustFilledResetTimer()) clearTimeout(getJustFilledResetTimer()!);
  setJustFilledResetTimer(
    setTimeout(() => {
      setJustFilledFromOverlay(false);
      setJustFilledResetTimer(null);
    }, 1500) as unknown as number
  );
}
















export async function simulateUserFill(
element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLElement,
value: string,
options: FillOptions = {})
: Promise<FillResult> {
  if (!element || value === undefined || value === null) {
    return { ok: false, strategy: "setter", attempts: 0 };
  }


  const editorRoot = findRichEditorRoot(element as HTMLElement);
  if (editorRoot) {
    const result = fillContentEditable(editorRoot, value);
    return { ok: result.ok, strategy: result.strategy === "execCommand" ? "execCommand" : "setter", attempts: 1 };
  }

  const tag = (element.tagName || "").toLowerCase();


  if (tag === "input" && isCustomDropdown(element as HTMLElement)) {
    const result = await fillCustomDropdown(element as HTMLElement, value);
    return {
      ok: result.ok,



      strategy: result.strategy === "click" ? "setter" : "paste",
      attempts: 1
    };
  }

  if (tag !== "input" && tag !== "textarea" && tag !== "select") {
    return { ok: false, strategy: "setter", attempts: 0 };
  }


  setJustFilledFromOverlay(true);


  if (tag === "select") {
    const select = element as HTMLSelectElement;
    const lowerVal = value.toLowerCase();
    const option = Array.from(select.options).find(
      (o) =>
      o.value === value ||
      o.value.toLowerCase() === lowerVal ||
      o.text.toLowerCase() === lowerVal ||
      o.text.toLowerCase().includes(lowerVal)
    );
    if (option) {
      select.value = option.value;
      dispatchFillEvent(select, "change");
      dispatchFillEvent(select, "input");
    }
    scheduleOverlayFlagReset();
    return { ok: !!option, strategy: "setter", attempts: 1 };
  }

  const field = element as HTMLInputElement | HTMLTextAreaElement;


  if (verifyFill(field, value)) {
    scheduleOverlayFlagReset();
    return { ok: true, strategy: "setter", attempts: 1 };
  }


  const result = await interactivity.withLock(field, async (): Promise<FillResult> => {
    let attempts = 0;


    if (!options.prefer || options.prefer === "setter") {
      attempts++;
      nativeSetterFill(field, value);
      await yieldToMicrotasks();
      if (verifyFill(field, value)) {
        return { ok: true, strategy: "setter", attempts };
      }
    }


    if (!options.prefer || options.prefer === "masked") {
      attempts++;
      if (field instanceof HTMLInputElement) {
        const maskedOk = await fillMaskedInput(field, value);
        if (maskedOk && verifyFill(field, value)) {
          return { ok: true, strategy: "masked", attempts };
        }
      }
    }


    if (!options.prefer || options.prefer === "paste") {
      attempts++;
      await pasteFill(field, value, { focus: false, dispatchBeforeInput: true });
      await yieldToMicrotasks();
      if (verifyFill(field, value)) {
        return { ok: true, strategy: "paste", attempts };
      }
    }


    if (!options.prefer || options.prefer === "execCommand") {
      attempts++;
      try {
        field.focus();
        document.execCommand("selectAll", false);
        document.execCommand("insertText", false, value);
      } catch (_) {

      }
      if (verifyFill(field, value)) {
        return { ok: true, strategy: "execCommand", attempts };
      }
    }




    if (!options.prefer || options.prefer === "clipboard") {
      attempts++;
      try {
        field.focus();
        await navigator.clipboard.writeText(value);
        // The secret is now in the real system clipboard; schedule the wipe.
        requestClipboardClear();
        const dt = new DataTransfer();
        dt.setData("text/plain", value);
        field.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: dt,
            bubbles: true,
            cancelable: true
          })
        );
        await yieldToMicrotasks();
        if (verifyFill(field, value)) {
          return { ok: true, strategy: "clipboard", attempts };
        }
      } catch (_) {

      }
    }

    return { ok: false, strategy: "clipboard", attempts };
  });


  recordFillAttempt(result.strategy as "setter" | "masked" | "paste" | "execCommand");
  if (result.ok) {
    recordFillSuccess(result.strategy as "setter" | "masked" | "paste" | "execCommand");
  } else {
    recordFillMismatch(field.type || field.tagName.toLowerCase());
  }


  setTimeout(() => {
    try {dispatchFillEvent(field, "blur");} catch (_) {}
  }, 50);

  scheduleOverlayFlagReset();
  return result;
}


export interface FillFormOptions {
  username: string;
  anchor?: HTMLElement | null;

  password?: string;

  oldPassword?: string;

  newPassword?: string;






  usernameType?: "email" | "handle";





  fields?: AutofillField[];



  fillOptions?: FillOptions;





  entryUrl?: string;




  rememberMe?: boolean;




  sso?: boolean;
}


const CONFIRM_PASSWORD_RE =
/\b(confirm|again|répéter|wiederholen|bestätigen|retype|verify|重复|確認|確認用|повтор|bevestig|potwierdź|confirme|conferma|تأكيد|تأكيد كلمة المرور|확인|teyit|doğrula|bekräfta|bekrefte|bekreft|bekräfta|vahvista|bekräftelse|повторить)\b/i;


function pickBestPair(
pairs: LoginPair[],
anchor: HTMLInputElement | null)
: LoginPair | null {
  if (!anchor) return pairs[0] || null;

  const anchored = pairs.find(
    (p) => p.usernameInput === anchor || p.passwordInput === anchor
  );
  if (anchored) return anchored;

  const anchorForm = anchor.closest("form");
  if (anchorForm) {
    const sameForm = pairs.find(
      (p) => p.form === anchorForm
    );
    if (sameForm) return sameForm;
  }
  return null;
}






function hasAutocompleteToken(el: HTMLInputElement, token: string): boolean {
  return parseAutocompleteTokens(el.getAttribute("autocomplete") || "").includes(token);
}

function findConfirmField(
pairs: LoginPair[],
newPasswordFields: Set<HTMLInputElement>)
: HTMLInputElement | null {


  const candidates = pairs.
  map((p) => p.passwordInput).
  filter(
    (el): el is HTMLInputElement =>
    el != null &&
    !newPasswordFields.has(el) &&
    !hasAutocompleteToken(el, "current-password")
  );
  if (candidates.length === 0) return null;



  for (const newPw of newPasswordFields) {
    const newIdx = candidates.indexOf(newPw);


    const newRect = newPw.getBoundingClientRect();
    for (const cand of candidates) {
      if (cand === newPw) continue;
      const candRect = cand.getBoundingClientRect();

      if (candRect.top < newRect.top - 10) continue;

      const label = getLabelText(cand);
      if (CONFIRM_PASSWORD_RE.test(label)) return cand;

      if (CONFIRM_PASSWORD_RE.test(cand.placeholder || "")) return cand;

      const aria = cand.getAttribute("aria-label");
      if (aria && CONFIRM_PASSWORD_RE.test(aria)) return cand;
    }
  }
  return null;
}





function getLabelText(field: HTMLInputElement): string {
  const parts: string[] = [];

  if (field.id) {
    const label = document.querySelector<HTMLLabelElement>(
      `label[for="${CSS.escape(field.id)}"]`
    );
    if (label) parts.push((label.textContent || "").trim());
  }

  const wrapper = field.closest("label");
  if (wrapper) parts.push((wrapper.textContent || "").trim());

  const labelledBy = field.getAttribute("aria-labelledby");
  if (labelledBy) {
    const ids = labelledBy.split(/\s+/);
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) parts.push((el.textContent || "").trim());
    }
  }

  const ariaLabel = field.getAttribute("aria-label");
  if (ariaLabel) parts.push(ariaLabel.trim());

  if (field.placeholder) parts.push(field.placeholder.trim());
  return parts.join(" ");
}





function checkRememberMeCheckbox(): void {
  try {
    const checkboxes = document.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]'
    );
    const re =
    /remember|stay\s*signed|stay\s*logged|keep\s*me|trust\s*this\s*device|se\s*souvenir|rester\s*connect|mémoriser|angemeldet\s*bleiben|ricordami|recordarme|lembrar|onthoud/i;
    for (const cb of checkboxes) {
      const ctx = [
      cb.name || "",
      cb.id || "",
      cb.getAttribute("aria-label") || "",
      cb.labels?.[0]?.textContent || ""].

      join(" ").
      toLowerCase();
      if (re.test(ctx)) {
        if (!cb.checked) {
          cb.click();
        }
        return;
      }
    }
  } catch {

  }
}





function clickOAuthButton(): void {
  try {
    const buttons = document.querySelectorAll<HTMLElement>(
      'button, a, [role="button"]'
    );
    const re =
    /continue\s+with|sign\s*in\s+with|log\s*in\s+with|connect(er)?\s+avec|continuer\s+avec|anmelden\s+mit|google|apple|microsoft|github|facebook/i;
    for (const btn of buttons) {
      const txt = (btn.textContent || "").toLowerCase();
      if (re.test(txt)) {
        btn.click();
        return;
      }
    }
  } catch {

  }
}

export function fillForm(username: string, password?: string): Promise<boolean>;
export function fillForm(opts: FillFormOptions): Promise<boolean>;
export async function fillForm(
usernameOrOptions: string | FillFormOptions,
password?: string)
: Promise<boolean> {
  const opts: FillFormOptions =
  typeof usernameOrOptions === "string" ?
  { username: usernameOrOptions, password } :
  usernameOrOptions;





  if (opts.entryUrl && (!parseCredentialUrl(opts.entryUrl) ||
      (!isVaultKeeperPage() && !matchesCredentialOrigin(opts.entryUrl, window.location.href)))) {
    logger.warn("[VK] Fill blocked: credential origin mismatch or invalid URL");
    return false;
  }






  if (
  (opts.password || opts.oldPassword) &&
  !opts.entryUrl &&
  !isVaultKeeperPage())
  {
    logger.warn("[VK] Fill blocked: password present but no entryUrl to verify origin");
    return false;
  }

  const anchor = (opts.anchor !== undefined ? opts.anchor : getActiveLoginAnchor()) as HTMLInputElement | null;
  if (anchor && (!anchor.isConnected || isFieldOptedOut(anchor))) return false;
  const allPairs = enumerateLoginPairs();
  const bestPair = pickBestPair(allPairs, anchor);
  // The detected pair owns the scope; fall back to the anchor's own form only
  // when no pair was matched at all. A password associated via the form
  // attribute but living outside the element keeps its detected pair.
  const targetForm = bestPair ?
    bestPair.form ?? null :
    (anchor ? closestDeep(anchor, "form") as HTMLFormElement | null : null);
  // Form-less flows (tracked inputs, change-password) share one nearest
  // container: widen the scope to pairs inside it so old/new/confirm all fill,
  // without merging independent login containers.
  const flowScope = (() => {
    if (targetForm || !bestPair) return null;
    const members = [bestPair.usernameInput, bestPair.passwordInput].filter((el): el is HTMLInputElement => !!el);
    if (members.length === 0 || members.some(el => closestDeep(el, "form"))) return null;
    let root: Node = members[0];
    for (const el of members.slice(1)) {
      const ancestors = new Set<Node>();
      for (let n: Node | null = el; n; n = n.parentNode) ancestors.add(n);
      let common: Node | null = null;
      for (let n: Node | null = root; n; n = n.parentNode) { if (ancestors.has(n)) { common = n; break; } }
      if (!common) return null;
      root = common;
    }
    return root instanceof Element && root !== document.body && root !== document.documentElement ? root : null;
  })();
  const inScope = (el: HTMLElement): boolean => targetForm ?
    closestDeep(el, "form") === targetForm :
    el === anchor || el === bestPair?.usernameInput || el === bestPair?.passwordInput ||
    (flowScope != null && flowScope.contains(el));
  const pairs = bestPair ? allPairs.filter(pair => targetForm ? pair.form === targetForm : pair === bestPair ||
    (flowScope != null && [pair.usernameInput, pair.passwordInput].some(m => !!m && flowScope.contains(m)))) : [];


  const fieldTypes = (opts.fields ?? classifyFields(targetForm ?? document)).filter(f => inScope(f.el));
  const fieldTypeMap = new Map<HTMLInputElement | HTMLSelectElement, AutofillField>();
  for (const f of fieldTypes) fieldTypeMap.set(f.el, f);


  const pwType = (el: HTMLInputElement): string | undefined =>
  fieldTypeMap.get(el)?.type;








  let fillStaggerIndex = 0;
  const expectedValues = new Map<HTMLElement, string>();
  let allSucceeded = true;
  const fillDelayMs = opts.fillOptions?.delayMs ?? 0;




  const fillField = async (
  el: HTMLInputElement | HTMLSelectElement | HTMLElement,
  val: string)
  : Promise<boolean> => {
    expectedValues.set(el, val);
    if (!el.isConnected || isFieldOptedOut(el) || !isTrulyVisible(el) ||
        (opts.fields && !opts.fields.some(field => field.el === el))) {
      allSucceeded = false;
      return false;
    }
    const delay = fillStaggerIndex++ > 0 ? fillDelayMs : 0;
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    if (!el.isConnected || isFieldOptedOut(el) || !isTrulyVisible(el)) {
      allSucceeded = false;
      return false;
    }
    try {
      const result = await simulateUserFill(el as HTMLInputElement, val, opts.fillOptions);
      const ok = result.ok && verifyFill(el as HTMLInputElement, val);
      allSucceeded = allSucceeded && ok;
      return ok;
    } catch {
      allSucceeded = false;
      return false;
    }
  };


  if (pairs.length === 0) {
    if (anchor) {
      const isPw = (anchor.type || "").toLowerCase() === "password";
      if (isPw && opts.password !== undefined) {
        return fillField(anchor, opts.password);
      } else if (!isPw && opts.username) {
        return fillField(anchor, opts.username);
      }
    }
    return false;
  }

  const currentPwPairs = pairs.filter(
    (p) =>
    p.passwordInput && hasAutocompleteToken(p.passwordInput, "current-password")
  );
  const newPwPairs = pairs.filter(
    (p) =>
    p.passwordInput && hasAutocompleteToken(p.passwordInput, "new-password")
  );
  const unmarkedPwPairs = pairs.filter(
    (p) =>
    p.passwordInput &&
    !hasAutocompleteToken(p.passwordInput, "current-password") &&
    !hasAutocompleteToken(p.passwordInput, "new-password")
  );




  const isChangePwExplicit =
  typeof usernameOrOptions === "object" && (
  opts.oldPassword !== undefined || opts.newPassword !== undefined);

  const hasChangePwAutocomplete =
  isChangePwExplicit && (
  currentPwPairs.length > 0 || newPwPairs.length > 0);

  let filled = false;
  const filledUsernameFields = new Set<HTMLInputElement>();



  for (const pair of bestPair ? [bestPair] : []) {
    if (pair.usernameInput && opts.username && !filledUsernameFields.has(pair.usernameInput)) {
      const userField = pair.usernameInput;
      const fieldType = (userField.type || "").toLowerCase();
      if (
      opts.usernameType === "handle" &&
      fieldType === "email")
      {



        try {
          window.dispatchEvent(
            new CustomEvent("vk-fill-warning", {
              detail: { reason: "handle-on-email-field", message: "Filling handle into email field (degraded)" }
            })
          );
        } catch (_) {}
        filled = (await fillField(userField, opts.username)) || filled;
        filledUsernameFields.add(userField);
      } else {
        filled = (await fillField(userField, opts.username)) || filled;
        filledUsernameFields.add(userField);
      }
    }
  }



  if (opts.username) {
    const emailFields = fieldTypes.filter(
      (f) => f.type === "email" && f.el === anchor && !filledUsernameFields.has(f.el as HTMLInputElement)
    );
    for (const ef of emailFields) {
      if (ef.el instanceof HTMLInputElement) {
        filled = (await fillField(ef.el, opts.username)) || filled;
        filledUsernameFields.add(ef.el);
      }
    }
  }



  if (!isChangePwExplicit && currentPwPairs.length > 0 && opts.password !== undefined) {
    for (const pair of currentPwPairs) {
      if (pair.passwordInput) {
        filled = (await fillField(pair.passwordInput, opts.password)) || filled;
      }
    }
  }

  if (hasChangePwAutocomplete) {

    for (const pair of currentPwPairs) {
      if (pair.passwordInput && opts.oldPassword !== undefined) {
        filled = (await fillField(pair.passwordInput, opts.oldPassword)) || filled;
      }
    }

    const newPwFields = new Set<HTMLInputElement>();
    for (const pair of newPwPairs) {
      if (pair.passwordInput && opts.newPassword !== undefined) {
        newPwFields.add(pair.passwordInput);
        filled = (await fillField(pair.passwordInput, opts.newPassword)) || filled;
      }
    }



    if (opts.newPassword !== undefined) {
      const confirmField = findConfirmField(pairs, newPwFields);
      if (confirmField && !newPwFields.has(confirmField)) {
        filled = (await fillField(confirmField, opts.newPassword)) || filled;
      }
    }
  } else if (unmarkedPwPairs.length === 1) {



    const pair = unmarkedPwPairs[0];
    const val = opts.oldPassword ?? opts.password;
    if (pair.passwordInput && val !== undefined) {
      filled = (await fillField(pair.passwordInput, val)) || filled;
    }
  } else if (unmarkedPwPairs.length >= 2 && opts.oldPassword !== undefined && opts.newPassword !== undefined) {


    const sortedByY = [...unmarkedPwPairs].sort((a, b) => {
      const aTop = a.passwordInput?.getBoundingClientRect().top ?? 0;
      const bTop = b.passwordInput?.getBoundingClientRect().top ?? 0;
      return aTop - bTop;
    });
    if (sortedByY[0]?.passwordInput && opts.oldPassword !== undefined) {
      filled = (await fillField(sortedByY[0].passwordInput, opts.oldPassword)) || filled;
    }
    if (sortedByY[1]?.passwordInput && opts.newPassword !== undefined) {
      filled = (await fillField(sortedByY[1].passwordInput, opts.newPassword)) || filled;
    }




    if (opts.newPassword !== undefined) {
      const newPwSet = new Set<HTMLInputElement>();
      if (sortedByY[0]?.passwordInput) newPwSet.add(sortedByY[0].passwordInput);
      if (sortedByY[1]?.passwordInput) newPwSet.add(sortedByY[1].passwordInput);
      let confirmField = findConfirmField(unmarkedPwPairs, newPwSet);
      if (!confirmField && sortedByY.length >= 3) {
        const third = sortedByY[2]?.passwordInput;
        if (third && !newPwSet.has(third)) confirmField = third;
      }
      if (confirmField) {
        filled = (await fillField(confirmField, opts.newPassword)) || filled;
      }
    }
  } else if (opts.password !== undefined) {


    for (const pair of unmarkedPwPairs) {
      if (pair.passwordInput) {
        filled = (await fillField(pair.passwordInput, opts.password)) || filled;
      }
    }
  }


  if (opts.fillOptions?.hiddenFields) {
    for (const hf of opts.fillOptions.hiddenFields) {
      try {
        const hidden = (targetForm ?? document).querySelector<HTMLInputElement>(
          `input[type="hidden"]${hf.selector}`
        );
        if (hidden && inScope(hidden) && !isFieldOptedOut(hidden) &&
            (!opts.fields || opts.fields.some(field => field.el === hidden))) {
          const val =
          hf.fieldType === "USERNAME" || hf.fieldType === "EMAIL" ?
          opts.username :
          hf.fieldType === "PASSWORD_CURRENT" ?
          opts.oldPassword || opts.password || "" :
          opts.password || "";
          if (val) {
            expectedValues.set(hidden, val);
            fillHiddenField(hidden, val);
            allSucceeded = allSucceeded && hidden.value === val;
            filled = hidden.value === val || filled;
          }
        }
      } catch (_) {}
    }
  }



  if (opts.username) {
    const hiddenOptIn = (targetForm ?? document).querySelectorAll<HTMLInputElement>(
      'input[type="hidden"][autocomplete="username"], input[type="hidden"][autocomplete="email"]'
    );
    for (const h of hiddenOptIn) {
      if (!inScope(h) || isFieldOptedOut(h)) continue;
      if (opts.fields && !opts.fields.some(field => field.el === h)) continue;
      expectedValues.set(h, opts.username);
      fillHiddenField(h, opts.username);
      allSucceeded = allSucceeded && h.value === opts.username;
      filled = h.value === opts.username || filled;
    }
  }


  filled = filled && allSucceeded && expectedValues.size > 0 &&
    Array.from(expectedValues).every(([el, value]) => el.isConnected && verifyFill(el as HTMLInputElement, value));

  if (opts.fillOptions?.autoSubmit && filled && !hasCaptcha()) {
    const allFields = fieldTypes.filter(field => expectedValues.has(field.el));
    const creds: Record<string, string> = {
      username: opts.username
    };
    if (opts.password) creds.password = opts.password;
    if (opts.oldPassword) creds.oldPassword = opts.oldPassword;
    if (opts.newPassword) creds.newPassword = opts.newPassword;

    const scriptOptions: FillScriptOptions = {
      autoSubmit: true,
      interActionDelayMs: opts.fillOptions.delayMs ?? 50
    };

    void executeFillScript(
      buildFillScript(allFields, creds, scriptOptions)
    );




    const hasPassword = pairs.some((p) => p.passwordInput);
    const hasUsername = pairs.some((p) => p.usernameInput);
    if (!hasPassword && hasUsername) {
      startMultiStepLogin(opts.username, opts.password || "", opts.entryUrl);
    }
  }


  if (filled) {
    const pwFields = Array.from(expectedValues.keys()).filter(
      (el): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === "password"
    );
    for (const pw of pwFields) {
      if (pw.value && pw.value.length > 0) {
        setupReAutofill(pw, pw.value, { onlyIfEmpty: true });
      }
    }
  }


  if (opts.rememberMe) {
    checkRememberMeCheckbox();
  }


  if (opts.sso) {
    clickOAuthButton();
  }




  if (filled) {
    try {
      window.dispatchEvent(new CustomEvent("vk-fill-complete", {
        detail: { filled: true, fieldCount: expectedValues.size }
      }));
    } catch (_) {}
  }

  return filled;
}

let notifyTimeout: ReturnType<typeof setTimeout> | null = null;
export function notifyBackground(): void {
  if (notifyTimeout) return;
  notifyTimeout = setTimeout(() => {
  notifyTimeout = null;
  // A stray timer can outlive its document (teardown in tests, navigation):
  // the content-script world dies with its page, so bail out silently.
  if (typeof document === "undefined") return;
  if (hasLoginForm()) {
    chrome.runtime.sendMessage({ type: "LOGIN_FORM_DETECTED" });
  }
  }, 300);
}

export function setupMessageListener(): void {




  if (typeof chrome === "undefined" || !chrome.runtime?.onMessage) return;
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const focusedInput = () => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active instanceof HTMLInputElement ? active : null;
    };
    if (message.type === "FILL_TOTP_FRAME" && message.code != null) {
      const active = focusedInput();
      const target = active && isTotpField(active) ? active : findTotpInput();
      if (!target || !target.isConnected || !isTrulyVisible(target) || isFieldOptedOut(target)) {
        sendResponse({ success: false });
        return true;
      }
      simulateUserFill(target, String(message.code)).then(result => {
        sendResponse({ success: result.ok && target.isConnected && target.value === String(message.code) });
      }).catch(() => sendResponse({ success: false }));
      return true;
    }
    if ((message.type === "FILL" || message.type === "FILL_LOGIN_FRAME") && message.username !== undefined) {



      fillForm({
        username: message.username,
        password: message.password,
        oldPassword: message.oldPassword,
        newPassword: message.newPassword,
        usernameType: message.usernameType,
        entryUrl: message.entryUrl,
        anchor: message.type === "FILL_LOGIN_FRAME" ? (() => {
          const active = focusedInput();
          const captured = getActiveLoginAnchor();
          return active && isTrulyVisible(active) && isLoginField(active) ? active : captured;
        })() : getActiveLoginAnchor()
      }).
      then((success) => sendResponse({ success })).
      catch(() => sendResponse({ success: false }));
      return true;
    }
    if (message.type === "HAS_LOGIN_FORM") {
      sendResponse({ has: hasLoginForm() });
      return true;
    }
    if (message.type === "COLLECT_CREDENTIALS") {
      sendResponse(collectCredentials());
      return true;
    }
    if (message.type === "FILL_IDENTITY" && message.identity) {
      fillIdentityForm(message.identity as IdentityData).
      then((filled) => {
        sendResponse({ success: filled });
      }).
      catch(() => {
        try {
          sendResponse({ success: false });
        } catch (_) {}
      });
      return true;
    }
    if (message.type === "FILL_CARD" && message.card) {
      const anchor = getActiveLoginAnchor() as HTMLInputElement | null;
      const filled = fillCardForm(message.card as CardData, anchor);
      sendResponse({ success: filled });
      return true;
    }
    if (message.type === "CLEAR_CLIPBOARD") {
      navigator.clipboard.writeText("").catch(() => {});
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });
}