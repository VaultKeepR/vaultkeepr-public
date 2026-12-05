






















import { setupMessageListener, simulateUserFill } from "./fill-handler";
import { checkMultiStepPage } from "./multi-step-controller";
import { fillForm, fillHiddenField } from "./fill-handler";
import {
  initializeContentScript,
  installMutationObserver,
  setupManualCredentialTracking,
  reofferPendingSave } from
"./autosave-observer";
import { setupWebAuthnBridge } from "./webauthn-content";
import { showPhishingWarning } from "./phishing-warning";




import {
  triggerTosAnalysis,
  showCardOverlay,
  showLockedOverlay,
  showSignupOverlay,
  showChangePasswordOverlay,
  showIdentityOverlay,
  onLoginFieldInteraction } from
"./overlays-v2/shims/legacy";
import { isCardField, findIframeCardTarget } from "./card-detect";
import { getActiveLoginAnchor, setActiveLoginAnchor, isVaultKeeperUiEvent } from "./utils";
import { computeOverlayConfidence } from "./field-confidence";
import { getAutocompleteTokens } from "./autofill/field-qualifiers";
import { closestDeep } from "./dom-query";
import { installFieldCapture } from "./field-capture";
import { exposeV3DebugToDevTools, installDebugBridge } from "./v3/detection/debug-hook";
import { isTrulyVisible, isLoginField, detectFormIntent, findLoginPairForAnchor, enumerateLoginPairs, type LoginPair } from "./login-detect";
import { computeConfidence, getCachedPageContext, type ScoringContext } from "./scoring-engine";
import { analyzeFormContext } from "./form-context";
import {
  isIdentityFormField,
  hasIdentityForm,
  hasIdentityGroup } from
"./identity-detect";
import { initOverlays, overlayManager } from "./overlays-v2";
import { setupIframeFieldDetection } from "./iframe-detector";
import { requestAndFillTotp } from "./totp-fill-handler";
import { findTotpInput } from "./totp-detector";
import { fillIdentityForm } from "./identity-fill";
import { isIgnorableFrame } from "./v3/detection/visibility";
import { withMaxExecutionTime } from "./v3/detection/fathom";
import { safeSendMessage } from "./v3/messaging/context-guard";
import { initInlineIcons } from "./v3/inline-icon";
import { setupFormManager } from "./v3/detection/form-manager";
import { applyRulesForCurrentHostname } from "./v3/detection/website-rules";
import {
  installEditorAutosave,
  setEditorCaptureSink,
  looksLikeCredential } from
"./v3/detection/editor-autosave";
import { cleanupStaleVaultKeepRDom } from "./v3/stale-dom-cleanup";
import { logger } from "@vaultkeepr/logger";
import {
  validateBundledManifest,
  logManifestWarnings } from
"./v3/manifest-validation";


let isTopFrame = true;
try {
  isTopFrame = window.self === window.top;
} catch {
  isTopFrame = false;
}






if (typeof document !== "undefined") {
  try {
    cleanupStaleVaultKeepRDom();
  } catch (err) {
    if (typeof console !== "undefined") {
      logger.error("[VaultKeepR] stale DOM cleanup failed:", err);
    }
  }
}





logManifestWarnings(validateBundledManifest());







if (typeof chrome === "undefined" || !chrome.runtime?.id) {

  try {
    initOverlays();
  } catch (err) {
    logger.error("[VaultKeepR] initOverlays() failed:", err);
  }

  if (typeof window !== "undefined") {
    (window as any).__vk_fill = (opts: any) => fillForm(opts);
  }
} else {

  setupMessageListener();









  try {
    initOverlays();
  } catch (err) {
    logger.error("[VaultKeepR] initOverlays() failed:", err);
  }



















  try {
    setupIframeFieldDetection();
  } catch (err) {
    logger.error("[VaultKeepR] setupIframeFieldDetection() failed:", err);
  }





  if (process.env.NODE_ENV !== "production") {
    try {
      exposeV3DebugToDevTools();
      installDebugBridge();
    } catch (err) {
      logger.error("[VaultKeepR] debug bridge install failed:", err);
    }
  }





  try {
    applyRulesForCurrentHostname(document).catch((err) => {
      logger.error("[VaultKeepR] iframe website rules apply failed:", err);
    });
  } catch (err) {
    logger.error("[VaultKeepR] iframe website rules apply failed:", err);
  }






  setEditorCaptureSink((capture) => {
    if (looksLikeCredential(capture.text)) {




      if (typeof console !== "undefined") {
        logger.info(
          "[VaultKeepR] editor autosave: credential-like text detected",
          {
            trigger: capture.trigger,
            length: capture.text.length
          }
        );
      }
    }
  });
  installEditorAutosave();


  if (isTopFrame) {




    setupWebAuthnBridge();






    if (!isIgnorableFrame()) {


      let _heavyInitialized = false;
      let _deferTimer: ReturnType<typeof setTimeout> | null = null;
      const DEFER_TIMEOUT_MS = 5000;





      function ensureHeavyInit() {
        if (_heavyInitialized) return;
        _heavyInitialized = true;
        if (_deferTimer) {
          clearTimeout(_deferTimer);
          _deferTimer = null;
        }

        try {
          initOverlays();
        } catch (err) {
          logger.error("[VaultKeepR] initOverlays() failed:", err);
        }
try {
          initializeContentScript();
        } catch (err) {
          logger.error("[VaultKeepR] initializeContentScript() failed:", err);
        }
        try {
          setupManualCredentialTracking();
        } catch (err) {
          logger.error("[VaultKeepR] setupManualCredentialTracking() failed:", err);
        }

        if (process.env.NODE_ENV !== "production") {
          installFieldCapture();
        }




        applyRulesForCurrentHostname(document).catch((err) => {
          logger.error("[VaultKeepR] website rules apply failed:", err);
        });





        setupFormManager({
          detect: () => {

            try {
              checkMultiStepPage();
            } catch {}
          },
          throttleMs: 250,
          cancelWindowMs: 150,
          maxDetectionTimeMs: 250
        });




        const runObserver = () => {
          try {
            installMutationObserver();
          } catch (err) {
            logger.error("[VaultKeepR] installMutationObserver() failed:", err);
          }
        };
        if (typeof (window as any).requestIdleCallback === "function") {
          (window as any).requestIdleCallback(runObserver, { timeout: 1500 });
        } else {
          setTimeout(runObserver, 100);
        }




        try {
          setupManualCredentialTracking();
        } catch (err) {
          logger.error(
            "[VaultKeepR] setupManualCredentialTracking() failed:",
            err
          );
        }
      }








      if (document.readyState === "complete" || document.readyState === "interactive") {
        scheduleTosScans();
      } else {
        window.addEventListener("DOMContentLoaded", scheduleTosScans, {
          once: true
        });
      }


      function buildFallbackLoginPair(field: HTMLInputElement): LoginPair {
        const isPw = (field.type || "").toLowerCase() === "password";
        return {
          usernameInput: isPw ? null : field,
          passwordInput: isPw ? field : null,
          form: closestDeep(field, "form") as HTMLFormElement | null,
          score: 50
        };
      }






      // The one-shot focus listener is only disarmed once an overlay was
      // actually opened (login / signup / identity / change-password).
      // A card field must NOT disarm it: on a checkout + signup page, the
      // first click in the card field used to kill the login detection for
      // the rest of the page lifetime.
      let firstLoginFocusDisarmed = false;
      function disarmFirstLoginFocus() {
        if (firstLoginFocusDisarmed) return;
        firstLoginFocusDisarmed = true;
        document.removeEventListener("focusin", onFirstLoginFocus, true);
      }

      function onFirstLoginFocus(e: Event) {



        if (isVaultKeeperUiEvent(e)) return;
        const path = e.composedPath();
        const t = path.find((el): el is HTMLInputElement =>
        el instanceof HTMLInputElement || el instanceof HTMLSelectElement
        ) || e.target as HTMLInputElement;
        if (!t || t.tagName !== "INPUT") return;



























        if (t.ownerDocument && t.ownerDocument !== document) {
          return;
        }

        const type = (t.type || "").toLowerCase();






        if (type === "tel" || type === "number") {
          if (isCardField(t)) {
            // A card field must not disarm the login detection (checkout +
            // signup page): the listener stays attached and the event-level
            // flag keeps this handling idempotent.
            setActiveLoginAnchor(t);
            ensureHeavyInit();
            (
            e as Event & {__vkFirstFocusHandled?: boolean;}).
            __vkFirstFocusHandled = true;




            safeSendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
              if (chrome.runtime.lastError) {
                showLockedOverlay();
                return;
              }
              const data =
              res && typeof res === "object" && "entries" in res ?
              res as { entries: unknown[]; locked?: boolean } :
              { entries: Array.isArray(res) ? res : [], locked: false };
              if (data.locked) {
                showLockedOverlay();
                return;
              }
              showCardOverlay(Array.isArray(data.entries) ? data.entries : []);
            });
            return;
          }
        }





        if (type === "text") {
          if (isCardField(t)) {
            // Same as above: a card field keeps the login detection armed.
            setActiveLoginAnchor(t);
            ensureHeavyInit();
            (
            e as Event & {__vkFirstFocusHandled?: boolean;}).
            __vkFirstFocusHandled = true;
            safeSendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
              if (chrome.runtime.lastError) {
                showLockedOverlay();
                return;
              }
              const data =
              res && typeof res === "object" && "entries" in res ?
              res as { entries: unknown[]; locked?: boolean } :
              { entries: Array.isArray(res) ? res : [], locked: false };
              if (data.locked) {
                showLockedOverlay();
                return;
              }
              showCardOverlay(Array.isArray(data.entries) ? data.entries : []);
            });
            return;
          }
        }






        if (
        isIdentityFormField(t) &&
        withMaxExecutionTime(
          (shouldAbort) => hasIdentityGroup(t, shouldAbort),
          { maxTimeMs: 50, hardKillMs: 120, fallback: false }
        ) &&
        !isLoginField(t))
        {
          // An identity overlay is actually opened here: the one-shot listener
          // can be disarmed.
          disarmFirstLoginFocus();
          setActiveLoginAnchor(t);
          ensureHeavyInit();
          (
          e as Event & {__vkFirstFocusHandled?: boolean;}).
          __vkFirstFocusHandled = true;
          try {
            (window as unknown as {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled = true;
            queueMicrotask(() => { (window as unknown as {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled = false; });
          } catch {

          }
          safeSendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
            if (chrome.runtime.lastError) {
              showLockedOverlay();
              return;
            }
            const data =
            res && typeof res === "object" && "entries" in res ?
            res as { entries: unknown[]; locked?: boolean } :
            { entries: Array.isArray(res) ? res : [], locked: false };
            if (data.locked) {
              showLockedOverlay();
              return;
            }
            showIdentityOverlay(Array.isArray(data.entries) ? data.entries : []);
          });
          return;
        }

        if (!["password", "email", "text", "tel"].includes(type)) return;

        const visible = isTrulyVisible(t);
        const ac = getAutocompleteTokens(t).join(" ");
        const nameId = `${t.name || ""} ${t.id || ""}`.toLowerCase();

        const isLogin = isLoginField(t);

        logger.debug("[VK-DEBUG] onFirstLoginFocus", {
          type,
          ac,
          nameId,
          isLogin,
          visible,
          rect: t.getBoundingClientRect()
        });

        if (isLogin && visible) {
          // A login/signup/change-password overlay is triggered from here:
          // the one-shot listener can be disarmed.
          disarmFirstLoginFocus();
          setActiveLoginAnchor(t);
          ensureHeavyInit();



          (e as Event & {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled =
          true;






          try {
            (window as unknown as {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled = true;
            queueMicrotask(() => { (window as unknown as {__vkFirstFocusHandled?: boolean;}).__vkFirstFocusHandled = false; });
          } catch {

          }
          logger.debug("[VK-DEBUG] first login focus -> onLoginFieldInteraction");

























          try {







            const scope = (closestDeep(t, "form") || undefined) as HTMLFormElement | undefined;
            const intent = detectFormIntent(scope);
            if (intent === "signup") {
              showSignupOverlay(t);
              return;
            }
            if (intent === "changePassword") {
              showChangePasswordOverlay(t);
              return;
            }
          } catch (err) {
            logger.error("[VK] onFirstLoginFocus intent dispatch failed:", err);
          }
          try {
            const confidence = computeOverlayConfidence(t);
            logger.debug(
              "[VK-DEBUG] first login focus confidence",
              confidence
            );
            onLoginFieldInteraction(
            undefined,
            undefined,
            undefined,
            undefined,
            false,
            null,
            confidence);
          } catch (err) {
            logger.error("[VK] overlay confidence computation failed:", err);
            onLoginFieldInteraction(undefined);
          }
        }
      }
      document.addEventListener("focusin", onFirstLoginFocus, true);

      try {
        initInlineIcons();
      } catch (err) {
        logger.error("[VK] inline icons init failed:", err);
      }


      document.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "L" || e.key === "l")) {
          e.preventDefault();
          try {
            ensureHeavyInit();
            onLoginFieldInteraction(undefined, window.location.href, null, getActiveLoginAnchor(), true, undefined, 100, true);
          } catch (err) {
            logger.error("[VK] hotkey open overlay failed:", err);
          }
        }
      });


      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {

        if (
        message?.type === "FILL" ||
        message?.type === "COLLECT_CREDENTIALS" ||
        message?.type === "FILL_IDENTITY" ||
        message?.type === "FILL_CARD" ||
        message?.type === "GET_TOTP_FOR_SITE" ||
        message?.type === "GET_TOTPS_FOR_SITE" ||
        message?.type === "VK_PHISHING_WARNING" ||
        message?.type === "VK_OPEN_GENERATE" ||
        message?.type === "FILL_LOGIN_FRAME" ||
        message?.type === "FILL_TOTP_FRAME" ||
        message?.type === "CLOSE_LOGIN_OVERLAY")
        {
          ensureHeavyInit();
        }



















        if (message?.type === "CLOSE_LOGIN_OVERLAY") {
          logger.debug(
            "[VK] CLOSE_LOGIN_OVERLAY received, closing login + card overlays"
          );
          try {
            overlayManager.close("login");
            overlayManager.close("card");
            overlayManager.close("identity");
          } catch (err) {
            logger.error("[VK] overlayManager.close(login/card) failed:", err);
          }
        }




        if (message?.type === "VK_OPEN_GENERATE") {
          try {


            overlayManager.open("generate", {
              props: { anchor: null, mode: "centered" }
            });
          } catch (err) {
            logger.error("[VaultKeepR] overlayManager.open(generate) failed:", err);
          }
        }








        if (message?.type === "GET_TOTPS_FOR_SITE" && message.url) {
          safeSendMessage(
            { type: "GET_TOTPS_FOR_SITE", url: message.url, entryId: message.entryId, username: message.username },
            (res) => {
              if (chrome.runtime.lastError || !res) {
                sendResponse?.({ entries: [] });
                return;
              }
              sendResponse?.(res);
            }
          );
          return true;
        }


        if (message?.type === "VK_PHISHING_WARNING" && message.data) {

          (async () => {
            let siteHost = "";
            try {
              if (typeof location !== "undefined") siteHost = location.hostname;
            } catch {}
            try {
              const r = await chrome.storage.local.get("vkTrustedSites");
              const list: string[] = Array.isArray(r?.vkTrustedSites) ?
              r.vkTrustedSites as string[] :
              [];
              if (list.includes(siteHost)) return;
            } catch {

            }
            showPhishingWarning(message.data, message.locale);
          })();
        }
        if (message?.type === "SHOW_CARD_OVERLAY") {
          ensureHeavyInit();
          if (message.locked) {
            showLockedOverlay();
          } else {

            const iframes = document.querySelectorAll("iframe");
            let anchor: HTMLElement | null = null;
            let anchorFromFrameUrl = false;




            if (message.frameUrl) {
              const frameUrl = message.frameUrl.toLowerCase();
              for (const iframe of iframes) {
                const src = (iframe.src || "").toLowerCase();
                if (
                src && (
                src === frameUrl ||
                frameUrl.includes(src) ||
                src.includes(frameUrl)))
                {
                  anchor = iframe;
                  anchorFromFrameUrl = true;
                  break;
                }
              }
            }

            if (!anchor) {
              const fieldType = message.fieldType || "number";
              for (const iframe of iframes) {
                const combined =
                `${iframe.src || ""} ${iframe.name || ""} ${iframe.title || ""} ${iframe.getAttribute("aria-label") || ""}`.toLowerCase();
                if (
                fieldType === "number" &&
                /card.?number|cardnum/i.test(combined))
                {
                  anchor = iframe;
                  break;
                }
                if (
                (fieldType === "expiry" ||
                fieldType === "expiryMonth" ||
                fieldType === "expiryYear") &&
                /expir/i.test(combined))
                {
                  anchor = iframe;
                  break;
                }
                if (fieldType === "cvv" && /cvv|cvc|csc|secur/i.test(combined)) {
                  anchor = iframe;
                  break;
                }
              }
            }

            if (!anchor) {
              for (const iframe of iframes) {
                const src = (iframe.src || "").toLowerCase();
                if (
                /checkout\.com|stripe\.com|braintree|adyen|payment|pay\.amazon|amazon.*pay/i.test(src))
                {
                  anchor = iframe;
                  break;
                }
              }
            }

















            if (anchor) {
              setActiveLoginAnchor(anchor);




              let fieldRectForOverlay: {
                top: number;
                left: number;
                width: number;
                height: number;
              } | null = null;
              if (message.fieldRect && anchorFromFrameUrl) {
                try {
                  const iframeRect = anchor.getBoundingClientRect();
                  if (iframeRect.width > 0 || iframeRect.height > 0) {
                    fieldRectForOverlay = {
                      top: message.fieldRect.top,
                      left: message.fieldRect.left,
                      width: message.fieldRect.width,
                      height: message.fieldRect.height
                    };
                  }
                } catch {

                }
              }
              showCardOverlay(
                Array.isArray(message.entries) ? message.entries : [],
                message.fieldType,
                anchor,
                false,
                fieldRectForOverlay
              );
            } else {




              if (typeof console !== "undefined") {
                logger.warn(
                  "[VK] card overlay: no payment iframe anchor found, skipping",
                  { fieldType: message.fieldType, frameUrl: message.frameUrl }
                );
              }
            }
          }
        }

        if (message?.type === "SHOW_LOGIN_OVERLAY_FROM_IFRAME") {
          ensureHeavyInit();
          if (message.locked) {
            showLockedOverlay();
          } else {
            const iframes = document.querySelectorAll("iframe");
            let anchor: HTMLElement | null = null;



            if (message.frameUrl) {
              const frameUrl = message.frameUrl.toLowerCase();
              for (const iframe of iframes) {
                const src = (iframe.src || "").toLowerCase();
                if (src === frameUrl || src && frameUrl.startsWith(src)) {
                  anchor = iframe;
                  break;
                }
              }
            }

            if (!anchor && message.frameName) {
              const frameName = String(message.frameName).toLowerCase();
              for (const iframe of iframes) {
                const name = (iframe.name || "").toLowerCase();
                if (name && name === frameName) {
                  anchor = iframe;
                  break;
                }
              }
            }

            if (!anchor) {
              for (const iframe of iframes) {
                const src = (iframe.src || "").toLowerCase();
                if (
                /auth0\.com|okta\.com|login\.microsoftonline|accounts\.google|cognito|firebase/i.test(
                  src
                ))
                {
                  anchor = iframe;
                  break;
                }
              }
            }

            if (!anchor) {
              for (const iframe of iframes) {
                const src = (iframe.src || "").toLowerCase();
                if (
                /(login|auth|signin|sso|authenticate|connexion|session)/i.test(
                  src
                ))
                {
                  anchor = iframe;
                  break;
                }
              }
            }

            if (!anchor) {
              for (const iframe of iframes) {
                const rect = iframe.getBoundingClientRect();
                if (
                rect.width > 50 &&
                rect.height > 20 &&
                rect.top < window.innerHeight)
                {
                  anchor = iframe;
                  break;
                }
              }
            }














            let fieldRectForOverlay: {
              top: number;
              left: number;
              width: number;
              height: number;
            } | null = null;
            if (anchor && message.fieldRect) {
              try {
                const iframeRect = anchor.getBoundingClientRect();
                if (iframeRect.width > 0 || iframeRect.height > 0) {
                  fieldRectForOverlay = {
                    top: message.fieldRect.top,
                    left: message.fieldRect.left,
                    width: message.fieldRect.width,
                    height: message.fieldRect.height
                  };
                  if (typeof console !== "undefined") {
                    const ilr = message.fieldRect;
                    const f = fieldRectForOverlay;
                    logger.debug(
                      `[VK-DEBUG] iframe field rect forwarded (in iframe coords) ` +
                      `iframe.t=${iframeRect.top.toFixed(0)} iframe.l=${iframeRect.left.toFixed(0)} ` +
                      `field.t=${ilr.top.toFixed(0)} field.l=${ilr.left.toFixed(0)} ` +
                      `w=${f.width.toFixed(0)} h=${f.height.toFixed(0)} ` +
                      `(usePosition will add iframe.t to translate to top-frame coords)`
                    );
                  }
                }
              } catch {



              }
            }

            if (anchor) setActiveLoginAnchor(anchor);
            if (message.fieldKind === "totp") {
              ensureHeavyInit();
              void requestAndFillTotp({
                target: null,
                fieldRect: fieldRectForOverlay,
                sourceFrameId: message.sourceFrameId ?? null
              });
              return;
            }





            const existingLogin = overlayManager.get("login");
            if (
            existingLogin &&
            existingLogin.sourceFrameId != null &&
            message.sourceFrameId != null &&
            existingLogin.sourceFrameId !== message.sourceFrameId)
            {
              logger.debug(
                "[VK] Cross-frame collision: closing login overlay from frame",
                existingLogin.sourceFrameId,
                "to open frame",
                message.sourceFrameId
              );
              overlayManager.close("login");
            }
            onLoginFieldInteraction(
              undefined,
              message.frameUrl || undefined,
              message.sourceFrameId ?? null,
              anchor,
              false,
              fieldRectForOverlay,
              typeof message.confidence === "number" ?
              message.confidence :
              undefined
            );
          }
        }
        if (message?.type === "SLM_PROGRESS" && message.progress) {
          const logger = document.getElementById("debug-log");
          if (logger) {




            const line = document.createElement("div");
            line.textContent = `[SLM Progress] ${message.progress}`;
            logger.appendChild(line);
            logger.scrollTop = logger.scrollHeight;
          }
        }
      });


      function scheduleTosScans() {




        triggerTosAnalysis();


        setTimeout(triggerTosAnalysis, 2000);
        setTimeout(triggerTosAnalysis, 6000);
        window.addEventListener(
          "load",
          () => setTimeout(triggerTosAnalysis, 1000),
          { once: true }
        );
      }




      if (document.readyState === "loading") {
        document.addEventListener(
          "DOMContentLoaded",
          () => {
            _deferTimer = setTimeout(ensureHeavyInit, DEFER_TIMEOUT_MS);
          },
          { once: true }
        );
      } else {
        _deferTimer = setTimeout(ensureHeavyInit, DEFER_TIMEOUT_MS);
      }


      try {
        setTimeout(() => reofferPendingSave(), 600);
      } catch (err) {
        logger.error("[VaultKeepR] reofferPendingSave() failed:", err);
      }





    }
  } else {




    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {



      if (message?.type === "FILL_IDENTITY_FRAME" && message.identity) {
        fillIdentityForm(message.identity as Parameters<typeof fillIdentityForm>[0]).
        then((filled) => sendResponse({ success: true, filled })).
        catch(() => sendResponse({ success: false, filled: false }));
        return true;
      }

      if (
      message?.type === "FILL_IFRAME_FIELD" &&
      message.value !== undefined)
      {
        const targetType = message.fieldType || "text";
        const targetName = message.fieldName || "";
        const field = findIframeCardTarget(targetType, targetName);

        if (field) {

          // A year field accepts both the 2-digit and the 4-digit form
          // ("28" / "2028"): try the payload value first, then the alternate
          // form (a select of 4-digit years never matches "28").
          const candidates = targetType === "cc-exp-year" ?
          (typeof message.value === "string" && message.value.length === 2 ?
            [message.value, "20" + message.value] :
            typeof message.value === "string" && message.value.length === 4 ?
            [message.value, message.value.slice(2)] :
            [message.value]) :
          [message.value];

          (async () => {
            let filled = false;
            for (const candidate of candidates) {
              try {
                const result = await simulateUserFill(field, candidate);
                if (result?.ok) {
                  filled = true;
                  break;
                }
              } catch {}
            }
            sendResponse({ filled });
          })();
        } else {
          sendResponse({ filled: false });
        }
        return true;
      }
    });
  }
}