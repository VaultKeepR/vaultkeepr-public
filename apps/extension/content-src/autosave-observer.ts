





import {
  VaultEntryLike,
  findMatchingEntries,
  VAULT_APP_DEFAULT_URL,
  isVaultKeeperPage,
  isVaultKeeperUiEvent,
  sanitizeForChromeMessage,
  getActiveLoginAnchor,
  setActiveLoginAnchor,
  getJustFilledFromOverlay,
  setJustFilledFromOverlay,
  getJustFilledResetTimer,
  setJustFilledResetTimer,
  setHTML } from
"./utils";
import { overlayManager } from "./overlays-v2";
import {
  hasLoginForm,
  isLoginField,
  findLoginPairForAnchor,
  findLoginPairForForm,
  collectCredentialsForPair,
  shouldOfferCredentialSave,
  decideSaveKind,
  enumerateLoginPairs,
  isTrulyVisible,
  isLikelySearchOrFilterInput,
  detectFormIntent } from
"./login-detect";
import { decideGeneratedSaveKind } from "./login-detect";
import { isGeneratedPassword } from "./generated-password";
import { generatePassword, addToGeneratedHistory } from "./password-gen";
import { fillForm, notifyBackground, simulateUserFill } from "./fill-handler";
import { checkMultiStepPage } from "./multi-step-controller";





import {
  showOverlay,
  onLoginFieldInteraction,
  showLockedOverlay,
  hideLockedOverlay,
  showSavePrompt,
  hideSavePrompt,
  showSignupOverlay,
  showChangePasswordOverlay,
  showCardOverlay,
  showIdentityOverlay,
  hideTotpOverlay,
  triggerTosAnalysis,
  clearLoginOverlayLatches } from
"./overlays-v2/shims/legacy";
import { invalidateEntriesCache, prewarmEntriesCache, getCachedEntriesSync } from "./entries-cache";
import { detectCardField, isCardField } from "./card-detect";
import { isTotpField } from "./totp-detector";
import { requestAndFillTotp, requestTotpForFocusedField } from "./totp-fill-handler";
import { luhnCheck, detectCardBrand } from "./card-utils";
import {
  detectIdentityField,
  isIdentityFormField,
  hasIdentityForm,
  hasIdentityGroup } from
"./identity-detect";
import { withMaxExecutionTime } from "./v3/detection/fathom";
import { vkMutate, isVkMutating } from "./vk-mutate";

import { logger } from "@vaultkeepr/logger";
import { closestDeep } from "./dom-query";
import { computeOverlayConfidence } from "./field-confidence";
import { getCachedPageContext } from "./scoring-engine";
import { subscribeToNavigation } from "./navigation-events";
const TRIGGER_CLASS = "vk-inline-trigger";
const GEN_CLASS = "vk-inline-gen";
const WRAPPER_CLASS = "vk-input-wrapper";





function isNeverSaveSite(): boolean {
  try {
    const host = window.location.hostname.toLowerCase();
    const key = "vk_never_save_sites";
    const raw = (globalThis as unknown as {__vkNeverSave?: string[];}).__vkNeverSave;
    if (Array.isArray(raw) && raw.includes(host)) return true;
    return false;
  } catch {
    return false;
  }
}





export function loadNeverSaveSites(): void {
  try {
    chrome.storage.local.get("vk_never_save_sites", (r) => {
      if (chrome.runtime.lastError) return;
      const list = Array.isArray(r?.vk_never_save_sites) ?
      r.vk_never_save_sites :
      [];
      (globalThis as unknown as {__vkNeverSave?: string[];}).__vkNeverSave = list;
    });
  } catch {}
}






export function refreshNeverSaveSites(): void {
  loadNeverSaveSites();
}





























function detectIntentFor(el: HTMLElement): string {
  const scope = el ? closestDeep(el, "form") : null;
  return detectFormIntent(scope as HTMLElement || undefined);
}












const VK_TRIGGER_BTN_STYLE =
"position:absolute;width:20px;height:20px;border-radius:5px;border:none;background:linear-gradient(135deg,#c44a4a,#a83232);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;box-shadow:0 1px 3px rgba(0,0,0,0.18);transition:opacity 140ms ease;";
const VK_GEN_BTN_STYLE =
"position:absolute;width:20px;height:20px;border-radius:5px;border:1px solid #3d2525;background:#2a1a1a;color:#9e8585;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;box-shadow:0 1px 2px rgba(0,0,0,0.12);transition:opacity 140ms ease;";

let loginFieldOverlayTimer: ReturnType<typeof setTimeout> | null = null;
// Element whose overlay open is currently debounced. A page-world SPA navigation
// is only observed by a 250 ms URL poll, so its handler may run *after* the user
// already clicked the new page's field: only cancel the pending open when that
// field is gone (a real page swap), never when it still belongs to the document.
let loginFieldOverlayPendingEl: HTMLElement | null = null;
const OPEN_LOGIN_OVERLAY_DEBOUNCE_MS = 30;
// Post-fill latch override: a trusted pointerdown on a site field is explicit
// user intent (e.g. switching accounts right after a fill). Our own synthetic
// events are never trusted, so the fill flow cannot clear the latch itself.
let lastUserFieldPointerDownAt = 0;
const USER_FIELD_LATCH_OVERRIDE_MS = 1500;
export function noteUserFieldPointerDown(event: { isTrusted?: boolean; target?: EventTarget | null }): void {
  if (!event?.isTrusted) return;
  const t = event.target;
  if (!(t instanceof HTMLElement)) return;
  if (t.tagName !== "INPUT" && t.tagName !== "TEXTAREA") return;
  const root = t.getRootNode();
  if (root instanceof ShadowRoot) {
    const host = root.host;
    if (host instanceof Element && (host.hasAttribute("data-vk-isolated-host") || !!host.closest("[data-vk-isolated-host='1']"))) return;
  }
  lastUserFieldPointerDownAt = Date.now();
  clearLoginOverlayLatches(t);
  // Clicking a field is explicit intent to see the picker even when focusin
  // is not re-emitted (field already focused — e.g. a Chromium focus
  // restoration after a SPA route remount, seen on 2-core CI runners).
  const mouse = event as { button?: number };
  if (mouse.button !== undefined && mouse.button !== 0) return;
  scheduleOverlayOnLoginField(t as unknown as HTMLElement);
}

function cancelPendingLoginOverlayOpen() {
  if (loginFieldOverlayTimer) {
    clearTimeout(loginFieldOverlayTimer);
    loginFieldOverlayTimer = null;
  }
  loginFieldOverlayPendingEl = null;
}

// A page-world SPA navigation may be observed after the user already clicked the
// new page's field. Only drop the pending open when its field left the document.
function cancelStalePendingLoginOverlayOpen() {
  if (loginFieldOverlayPendingEl && loginFieldOverlayPendingEl.isConnected) return;
  cancelPendingLoginOverlayOpen();
}


export function hideVaultOverlayOnTrustedTyping() {
  cancelPendingLoginOverlayOpen();

  overlayManager.close("login");
}


let lastOverlayTriggerAt = 0;
function effectiveOverlayConfidence(el: HTMLInputElement): number {
  const rawConfidence = computeOverlayConfidence(el);
  let confidence = rawConfidence;
  // A deliberate focus/click on a field that belongs to an eligible login pair
  // is explicit user intent. Low page-context confidence (blank title, minimal
  // username-first step) must not swallow the first click; recovery/checkout
  // contexts and non-credential fields still abstain (confidence 0 or pair null).
  if (confidence > 0 && confidence < 60 && findLoginPairForAnchor(el)) {
    try {
      const pageIntent = getCachedPageContext().intent;
      if (pageIntent !== "changePassword" && pageIntent !== "checkout") confidence = 60;
    } catch {}
  }
  return confidence;
}

export function openLoginOverlayForField(el: HTMLElement) {
  if (!(el instanceof HTMLInputElement) || !el.isConnected) return;
  const intent = detectIntentFor(el);
  if (intent === "signup") {
    setActiveLoginAnchor(el);
    showSignupOverlay(el);
    return;
  }
  if (intent === "changePassword") {
    setActiveLoginAnchor(el);
    showChangePasswordOverlay(el);
    return;
  }
  setActiveLoginAnchor(el);
  if (getJustFilledFromOverlay() && Date.now() - lastUserFieldPointerDownAt > USER_FIELD_LATCH_OVERRIDE_MS) return;
  clearLoginOverlayLatches(el);
  const confidence = effectiveOverlayConfidence(el);
  lastOverlayTriggerAt = Date.now();
  onLoginFieldInteraction(undefined, window.location.href, null, el, false, undefined, confidence);
}

export function scheduleOverlayOnLoginField(el: HTMLElement) {
  if (!(el instanceof HTMLInputElement)) return;
  logger.debug("[VK-DEBUG] scheduleOverlayOnLoginField", {
    hasEl: !!el,
    inDoc: !!el?.isConnected,
    justFilled: getJustFilledFromOverlay()
  });
  if (!el?.isConnected) return;
  const intent = detectIntentFor(el);
  if (intent === "signup") {
    setActiveLoginAnchor(el);
    showSignupOverlay(el);
    return;
  }
  if (intent === "changePassword") {
    setActiveLoginAnchor(el);
    showChangePasswordOverlay(el);
    return;
  }
  setActiveLoginAnchor(el);
  if (getJustFilledFromOverlay() && Date.now() - lastUserFieldPointerDownAt > USER_FIELD_LATCH_OVERRIDE_MS) return;
  clearLoginOverlayLatches(el);
  if (loginFieldOverlayTimer) clearTimeout(loginFieldOverlayTimer);
  loginFieldOverlayPendingEl = el;
  loginFieldOverlayTimer = setTimeout(() => {
    loginFieldOverlayTimer = null;
    loginFieldOverlayPendingEl = null;
    // Vitest tears down window after the last test; a debounce scheduled by
    // a pointerdown must not fire into a dead environment.
    if (typeof window === "undefined") return;
    const now = Date.now();
    if (now - lastOverlayTriggerAt < 100) return;
    if (!el.isConnected || getActiveLoginAnchor() !== el) return;
    openLoginOverlayForField(el);
  }, OPEN_LOGIN_OVERLAY_DEBOUNCE_MS);
}

function createInlineTrigger(count: number, isPassword: boolean, inputEl: HTMLInputElement | null) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = TRIGGER_CLASS;
  btn.setAttribute("aria-label", "VaultKeepR - Connexion en tant que");
  // Legacy trigger hidden: the new inline-icon.ts renders the field icon
  // (shadow host, pointer-events:auto). This one showed the credentials
  // COUNT as a red number — the user rejected the little numbers.
  btn.style.cssText = VK_TRIGGER_BTN_STYLE + ";display:none !important;";
  setHTML(
    btn,
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
  );
  btn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (inputEl && document.contains(inputEl)) setActiveLoginAnchor(inputEl);
    onLoginFieldInteraction(undefined);
  };
  return btn;
}


let _genSaveTimer: ReturnType<typeof setTimeout> | null = null;
function cancelGenSaveTimer() {
  if (_genSaveTimer) {
    clearTimeout(_genSaveTimer);
    _genSaveTimer = null;
  }
}

function createGenButton(passwordInput: HTMLInputElement) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = GEN_CLASS;
  btn.setAttribute("aria-label", "Générer un mot de passe");
  btn.style.cssText = VK_GEN_BTN_STYLE;
  setHTML(
    btn,
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4v16c0 1.1.9 2 2 2h12"/><path d="M18 4h2v4"/><path d="M14 4h2"/><path d="M6 12h2"/><path d="M6 16h2"/><path d="M10 12h2"/><path d="M10 16h2"/></svg>'
  );
  btn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const pw = generatePassword({ length: 20 });
    simulateUserFill(passwordInput, pw);
    addToGeneratedHistory(pw, 20);

    cancelGenSaveTimer();
    _genSaveTimer = setTimeout(() => {
      _genSaveTimer = null;

      const pair = findLoginPairForAnchor(passwordInput);
      const data = pair ? collectCredentialsForPair(pair) : null;
      if (data && data.password) {
        chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
          if (chrome.runtime.lastError) return;
          const resp =
          res && typeof res === "object" && "entries" in res ?
          res :
          { entries: Array.isArray(res) ? res : [], locked: false };
          if (resp.locked) return;
          const entries = Array.isArray(resp.entries) ? resp.entries : [];
          if (!shouldOfferCredentialSave(entries, data)) return;

          _pendingSaveData = data;
          const kind = decideSaveKind(entries, data);
          if (!kind) return;
          showSavePrompt(kind);
        });
      }
    }, 2000);
  };
  return btn;
}

const TRIGGER_WIDTH = 20;
const GAP = 6;
function applyVkInputWrapperLayout(wrapper: Element | null, input: HTMLElement | null) {
  if (!wrapper || !input) return;





  (wrapper as HTMLElement).style.cssText =
  "position:relative;display:block;width:100%;max-width:100%;box-sizing:border-box;min-width:0;";







  const rightNeighborWidth = measureRightNeighborWidth(input);
  const TRIGGER_WIDTH = 20;
  const totalReserved = rightNeighborWidth + TRIGGER_WIDTH + GAP * 2;

  input.style.boxSizing = "border-box";
  input.style.minWidth = "0";
  input.style.width = "100%";
  const existingPad = parseFloat(getComputedStyle(input).paddingRight) || 0;
  if (existingPad < totalReserved + 4) {
    input.style.paddingRight = `${totalReserved + 4}px`;
  }





  const triggers = wrapper.querySelectorAll(
    "." + TRIGGER_CLASS + ", ." + GEN_CLASS
  );
  triggers.forEach((t, i) => {
    const el = t as HTMLElement;
    el.style.position = "absolute";
    el.style.top = "50%";


    const baseRight = 8 + rightNeighborWidth;
    el.style.right = i === 0 ? `${baseRight}px` : `${baseRight + i * (TRIGGER_WIDTH + GAP)}px`;
    el.style.transform = "translateY(-50%)";
    el.style.zIndex = "2";
  });







  injectVisibilityStylesheetOnce();
}










function measureRightNeighborWidth(input: HTMLElement): number {
  try {
    const parent = input.parentElement;
    if (!parent) return 0;
    const fieldRect = input.getBoundingClientRect();
    const fieldRight = fieldRect.right;
    let totalWidth = 0;
    for (const sibling of Array.from(parent.children)) {
      if (sibling === input) continue;
      if (sibling.classList.contains(WRAPPER_CLASS)) continue;
      if (!(sibling instanceof HTMLElement)) continue;

      const tag = sibling.tagName;
      const isInteractive =
      tag === "BUTTON" ||
      tag === "A" ||
      sibling.getAttribute("role") === "button" ||
      sibling.getAttribute("tabindex") !== null ||



      sibling.querySelector("svg") !== null && (
      sibling.tagName === "SPAN" ||
      sibling.tagName === "DIV" ||
      sibling.tagName === "LABEL");
      if (!isInteractive) continue;
      const sRect = sibling.getBoundingClientRect();
      if (sRect.width === 0 || sRect.height === 0) continue;




      if (sRect.left < fieldRight - 80) continue;
      if (sRect.left >= fieldRight + 4) continue;


      totalWidth += sRect.width + GAP;
    }
    return totalWidth;
  } catch {
    return 0;
  }
}

let _visibilityStylesheetInjected = false;
function injectVisibilityStylesheetOnce() {
  if (_visibilityStylesheetInjected) return;
  if (typeof document === "undefined") return;
  _visibilityStylesheetInjected = true;
  try {
    const style = document.createElement("style");
    style.setAttribute("data-vk-trigger-visibility", "1");
    style.textContent = `
.${WRAPPER_CLASS} .${TRIGGER_CLASS},
.${WRAPPER_CLASS} .${GEN_CLASS} {
  opacity: 0;
  transition: opacity 140ms ease;
  pointer-events: none;
}
.${WRAPPER_CLASS}:hover .${TRIGGER_CLASS},
.${WRAPPER_CLASS}:hover .${GEN_CLASS},
.${WRAPPER_CLASS}:focus-within .${TRIGGER_CLASS},
.${WRAPPER_CLASS}:focus-within .${GEN_CLASS},
.${WRAPPER_CLASS} .${TRIGGER_CLASS}:hover,
.${WRAPPER_CLASS} .${TRIGGER_CLASS}:focus,
.${WRAPPER_CLASS} .${TRIGGER_CLASS}:focus-visible,
.${WRAPPER_CLASS} .${GEN_CLASS}:hover,
.${WRAPPER_CLASS} .${GEN_CLASS}:focus,
.${WRAPPER_CLASS} .${GEN_CLASS}:focus-visible {
  opacity: 1;
  pointer-events: auto;
}
`;
    (document.head || document.documentElement).appendChild(style);
  } catch {

  }
}

function injectTriggerIntoInput(input: HTMLInputElement, _isPassword: boolean): void {
  // Isolated field icons own the UI; never reparent framework-controlled inputs.
  input.dataset.vkWrapped = "1";
}

type LoginPairFields = {
  form: HTMLFormElement | null;
  usernameInput: HTMLInputElement | null;
  passwordInput: HTMLInputElement | null;
};
function positionTriggers(found: LoginPairFields, count: number) {




  const intent = detectIntentFor((found.usernameInput || found.passwordInput) as HTMLElement);
  const isSignup = intent === "signup";
  const isChangePw = intent === "changePassword";
  vkMutate(() => {
    [found.usernameInput, found.passwordInput].
    filter((input): input is HTMLInputElement => !!input).
    forEach((input) => {
      const isPassword = input === found.passwordInput;
      injectTriggerIntoInput(input, isPassword);
      const wrapper = input.closest("." + WRAPPER_CLASS);
      const trigger = wrapper?.querySelector<HTMLButtonElement>("." + TRIGGER_CLASS);
      if (trigger) {
        if (isSignup) {

          setHTML(
            trigger as HTMLElement,
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>'
          );

          trigger.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (input && document.contains(input))
            setActiveLoginAnchor(input);
            showSignupOverlay();
          };
        } else if (isChangePw) {

          setHTML(
            trigger as HTMLElement,
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>'
          );

          trigger.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (input && document.contains(input))
            setActiveLoginAnchor(input);
            showChangePasswordOverlay();
          };
        } else {
          setHTML(
            trigger as HTMLElement,
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
          );
          (trigger as HTMLElement).style.cssText = VK_TRIGGER_BTN_STYLE + ";display:none !important;";
        }
      }
      const genBtn = wrapper?.querySelector<HTMLElement>("." + GEN_CLASS);
      if (trigger) trigger.style.cssText = VK_TRIGGER_BTN_STYLE + ";display:none !important;";
      if (genBtn) {
        genBtn.style.cssText = VK_GEN_BTN_STYLE;
        if (isPassword) genBtn.style.display = count === 0 ? "flex" : "none";
      }
      applyVkInputWrapperLayout(wrapper, input);
    });
  });
}

function hideTriggers() {
  vkMutate(() => {
    document.querySelectorAll("." + WRAPPER_CLASS).forEach((w) => {
      const input = w.querySelector("input");
      if (input) {
        input.style.paddingRight = "";
        input.style.flex = "";
        input.style.minWidth = "";
        input.style.width = "";
        input.style.boxSizing = "";
        delete input.dataset.vkWrapped;
        if (w.parentNode) w.parentNode.insertBefore(input, w);
      }
      w.remove();
    });
  });
}

function credentialsAlreadyKnown(
entries: unknown,
data: { username?: string; password?: string; url?: string } | null) {
  if (!data || !Array.isArray(entries)) return false;
  const formUser = (data.username || "").trim();
  const formPw = data.password || "";
  if (!formPw) return false;
  const matching = findMatchingEntries(
    entries,
    data.url || window.location.href
  );
  return matching.some((e) => {
    const entryUser = (e.username || "").trim();
    const entryPw = e.password || "";
    return formUser === entryUser && formPw === entryPw;
  });
}

const observedInputs = new WeakSet();
const observedForms = new WeakSet();
let _triggersPositioned = false;















export function resumeFormSubmit(form: HTMLFormElement | null | undefined): void {
  if (!form) return;
  if (typeof document === "undefined" || !document.contains(form)) return;
  if (form.tagName?.toLowerCase() !== "form") return;
  try {
    HTMLFormElement.prototype.submit.call(form);
  } catch {

  }
}



export let _pendingSaveData: {
  url: string;
  username: string;
  password: string;
  generated?: boolean;


  kind?: string;
} | null = null;
export function getPendingSaveData() {
  return _pendingSaveData;
}
export function setPendingSaveData(
data: {
  url: string;
  username: string;
  password: string;
  kind?: string;
} | null)
{
  _pendingSaveData = data;
}
export function setupOverlayTriggers() {
  if (!document.documentElement.dataset.vkFocusBridge) {
    document.documentElement.dataset.vkFocusBridge = "1";
    document.addEventListener("pointerdown", noteUserFieldPointerDown, true);
    requestTotpForFocusedField();
    document.addEventListener(
      "focusin",
      (e) => {
















        if (isVaultKeeperUiEvent(e)) return;
        const targetEl = e.target as Element | null;
        if (
        targetEl &&
        targetEl.ownerDocument &&
        targetEl.ownerDocument !== document)
        {
          return;
        }

        if (
        (e as Event & {__vkFirstFocusHandled?: boolean;}).
        __vkFirstFocusHandled)
        {
          (window as unknown as {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled = false;
          return;
        }
















        let firstFocusHandled = false;
        try {
          firstFocusHandled = !!(window as unknown as {
            __vkFirstFocusHandled?: boolean;
          }).__vkFirstFocusHandled;
        } catch {

        }
        if (firstFocusHandled) {



          queueMicrotask(() => {
            try {
              (window as unknown as {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled = false;
            } catch {

            }
          });
          (window as unknown as {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled = false;
        }



        const focusPath = e.composedPath();
        const t = (focusPath.find((el): el is HTMLInputElement | HTMLSelectElement =>
        el instanceof HTMLInputElement || el instanceof HTMLSelectElement
        ) || e.target) as HTMLInputElement;
        if (!t || t.tagName !== "INPUT" && t.tagName !== "SELECT") return;


        // A justFilled latch must still yield to a recent trusted user
        // pointerdown: clicking a field is explicit intent to open the
        // picker (same override as scheduleOverlayOnLoginField), otherwise
        // a SPA remount after a fill can leave the bridge latched and the
        // picker never reopens.
        if (
          getJustFilledFromOverlay() &&
          Date.now() - lastUserFieldPointerDownAt > USER_FIELD_LATCH_OVERRIDE_MS
        )
          return;








        if (t.tagName === "INPUT" && isIdentityFormField(t) && withMaxExecutionTime(
          (shouldAbort) => hasIdentityGroup(t, shouldAbort),
          { maxTimeMs: 50, hardKillMs: 120, fallback: false }
        ) && !isLoginField(t)) {
          const ty0 = (t.type || "").toLowerCase();
          if (ty0 !== "hidden" && ty0 !== "password") {
            setActiveLoginAnchor(t);
            chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
              if (chrome.runtime.lastError) {
                showLockedOverlay();
                return;
              }
              const data =
              res && typeof res === "object" && "entries" in res ?
              res :
              { entries: Array.isArray(res) ? res : [], locked: false };
              if (data.locked) {
                showLockedOverlay();
                return;
              }
              showIdentityOverlay(Array.isArray(data.entries) ? data.entries : []);
            });
            return;
          }
        }
        if (t.tagName === "INPUT" && isLikelySearchOrFilterInput(t)) {
          setActiveLoginAnchor(null);
          return;
        }
        const ty = (t.type || "").toLowerCase();






        if (isTotpField(t)) {
          setActiveLoginAnchor(t);
          void requestAndFillTotp({
            autoFill: false,
            target: t,
            showOverlay: true
          });
          return;
        }


        if (isCardField(t)) {
          setActiveLoginAnchor(t);
          chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
            if (chrome.runtime.lastError) {
              showLockedOverlay();
              return;
            }
            const data =
            res && typeof res === "object" && "entries" in res ?
            res :
            { entries: Array.isArray(res) ? res : [], locked: false };
            if (data.locked) {
              showLockedOverlay();
              return;
            }
            showCardOverlay(Array.isArray(data.entries) ? data.entries : []);
          });
          return;
        }




        if (isIdentityFormField(t) && withMaxExecutionTime(
          (shouldAbort) => hasIdentityGroup(t, shouldAbort),
          { maxTimeMs: 50, hardKillMs: 120, fallback: false }
        ) && !isLoginField(t)) {
          setActiveLoginAnchor(t);
          chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
            if (chrome.runtime.lastError) {
              showLockedOverlay();
              return;
            }
            const data =
            res && typeof res === "object" && "entries" in res ?
            res :
            { entries: Array.isArray(res) ? res : [], locked: false };
            if (data.locked) {
              showLockedOverlay();
              return;
            }
            showIdentityOverlay(
              Array.isArray(data.entries) ? data.entries : []
            );
          });
          return;
        }


        if (
        ty === "password" ||
        ty === "text" ||
        ty === "email" ||
        ty === "tel")
        {
          logger.debug("[VK-DEBUG] focusin login candidate", {
            ty,
            nameId: `${t.name || ""} ${t.id || ""}`,
            isLoginField: isLoginField(t)
          });
          const pair = findLoginPairForAnchor(t);
          logger.debug("[VK-DEBUG] findLoginPairForAnchor", {
            pair: pair ?
            {
              hasUsername: !!pair.usernameInput,
              hasPassword: !!pair.passwordInput,
              score: pair.score
            } :
            null
          });
          if (pair) {
            setActiveLoginAnchor(t);




            const intent = detectIntentFor(t);
            if (intent === "signup") {
              showSignupOverlay();
              return;
            } else if (intent === "changePassword") {
              showChangePasswordOverlay();
              return;
            }



            scheduleOverlayOnLoginField(t);
          } else if (ty === "password") {



            const intent = detectIntentFor(t);
            if (intent === "signup") {
              setActiveLoginAnchor(t);
              showSignupOverlay();
              return;
            } else if (intent === "changePassword") {
              setActiveLoginAnchor(t);
              showChangePasswordOverlay();
              return;
            }

            setActiveLoginAnchor(t);
            scheduleOverlayOnLoginField(t);
          } else if (!pair && isLoginField(t)) {


            logger.debug(
              "[VK-DEBUG] multi-step login field -> scheduleOverlayOnLoginField"
            );

            const intent = detectIntentFor(t);
            if (intent === "signup") {
              setActiveLoginAnchor(t);
              showSignupOverlay();
            } else if (intent === "changePassword") {
              setActiveLoginAnchor(t);
              showChangePasswordOverlay();
            } else {
              setActiveLoginAnchor(t);
              scheduleOverlayOnLoginField(t);
            }
          } else if (!pair && (ty === "email" || ty === "text")) {





            const intent = detectIntentFor(t);
            if (intent === "signup") {
              setActiveLoginAnchor(t);
              showSignupOverlay();
            }
          }
        }
      },
      true
    );
  }
  const checkAndSetup = () => {
    if (isVaultKeeperPage()) return;
    const pairs = enumerateLoginPairs().filter((p) => p.score >= 10);







    if (_triggersPositioned) {
      const liveInputs = pairs.some(
        (p) =>
        p.usernameInput?.isConnected ||
        p.passwordInput?.isConnected
      );
      if (!liveInputs && pairs.length > 0) {
        _triggersPositioned = false;
      }
    }

    if (pairs.length === 0) {
      hideTriggers();
      return;
    }
    const attachListeners = (found: LoginPairFields) => {
      [found.usernameInput, found.passwordInput].
      filter(Boolean).
      forEach((el) => {
        if (el && !observedInputs.has(el)) {
          observedInputs.add(el);
          const isPassword = (el.type || "").toLowerCase() === "password";






















          const onFieldActivate = (input: HTMLElement) => {
















            if (
            input.ownerDocument &&
            input.ownerDocument !== document)
            {
              return;
            }













            try {
              if (
              (window as unknown as {__vkFirstFocusHandled?: boolean;}).
              __vkFirstFocusHandled)
              {
                return;
              }
            } catch {

            }
            const intent = detectIntentFor(input);
            if (intent === "signup") {
              if (input.isConnected) setActiveLoginAnchor(input);
              showSignupOverlay(input);
              return;
            }
            if (intent === "changePassword") {
              if (input.isConnected) setActiveLoginAnchor(input);
              showChangePasswordOverlay(input);
              return;
            }
            scheduleOverlayOnLoginField(input);
          };
          if (isPassword) {
            el.addEventListener("focus", () => onFieldActivate(el));
          }
          el.addEventListener("click", () => onFieldActivate(el));
          el.addEventListener("blur", () => {
            if (getJustFilledResetTimer())
            clearTimeout(getJustFilledResetTimer()!);
            setJustFilledResetTimer(
              setTimeout(() => {
                setJustFilledFromOverlay(false);
                setJustFilledResetTimer(null);
              }, 500) as unknown as number
            );
          });
          el.addEventListener("input", (e) => {
            if (!e.isTrusted) return;
            hideVaultOverlayOnTrustedTyping();
          });
        }
      });
    };
    pairs.forEach((p) =>
    attachListeners({
      form: p.form,
      usernameInput: p.usernameInput,
      passwordInput: p.passwordInput
    })
    );

    if (!_triggersPositioned) {
      _triggersPositioned = true;

      chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
        const data =
        res && typeof res === "object" && "entries" in res ?
        res :
        { entries: Array.isArray(res) ? res : [] };
        const entries = Array.isArray(data.entries) ? data.entries : [];

        prewarmEntriesCache(entries, !!data.locked);
        const cnt = findMatchingEntries(entries, window.location.href).length;
        vkMutate(() => {
          pairs.forEach((p) => {
            positionTriggers(
              {
                form: p.form,
                usernameInput: p.usernameInput,
                passwordInput: p.passwordInput
              },
              cnt
            );
          });





          const scopeEl = pairs[0]?.form || pairs[0]?.passwordInput || document.body;
          const intent = detectIntentFor(scopeEl as HTMLElement);
          if (intent === "signup") {
            const pairedInputs = new Set<HTMLElement>();
            pairs.forEach((p) => {
              if (p.usernameInput) pairedInputs.add(p.usernameInput);
              if (p.passwordInput) pairedInputs.add(p.passwordInput);
            });
            const emailInputs = document.querySelectorAll<HTMLInputElement>(
              'input[type="email"], input[autocomplete="email"]'
            );
            emailInputs.forEach((emailEl) => {
              if (
              !isTrulyVisible(emailEl) ||
              pairedInputs.has(emailEl) ||
              emailEl.dataset.vkWrapped)

              return;
              injectTriggerIntoInput(emailEl, false);
              const wrapper = emailEl.closest("." + WRAPPER_CLASS);
              const trigger = wrapper?.querySelector(
                "." + TRIGGER_CLASS
              ) as HTMLElement;
              if (trigger) {
                setHTML(
                  trigger,
                  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>'
                );
                trigger.onclick = (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (emailEl && document.contains(emailEl))
                  setActiveLoginAnchor(emailEl);
                  showSignupOverlay();
                };
              }
              if (trigger) trigger.style.cssText = VK_TRIGGER_BTN_STYLE + ";display:none !important;";
              applyVkInputWrapperLayout(wrapper, emailEl);
            });
          }
        });
      });
    }
    pairs.forEach((p) => {
      const form = p.form;
      if (form && !observedForms.has(form)) {
        observedForms.add(form);
        form.addEventListener(
          "submit",
          (e) => {
            const f = e.target as HTMLFormElement | null;
            if (!f || f.tagName?.toLowerCase() !== "form") return;
            const pair = findLoginPairForForm(f);
            if (!pair || !pair.passwordInput) return;
            const pw = pair.passwordInput;
            if (pw && isTrulyVisible(pw)) setActiveLoginAnchor(pw);
            let data = collectCredentialsForPair(pair);






            if (
            !data ||
            !data.password ||
            data.password.length === 0 ||
            !(data.username || "").trim())
            {
              try {
                const snap = getUserTypedCredentials();
                if (snap && snap.password) {
                  data = {
                    url: snap.url,
                    username:
                    data && data.username || snap.username || "",
                    password: snap.password
                  };
                }
              } catch (_) {}
            }
            if (!data || !data.password || data.password.length === 0) return;


            // Mot de passe généré par l'overlay, sans nom d'utilisateur : la proposition l'accepte
            // (decideGeneratedSaveKind), y compris après la navigation (drapeau dans la donnée).
            const pendingData = {
              ...data,
              generated: !(data.username || "").trim() && isGeneratedPassword(data.password, window.location.href)
            };
            _pendingSaveData = { ...pendingData };

            cancelGenSaveTimer();











            // Content scripts cannot use chrome.storage.session (C24): the background
            // persists PENDING_SAVE. It is sent at submit, not at unload.
            try {
              chrome.runtime.sendMessage(
                sanitizeForChromeMessage({ type: "PENDING_SAVE", data: pendingData }),
                () => {
                  void chrome.runtime.lastError;
                }
              );
            } catch (_) {}

            const openSavePrompt = (
            entries: VaultEntryLike[],
            locked: boolean) =>
            {
              if (locked) return;

              if (isNeverSaveSite()) return;
              const kind = decideSaveKind(entries, data) ?? (isGeneratedPassword(data.password, window.location.href) ? decideGeneratedSaveKind(entries, data) : null);
              if (!kind) return;
              showSavePrompt(kind, null);
            };

            const syncCache = getCachedEntriesSync();
            if (syncCache) {
              openSavePrompt(syncCache.entries, syncCache.locked);
              return;
            }
            chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
              if (chrome.runtime.lastError) return;
              const resp =
              res && typeof res === "object" && "entries" in res ?
              res :
              { entries: Array.isArray(res) ? res : [], locked: false };
              openSavePrompt(
                Array.isArray(resp.entries) ? resp.entries : [],
                !!resp.locked
              );
            });
          },
          true
        );
      }
    });
  };
  checkAndSetup();
  setupCardAndIdentitySubmitCapture();


}



















const observedCardForms = new Set<HTMLFormElement>();
const observedIdentityForms = new Set<HTMLFormElement>();

export function setupCardAndIdentitySubmitCapture() {
  if (typeof document === "undefined") return;

  const collectCardData = (form: HTMLFormElement) => {
    const fields = form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
      "input, select"
    );
    let number = "";
    let expiry = "";
    let cvv = "";
    let holder = "";
    for (const el of Array.from(fields)) {
      const t = detectCardField(el);
      if (!t) continue;
      const v = (el as HTMLInputElement).value || "";
      if (t === "number") number = v;else
      if (t === "expiry" || t === "expiryMonth" || t === "expiryYear") expiry = v;else
      if (t === "cvv") cvv = v;else
      if (t === "holder") holder = v;
    }
    return { number, expiry, cvv, holder };
  };

  const collectIdentityData = (form: HTMLFormElement) => {
    const fields = form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
      "input, select"
    );
    const identity: Record<string, string> = {};
    for (const el of Array.from(fields)) {
      const t = detectIdentityField(el);
      if (!t) continue;
      const v = (el as HTMLInputElement).value || "";
      if (!v) continue;
      identity[t] = v;
    }
    return identity;
  };

  const forms = Array.from(document.querySelectorAll<HTMLFormElement>("form"));
  for (const form of forms) {

    if (!observedCardForms.has(form)) {




      const cardFields = Array.from(
        form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")
      ).map((el) => detectCardField(el)).filter(Boolean);
      const hasNumber = cardFields.includes("number");
      const hasExpiry = cardFields.includes("expiry") || cardFields.includes("expiryMonth") || cardFields.includes("expiryYear");
      const hasCvv = cardFields.includes("cvv");
      const hasCard = hasNumber && (hasExpiry || hasCvv);
      if (hasCard) {
        observedCardForms.add(form);
        form.addEventListener("submit", () => {
          const data = collectCardData(form);
          if (!data.number) return;
          const digits = data.number.replace(/\D/g, "");
          if (!luhnCheck(digits)) return;
          const brand = detectCardBrand(digits);
          const last4 = digits.slice(-4);
          try {
            chrome.runtime.sendMessage(
              sanitizeForChromeMessage({
                type: "ADD_CARD",
                data: {
                  url: window.location.href,
                  fullNumber: digits,
                  expiry: data.expiry,

                  cvv: data.cvv,
                  cardholderName: data.holder,
                  brand,
                  last4
                }
              }),
              () => void chrome.runtime.lastError
            );


            invalidateEntriesCache();
          } catch (_) {}
        });
      }
    }

    if (!observedIdentityForms.has(form)) {









      const fields = Array.from(
        form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")
      );
      const hasPasswordField = fields.some(
        (el) =>
        el.tagName === "INPUT" &&
        ((el as HTMLInputElement).type || "").toLowerCase() === "password"
      );
      let identityFieldCount = 0;
      for (const el of fields) {
        if (detectIdentityField(el)) identityFieldCount++;
      }
      const hasIdentity = !hasPasswordField && identityFieldCount >= 3;
      if (hasIdentity) {
        observedIdentityForms.add(form);
        form.addEventListener("submit", () => {
          const identity = collectIdentityData(form);
          if (Object.keys(identity).length === 0) return;
          try {
            chrome.runtime.sendMessage(
              sanitizeForChromeMessage({
                type: "ADD_IDENTITY",
                data: {
                  url: window.location.href,
                  fullName: identity.fullName || identity.firstName || "",
                  firstName: identity.firstName || "",
                  identity
                }
              }),
              () => void chrome.runtime.lastError
            );

            invalidateEntriesCache();
          } catch (_) {}
        });
      }
    }
  }
}

export function setupVaultPendingOpsBridge() {
  if (!isVaultKeeperPage()) return;

  const allowedOrigins = new Set([
  "https://app.vaultkeepr.xyz",

  ...(process.env.NODE_ENV !== "production" ?
  ["http://localhost:3000", "http://localhost:5173"] :
  [])]
  );
  window.addEventListener("message", (event) => {
    if (
    event.source !== window ||
    !event.data ||
    event.data.source !== "vault-keeper-app")

    return;

    if (!allowedOrigins.has(event.origin)) return;
    const { type, requestId } = event.data;
    if (type === "VAULT_KEEPER_GET_PENDING_OPS") {
      chrome.runtime.sendMessage({ type: "GET_PENDING_OPS" }, (ops) => {
        window.postMessage(
          {
            source: "vault-keeper-extension",
            type: "VAULT_KEEPER_PENDING_OPS_RESPONSE",
            requestId,
            ops: ops || []
          },
          event.origin
        );
      });
    } else if (type === "VAULT_KEEPER_CLEAR_PENDING_OPS") {
      const entries = event.data.entries;
      chrome.runtime.sendMessage(
        sanitizeForChromeMessage({ type: "CLEAR_PENDING_OPS", entries }),
        () => {
          window.postMessage(
            {
              source: "vault-keeper-extension",
              type: "VAULT_KEEPER_CLEAR_PENDING_OPS_DONE"
            },
            event.origin
          );
        }
      );
    } else if (type === "VAULT_KEEPER_GET_SESSION_TTL") {
      chrome.storage.local.get("vaultKeeperSessionTtl", (r) => {
        const value = r.vaultKeeperSessionTtl ?? "1440";
        window.postMessage(
          {
            source: "vault-keeper-extension",
            type: "VAULT_KEEPER_SESSION_TTL_RESPONSE",
            requestId: event.data.requestId,
            value
          },
          event.origin
        );
      });
    }
  });
}

export function injectPendingSave() {




  if (!isVaultKeeperPage()) return;
  try {
    chrome.runtime.sendMessage({ type: "GET_PENDING_SAVE" }, (data) => {
      if (chrome.runtime.lastError) return;
      if (data?.pendingSave) {
        (window as unknown as { __VAULT_KEEPER_PENDING_SAVE__?: unknown }).
        __VAULT_KEEPER_PENDING_SAVE__ = data.pendingSave;
      }
    });
  } catch (_) {}
}













export function reofferPendingSave() {
  if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return;
  if (isVaultKeeperPage()) return;
  try {
    chrome.runtime.sendMessage({ type: "GET_PENDING_SAVE" }, (data) => {
      if (chrome.runtime?.lastError) return;
      const pending = data?.pendingSave;
      if (!pending || typeof pending !== "object") return;
      const snap = {
        url: pending.url || window.location.href,
        username: pending.username || "",
        password: pending.password || "",
        generated: pending.generated === true
      };
      if (!snap.password) return;
      chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
        if (chrome.runtime?.lastError) return;
        const entries =
        res && typeof res === "object" && Array.isArray((res as {entries?: unknown;}).entries) ?
        (res as {entries: VaultEntryLike[];}).entries :
        [];
        const locked =
        res && typeof res === "object" && (res as {locked?: boolean;}).locked === true;
        if (locked) return;
        const kind = decideSaveKind(entries, snap) ?? (snap.generated ? decideGeneratedSaveKind(entries, snap) : null);
        if (!kind) return;
        try {
          overlayManager.open("savePrompt", {
            props: {
              kind,
              data: {
                url: snap.url,
                username: snap.username,
                password: snap.password
              },
              form: null
            }
          });
          try {
            chrome.runtime.sendMessage({ type: "CLEAR_PENDING_SAVE" }, () => {
              void chrome.runtime.lastError;
            });
          } catch (_) {}
        } catch (_) {}
      });
    });
  } catch (_) {}
}

/**
 * The page that may answer with a decryption result. Plain comparisons, so the
 * check stays visible to the analyser (js/missing-origin-check) and there is no
 * set to keep in sync with the listener.
 */
function isAllowedOrigin(origin: string): boolean {
  if (origin === "https://app.vaultkeepr.xyz") return true;
  if (process.env.NODE_ENV === "production") return false;
  return origin === "http://localhost:3000" || origin === "http://localhost:5173";
}

export function setupVaultDecryptBridge() {
  if (!isVaultKeeperPage()) return;

  window.addEventListener("message", (event) => {
    // Check the sender before touching the payload.
    if (!isAllowedOrigin(event.origin)) return;
    const d = event.data;
    if (
    d?.source !== "vault-keeper-app" ||
    d?.type !== "VAULT_KEEPER_DECRYPT_RESULT")

    return;

    chrome.runtime.sendMessage(
      sanitizeForChromeMessage({
        type: "VAULT_DECRYPT_RESULT",
        entries: d.entries,
        folders: d.folders,
        error: d.error
      })
    );
  });
}

export function initializeContentScript() {
  const init = () => {
    if (!document.body) {
      setTimeout(init, 50);
      return;
    }
    notifyBackground();







    injectPendingSave();
    setupVaultPendingOpsBridge();
    setupVaultDecryptBridge();







    setupOverlayTriggers();



    let onSpaNav: () => void;
    let lastUrl = window.location.href;








    let _lastFilledCredentials: {
      url: string;
      username: string;
      password: string;
    } | null = null;
    let _lastFilledAt = 0;
    const FORMLESS_SAVE_WINDOW_MS = 30_000;


    const _passwordWatchCleanups = new Set<() => void>();


    const _passwordWatchSeen = new WeakSet<HTMLElement>();




    const cleanupFormlessTracking = () => {
      _lastFilledCredentials = null;
      for (const cleanup of _passwordWatchCleanups) cleanup();
      _passwordWatchCleanups.clear();
    };




    const triggerSavePrompt = (data: {
      url: string;
      username: string;
      password: string;
    }) => {
      try {
        chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
          if (chrome.runtime.lastError) return;
          const resp =
          res && typeof res === "object" && "entries" in res ?
          res :
          { entries: Array.isArray(res) ? res : [], locked: false };
          if (resp.locked) return;
          const entries = Array.isArray(resp.entries) ? resp.entries : [];
          if (!shouldOfferCredentialSave(entries, data)) return;
          const kind = decideSaveKind(entries, data);
          if (!kind) return;





          _pendingSaveData = {
            url: data.url,
            username: data.username,
            password: data.password
          };
          chrome.runtime.sendMessage(
            sanitizeForChromeMessage({
              type: "PENDING_SAVE",
              data: {
                url: data.url,
                username: data.username,
                password: data.password
              }
            })
          );
          showSavePrompt(kind, null, {
            url: data.url,
            username: data.username,
            password: data.password
          });
        });
      } catch (err) {
        // The save proposal is lost on this path: say so, without any credential data.
        logger.warn("[VK] save proposal not shown:", err && (err as Error).message);
      }
    };





    const watchPasswordForClearing = (passwordField: HTMLInputElement) => {

      if (_passwordWatchSeen.has(passwordField)) return;
      _passwordWatchSeen.add(passwordField);
      const handler = (e: Event) => {

        if (!e.isTrusted) return;


        if (Date.now() - _lastFilledAt > FORMLESS_SAVE_WINDOW_MS) {
          cleanupFormlessTracking();
          return;
        }

        const pw = passwordField.value || "";
        if (pw.length === 0 && _lastFilledCredentials) {
          logger.debug(
            "[VK-DEBUG] AJAX formless submit detected (password cleared)"
          );
          const data = { ..._lastFilledCredentials };
          cleanupFormlessTracking();
          triggerSavePrompt(data);
        }
      };

      passwordField.addEventListener("input", handler);

      const cleanup = () => {
        passwordField.removeEventListener("input", handler);
      };
      _passwordWatchCleanups.add(cleanup);
    };







    window.addEventListener("vk-fill-complete", () => {
      const anchor = getActiveLoginAnchor() as HTMLInputElement | null;
      const pair = anchor ? findLoginPairForAnchor(anchor) : null;
      const creds = pair ? collectCredentialsForPair(pair) : null;
      if (creds && (creds.username || creds.password)) {
        _lastFilledCredentials = {
          url: window.location.href.split("#")[0],
          username: creds.username || "",
          password: creds.password || ""
        };
        _lastFilledAt = Date.now();


        if (pair && pair.passwordInput) {
          watchPasswordForClearing(pair.passwordInput);
        } else if (anchor && anchor.type === "password") {
          watchPasswordForClearing(anchor);
        }
      }
    });


    const checkFormlessAutosave = () => {
      if (!_lastFilledCredentials) return;
      if (Date.now() - _lastFilledAt > FORMLESS_SAVE_WINDOW_MS) {
        cleanupFormlessTracking();
        return;
      }

      const currentUrl = window.location.href.split("#")[0];
      if (currentUrl === _lastFilledCredentials.url) {

        return;
      }

      const data = { ..._lastFilledCredentials };
      cleanupFormlessTracking();
      triggerSavePrompt(data);
    };


    onSpaNav = () => {
      const newUrl = window.location.href;
      if (newUrl === lastUrl) return;
      lastUrl = newUrl;

      _triggersPositioned = false;
      invalidateEntriesCache();


      cancelStalePendingLoginOverlayOpen();
      cancelGenSaveTimer();
      checkFormlessAutosave();



      maybeOfferManualSave();



      try {
        checkMultiStepPage();
      } catch (_) {}
      setTimeout(() => {
        notifyBackground();



        loadNeverSaveSites();
        setupOverlayTriggers();
      }, 300);
    };










    if (!_spaNavInstalled) {
      _spaNavInstalled = true;
      subscribeToNavigation(onSpaNav);


      window.addEventListener("beforeunload", () => {
        checkFormlessAutosave();
        try { captureManualCredentialsFromDom(); } catch {}
        maybeOfferManualSave();
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}















export interface UserTypedSnapshot {
  url: string;
  username: string;
  password: string;

  capturedAt: number;
}

const USER_TYPED_TTL_MS = 30_000;
const TYPED_USERNAME_TTL_MS = 5 * 60_000;
let _lastTypedUsername = "";
let _lastTypedUsernameHost = "";
let _lastTypedUsernameAt = 0;
let _userTypedSnapshot: UserTypedSnapshot | null = null;
let _manualCredSetupDone = false;
let _mutationObserverInstalled = false;
let _spaNavInstalled = false;

export function getUserTypedCredentials(): UserTypedSnapshot | null {
  if (!_userTypedSnapshot) return null;
  if (Date.now() - _userTypedSnapshot.capturedAt > USER_TYPED_TTL_MS) {
    _userTypedSnapshot = null;
    return null;
  }
  return _userTypedSnapshot;
}

export function setUserTypedCredentials(snap: {
  url: string;
  username: string;
  password: string;
}): void {
  if (!snap || !snap.password) return;
  _userTypedSnapshot = {
    url: snap.url,
    username: snap.username,
    password: snap.password,
    capturedAt: Date.now()
  };



  setupFetchXhrLoginDetection();
}

export function clearUserTypedCredentials(): void {
  _userTypedSnapshot = null;
}

// Re-read the password currently present in the page DOM and refresh the
// bounded snapshot. The TTL still drops stale in-memory copies when no fresh
// DOM evidence exists (password field gone/cleared), while a real click,
// submit, Enter, beforeunload or page fetch signal renews the snapshot even
// after a long pause (>30 s) before submitting.
export function captureManualCredentialsFromDom(): void {
  try {
    const url = window.location.href;
    const pwField =
    (document.activeElement as HTMLInputElement | null)?.type === "password" ?
    document.activeElement as HTMLInputElement :
    document.querySelector(
      'input[type="password"]'
    ) as HTMLInputElement | null;
    if (!pwField || !pwField.value) return;
    let username = "";
    try {
      const pair = findLoginPairForAnchor(pwField);
      if (pair && pair.usernameInput && pair.usernameInput.value) {
        username = pair.usernameInput.value;
      } else if (pwField.form) {
        const formPair = findLoginPairForForm(pwField.form);
        if (formPair && formPair.usernameInput && formPair.usernameInput.value) {
          username = formPair.usernameInput.value;
        }
      }
    } catch (_) {}
    if (!username) {
      const userField = (pwField.form?.querySelector(
        'input[type="text"], input[type="email"], input[autocomplete="username"], input[autocomplete="email"]'
      ) || document.querySelector(
        'input[type="text"], input[type="email"], input[autocomplete="username"], input[autocomplete="email"]'
      )) as HTMLInputElement | null;
      if (userField) username = userField.value || "";
    }
    // Multi-step / SPA flows often replace the username step DOM before the
    // password is submitted: keep the last typed username on this origin.
    if (!username && _lastTypedUsername &&
      Date.now() - _lastTypedUsernameAt < TYPED_USERNAME_TTL_MS &&
      _lastTypedUsernameHost === window.location.hostname) {
      username = _lastTypedUsername;
    }
    setUserTypedCredentials({
      url,
      username,
      password: pwField.value
    });
  } catch (err) {
    // The typed credentials are not kept for a manual save: say so, without any credential data.
    logger.warn("[VK] typed credentials not captured:", err && (err as Error).message);
  }
}

export function setupManualCredentialTracking(): void {
  if (_manualCredSetupDone) return;
  if (typeof document === "undefined" || !document.addEventListener) return;
  _manualCredSetupDone = true;
  if (document.documentElement?.dataset?.vkManualCred === "1") return;
  try {
    document.documentElement.dataset.vkManualCred = "1";
  } catch (_) {}

  document.addEventListener(
    "input",
    (e) => {
      const t = e.target as HTMLInputElement | null;
      if (!t || t.tagName !== "INPUT") return;

      try {
        if ((e as Event & {isTrusted?: boolean;}).isTrusted === false) return;
      } catch (_) {}
      if (t.type === "password" || /text|email/.test(t.type)) {
        if (t.type !== "password" && typeof (t as HTMLInputElement).value === "string" && (t as HTMLInputElement).value.trim()) {
          try {
            const ac = (t.getAttribute("autocomplete") || "").toLowerCase();
            if (t.type === "email" || ac.includes("username") || ac.includes("email") || isLoginField(t as HTMLInputElement)) {
              const value = (t as HTMLInputElement).value.trim();
              if (value.length <= 320) {
                _lastTypedUsername = value;
                _lastTypedUsernameHost = window.location.hostname;
                _lastTypedUsernameAt = Date.now();
              }
            }
          } catch {}
        }
        captureManualCredentialsFromDom();
      }
    },
    true
  );

  document.addEventListener(
    "click",
    (e) => {
      try {
        if ((e as Event & {isTrusted?: boolean;}).isTrusted === false) return;
      } catch (_) {}
      const t = e.target as HTMLElement | null;
      if (!t) return;
      const btn = t.closest(
        'button, input[type="submit"], input[type="button"], [role="button"]'
      ) as HTMLElement | null;
      if (!btn) return;
      captureManualCredentialsFromDom();
      const isSubmit =
      btn.tagName === "BUTTON" &&
      ((btn as HTMLButtonElement).type || "submit").toLowerCase() === "submit";
      const isSubmitInput =
      btn.tagName === "INPUT" &&
      ((btn as HTMLInputElement).type || "").toLowerCase() === "submit";
      if (isSubmit || isSubmitInput) captureManualCredentialsFromDom();
      const label = ((btn.textContent || (btn as HTMLInputElement).value || "") + " " + (btn.getAttribute("aria-label") || "")).toLowerCase();
      const nonSubmit = /show|hide|eye|copy|generate|regenerate|clear|cancel|close|back|forgot|reset|reveal|afficher|masquer|annuler|fermer|retour|effacer|copier|g[eé]n[eé]rer/i.test(label);
      if (nonSubmit) return;
      const snap = getUserTypedCredentials();
      if (!snap || !snap.password) return;
      if (isSubmit || isSubmitInput) { maybeOfferManualSave(); return; }
      const form = (btn as HTMLButtonElement).form || btn.closest("form");
      const formHasPassword = !!(form && form.querySelector('input[type="password"]'));
      if (formHasPassword || document.querySelector('input[type="password"]')) maybeOfferManualSave();
    },
    true
  );









  document.addEventListener("vk-save-done", () => {
    setPendingSaveData(null);
  });

  // Lifecycle-wide manual submit capture: SPA buttons (type=button), Enter
  // submits without a form and forms injected after initial setup all reach
  // the same save prompt path instead of only forms observed at setup time.
  const isOwnUiEvent = (e: Event) => isVaultKeeperUiEvent(e);
  document.addEventListener("submit", (e) => {
    if (isOwnUiEvent(e)) return;
    try { captureManualCredentialsFromDom(); } catch {}
    maybeOfferManualSave();
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || isOwnUiEvent(e)) return;
    const t = e.target as HTMLInputElement | null;
    if (!t || t.tagName !== "INPUT") return;
    const ty = (t.type || "").toLowerCase();
    if (ty === "password" || ty === "email" || ty === "text") {
      try { captureManualCredentialsFromDom(); } catch {}
      maybeOfferManualSave();
    }
  }, true);
}








let _fetchXhrLoginDetectionInstalled = false;
export function setupFetchXhrLoginDetection(): void {
  if (typeof window === "undefined") return;
  if (_fetchXhrLoginDetectionInstalled) return;
  _fetchXhrLoginDetectionInstalled = true;
  // A window.fetch/XHR patch from this ISOLATED content world never sees the
  // page's own network calls (different JS realm) — the real hook lives in
  // webauthn-page-script.ts (MAIN world). We just listen for its signal.
  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    const d = (event as MessageEvent).data as
    { channel?: string; direction?: string; type?: string } | null;
    if (!d || d.channel !== "vk-webauthn" || d.direction !== "page-to-content") return;
    if (d.type === "AUTH_LIKE_LOGIN") {
      try {
        captureManualCredentialsFromDom();
        maybeOfferManualSave();
      } catch (_) {}
    }
  });
}











export function maybeOfferManualSave(): void {
  const snap = getUserTypedCredentials();
  if (!snap) return;

  clearUserTypedCredentials();

  if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return;
  try {
    chrome.runtime.sendMessage(
      { type: "GET_VAULT_ENTRIES" },
      (res: unknown) => {
        if (chrome.runtime?.lastError) return;
        const data =
        res && typeof res === "object" && "entries" in (res as Record<string, unknown>) ?
        res as {entries?: unknown;locked?: boolean;} :
        { entries: Array.isArray(res) ? res : [], locked: false };
        if (data.locked) return;
        const entries = Array.isArray(data.entries) ? data.entries : [];
        const kind = decideSaveKind(entries, snap) ??
          (!String(snap.username || "").trim() ? decideGeneratedSaveKind(entries, snap) : null);
        if (!kind) return;
        setPendingSaveData({
          url: snap.url,
          username: snap.username,
          password: snap.password,
          kind
        });
        try {
          const pending = getPendingSaveData();
          if (!pending) return;
          overlayManager.open("savePrompt", {
            props: {
              kind: pending.kind,
              data: {
                url: pending.url,
                username: pending.username,
                password: pending.password
              },
              form: null
            }
          });
        } catch (_) {}
      }
    );
  } catch (_) {}
}









export function installMutationObserver(): void {
  if (_mutationObserverInstalled) return;
  if (typeof MutationObserver === "undefined") return;
  if (!document.body) {
    setTimeout(installMutationObserver, 50);
    return;
  }
  _mutationObserverInstalled = true;
  let mutationTimer: ReturnType<typeof setTimeout> | null = null;
  const observer = new MutationObserver(() => {
    if (isVkMutating && isVkMutating()) return;
    if (mutationTimer) return;
    mutationTimer = setTimeout(() => {
      mutationTimer = null;
      try {
        setupOverlayTriggers();
      } catch (_) {}





      try {
        const fm = getFormManagerSafe();
        if (fm) fm.runDetection();
      } catch (_) {}
    }, 800);
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,



    attributes: true,
    attributeFilter: [
    "type",
    "autocomplete",
    "name",
    "id",
    "class",
    "contenteditable",
    "role",
    "aria-label",
    "placeholder"],

    characterData: true,
    characterDataOldValue: false
  });
}









function getFormManagerSafe(): {runDetection(): boolean;} | null {
  try {

    const mod = require("./v3/detection/form-manager");
    return mod.getFormManager();
  } catch {
    return null;
  }
}