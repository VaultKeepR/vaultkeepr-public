











import { logger } from "@vaultkeepr/logger";
import { safeSendMessage } from "./v3/messaging/context-guard";
import { setActiveLoginAnchor } from "./utils";
import { isCardField, detectCardField } from "./card-detect";
import { detectIdentityField } from "./identity-detect";
import { isTotpField } from "./totp-detector";
import { collectCredentialsForPair, enumerateLoginPairs, isLoginField, type LoginPair } from "./login-detect";
import { computeConfidence, getCachedPageContext, type ScoringContext } from "./scoring-engine";
import { analyzeFormContext } from "./form-context";
import {
  VK_CLUSTER_REQUEST,
  VK_CLUSTER_RESPONSE,
  inferFieldType,
  attributeHash,
  type ClusterableField } from
"./v3/cross-frame/cluster";





let _iframeFieldDetectionInstalled = false;






export function isIframeLoginField(input: HTMLInputElement): boolean {
  return isLoginField(input);
}






export function captureFieldRect(
input: HTMLInputElement)
: {top: number;left: number;width: number;height: number;} | null {
  try {
    const r = input.getBoundingClientRect();
    if (!r || r.width === 0 && r.height === 0) return null;
    return { top: r.top, left: r.left, width: r.width, height: r.height };
  } catch {
    return null;
  }
}












export function scanIframeCardFields(): void {
  if (typeof document === "undefined") return;
  try {
    const inputs = Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")
    );
    const cardFields = inputs.filter((el) => isCardField(el));
    if (cardFields.length === 0) return;
    const first = cardFields[0] as HTMLInputElement;
    const fieldRect = captureFieldRect(first);
    const fieldTypes = cardFields.map((el) => detectCardField(el) || "number");
    safeSendMessage({
      type: "IFRAME_CARD_FIELDS_DETECTED",
      fieldTypes,
      fieldRect,
      frameUrl: window.location.href
    });
  } catch {

  }
}







export function setupIframeProactiveScan(): void {
  if (typeof document === "undefined") return;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let idleSince = Date.now();
  const scan = () => {
    scanIframeCardFields();
    idleSince = Date.now();
  };
  const mo = new MutationObserver(() => {
    if (Date.now() - idleSince > 30_000) {
      mo.disconnect();
      return;
    }
    if (timer) clearTimeout(timer);
    timer = setTimeout(scan, 500);
  });
  try {
    mo.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true
    });
  } catch {

  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    scan();
  } else {
    window.addEventListener("DOMContentLoaded", scan, { once: true });
  }
}






export function setupClusterResponder(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("message", (event: MessageEvent) => {
    const d = event.data;
    if (!d || typeof d !== "object") return;
    if (d.type !== VK_CLUSTER_REQUEST) return;



    try {
      if (event.source !== window.parent) return;
    } catch {
      return;
    }
    let sameOrigin = false;
    try {
      sameOrigin = event.origin === window.location.origin;
    } catch {
      sameOrigin = false;
    }
    if (!sameOrigin) return;
    try {
      const fields: ClusterableField[] = [];
      const inputs = Array.from(
        document.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")
      );
      for (const el of inputs) {
        const type = inferFieldType(el);
        if (type === "OTHER") continue;
        fields.push({
          type,
          attributeHash: attributeHash(el),
          rect: captureFieldRect(el as HTMLInputElement) || undefined
        });
      }
      (event.source as Window | null)?.postMessage(
        { type: VK_CLUSTER_RESPONSE, fields },
        event.origin
      );
    } catch {

    }
  });
}








export function setupIframeSubmitCapture(): void {
  if (typeof document === "undefined") return;
  const observed = new Set<HTMLFormElement>();
  const scan = () => {
    const pairs = enumerateLoginPairs();
    for (const pair of pairs) {
      const form = pair.form;
      if (!form || observed.has(form)) continue;
      observed.add(form);
      form.addEventListener("submit", () => {
        const data = collectCredentialsForPair(pair);
        if (!data || !data.password) return;
        try {
          safeSendMessage({ type: "PENDING_SAVE", data });
        } catch {}
      });
    }
  };
  scan();
  const mo = new MutationObserver(() => {
    clearTimeout((mo as unknown as {_t?: ReturnType<typeof setTimeout>;})._t);
    (mo as unknown as {_t?: ReturnType<typeof setTimeout>;})._t = setTimeout(scan, 800);
  });
  try {
    mo.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true
    });
  } catch {}
}
















const overlayOpenRef: {value: boolean;} = { value: false };




function computeIframeFieldConfidence(
input: HTMLInputElement)
: number | undefined {
  try {
    const isPw = (input.type || "").toLowerCase() === "password";
    const pairs = enumerateLoginPairs();
    const pair: LoginPair =
    pairs.find(
      (p) => p.usernameInput === input || p.passwordInput === input
    ) || {
      usernameInput: isPw ? null : input,
      passwordInput: isPw ? input : null,
      form: input.closest("form") as HTMLFormElement | null,
      score: 50
    };
    const ac = (pair.usernameInput?.autocomplete || "").toLowerCase();
    const ctx: ScoringContext = {
      pageContext: getCachedPageContext(),
      formContext: analyzeFormContext(pair.form),
      totalPairs: pairs.length,
      hasPassword: pair.passwordInput != null || isPw,
      usernameByAutocomplete: ac === "username" || ac === "email",
      proximityScore: 0
    };
    const proximityPass = pair.usernameInput && pair.passwordInput ? 1 : 3;
    return computeConfidence(pair, proximityPass, ctx).score;
  } catch (e) {
    logger.warn("[VK] iframe confidence computation failed:", e);
    return undefined;
  }
}






export function notifyIframeFieldFocused(
input: HTMLInputElement,
kind: "card" | "login" | "totp")
: void {
  try {










    // The top-frame picker blurs the child document. Preserve the site target
    // before crossing that focus boundary instead of rereading activeElement.
    if (kind === "login" && isLoginField(input)) setActiveLoginAnchor(input);
    const fieldRect = captureFieldRect(input);
    if (typeof console !== "undefined") {
      const fr = fieldRect ?
      `t=${fieldRect.top.toFixed(0)} l=${fieldRect.left.toFixed(0)} w=${fieldRect.width.toFixed(0)} h=${fieldRect.height.toFixed(0)}` :
      "null";
      logger.debug(
        `[VK-DEBUG] iframe field rect captured kind=${kind} ${fr}`
      );
    }
    if (kind === "card") {
      safeSendMessage({
        type: "IFRAME_CARD_FIELD_FOCUSED",
        fieldType: detectCardField(input) || "number",
        fieldRect
      });
    } else {
      const type = (input.type || "").toLowerCase();
      const confidence =
      kind === "login" ? computeIframeFieldConfidence(input) : undefined;
      safeSendMessage({
        type: "IFRAME_LOGIN_FIELD_FOCUSED",
        fieldKind: kind,
        fieldType: type,
        fieldName: input.name || input.id || "",
        frameUrl: window.location.href,
        frameName: window.name || "",
        fieldRect,
        confidence
      });
    }



    overlayOpenRef.value = true;
  } catch {

  }
}

















export function setupIframeFieldDetection(): void {

  if (_iframeFieldDetectionInstalled) return;
  _iframeFieldDetectionInstalled = true;

  let isTopFrame = true;
  try {
    isTopFrame = window.self === window.top;
  } catch {

    isTopFrame = false;
  }
  if (isTopFrame) return;



  try {
    setupIframeProactiveScan();
  } catch (err) {
    logger.error("[VK] iframe proactive scan failed:", err);
  }
  try {
    setupClusterResponder();
  } catch (err) {
    logger.error("[VK] iframe cluster responder failed:", err);
  }
  try {
    setupIframeSubmitCapture();
  } catch (err) {
    logger.error("[VK] iframe submit capture failed:", err);
  }
















  let userInteracted = false;












  const sendDismiss = () => {
    if (!overlayOpenRef.value) return;
    overlayOpenRef.value = false;



    userInteracted = false;
    try {
      safeSendMessage({ type: "IFRAME_USER_DISMISS" });
    } catch {

    }
  };
  const onUserGestureAfterOverlay = (e: Event) => {
    const t = e.target as Node | null;



    if (!t) return;




    const tag = (t as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {






      return;
    }
    sendDismiss();
  };
  const markUserInteracted = () => {
    userInteracted = true;
  };


  const userGestureEvents: Array<keyof DocumentEventMap> = [
  "mousedown",
  "pointerdown",
  "keydown",
  "touchstart"];

  for (const evt of userGestureEvents) {
    document.addEventListener(evt, markUserInteracted, {
      capture: true,
      passive: true
    });




    document.addEventListener(evt, onUserGestureAfterOverlay, {
      capture: true,
      passive: true
    });
  }




  const onScrollOrWheel = () => {
    if (!overlayOpenRef.value) return;
    sendDismiss();
  };
  window.addEventListener("scroll", onScrollOrWheel, {
    capture: true,
    passive: true
  });
  window.addEventListener("wheel", onScrollOrWheel, {
    capture: true,
    passive: true
  });




  const onFocusInDismiss = (e: Event) => {
    if (!overlayOpenRef.value) return;
    const t = e.target as HTMLElement | null;
    if (!t) return;
    const tag = t.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    sendDismiss();
  };
  document.addEventListener("focusin", onFocusInDismiss, {
    capture: true,
    passive: true
  });

  document.addEventListener(
    "focusin",
    (event) => {
      const target = event.target as HTMLInputElement | null;
      if (!target || target.tagName !== "INPUT") return;






      if (!userInteracted) return;















      try {
        const r = target.getBoundingClientRect();
        if (!r || r.width === 0 && r.height === 0) return;
      } catch {
        return;
      }

      if (isCardField(target)) {
        notifyIframeFieldFocused(target, "card");
        return;
      }

      if (isTotpField(target)) {
        notifyIframeFieldFocused(target, "totp");
        return;
      }

      if (isIframeLoginField(target)) {
        notifyIframeFieldFocused(target, "login");
        return;
      }



      if (detectIdentityField(target)) {
        notifyIframeFieldFocused(target, "login");
      }
    },
    true
  );
}