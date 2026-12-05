







import { isIframeOriginAllowed, urlMatchesEntry } from "../utils.js";
import { getVaultEntries } from "../storage.js";
import { buildCardFieldEntries } from "./card-field-entries.js";
import { logger } from "@vaultkeepr/logger";

/**
 * Normalize a card payload into the shape the content scripts expect
 * (CardData: fullNumber / expiry / cvv / cardholderName / brand), so both the
 * current payload and the legacy one (number / holder) fill the same fields.
 */
export function normalizeCardPayload(card) {
  const entries = buildCardFieldEntries(card);
  const byType = {};
  for (const entry of entries) {
    if (!(entry.fieldType in byType)) byType[entry.fieldType] = entry.value;
  }
  return {
    fullNumber: byType["cc-number"] || "",
    expiry: byType["cc-exp"] || "",
    expiryMonth: byType["cc-exp-month"] || "",
    expiryYear: byType["cc-exp-year"] || "",
    cvv: byType["cc-csc"] || "",
    cardholderName: byType["cc-name"] || "",
    brand: byType["cc-type"] || ""
  };
}















async function resolveFrameUrl(tabId, frameId) {
  if (tabId == null || frameId == null || frameId <= 0) return null;
  try {
    const info = await chrome.webNavigation.getFrame({ tabId, frameId });
    return info?.url || null;
  } catch (e) {
    logger.debug("[VK-bg] resolveFrameUrl failed:", e?.message);
    return null;
  }
}










function isFillTargetAllowed(frameUrl, entryUrl) {
  if (!isIframeOriginAllowed(frameUrl)) return false;
  if (entryUrl && !urlMatchesEntry(entryUrl, frameUrl)) return false;
  return true;
}





export function registerAutofillHandlers(dispatch) {

  dispatch.set("IFRAME_CARD_FIELDS_DETECTED", (message, sender, sendResponse) => {
    logger.debug("[VK-bg] IFRAME_CARD_FIELDS_DETECTED (no-op ack)", {
      fieldTypes: message?.fieldTypes
    });
    sendResponse({ ok: true });
    return false;
  });

  dispatch.set("FILL_CARD", (message, sender, sendResponse) => {
    const tabId = sender?.tab?.id;
    if (tabId) {
      const { card } = message;

      var fieldEntries = buildCardFieldEntries(card);
      var normalizedCard = normalizeCardPayload(card);

      // FILL_CARD carries the card number: only the top frame ever receives it
      // (frameId 0). Payment iframes are targeted one by one below, with the
      // single field they need (FILL_IFRAME_FIELD).
      var TOP_FRAME_ONLY = { frameId: 0 };

      chrome.webNavigation.getAllFrames({ tabId: tabId }, function (frames) {
        if (chrome.runtime.lastError || !frames) {

          chrome.tabs.
          sendMessage(tabId, { type: "FILL_CARD", card: normalizedCard }, TOP_FRAME_ONLY).
          catch(function (err) { logger.warn("[VK-bg] FILL_CARD not delivered to the page:", err && err.message); });
          return;
        }
        var paymentFrames = frames.filter(function (f) {
          if (f.frameId === 0) return false;
          var url = (f.url || "").toLowerCase();
          return /stripe\.com|checkout\.com|braintree|adyen|payment|pay\.amazon|amazon.*pay/i.test(url);
        });
        if (paymentFrames.length === 0) {

          chrome.tabs.
          sendMessage(tabId, { type: "FILL_CARD", card: normalizedCard }, TOP_FRAME_ONLY).
          catch(function (err) { logger.warn("[VK-bg] FILL_CARD not delivered to the page:", err && err.message); });
          return;
        }



        for (var fi = 0; fi < paymentFrames.length; fi++) {
          var frame = paymentFrames[fi];
          for (var ei = 0; ei < fieldEntries.length; ei++) {
            var entry = fieldEntries[ei];
            chrome.tabs.
            sendMessage(
              tabId,
              {
                type: "FILL_IFRAME_FIELD",
                fieldType: entry.fieldType,
                fieldName: entry.fieldName,
                value: entry.value
              },
              { frameId: frame.frameId }
            ).
            catch(function (err) { logger.debug("[VK-bg] frame fill not delivered:", err && err.message); });
          }
        }

        chrome.tabs.
        sendMessage(tabId, { type: "FILL_CARD", card: normalizedCard }, TOP_FRAME_ONLY).
        catch(function (err) { logger.warn("[VK-bg] FILL_CARD not delivered to the page:", err && err.message); });
      });
    }
    sendResponse({ ok: true });
    return false;
  });


  dispatch.set("IFRAME_CARD_FIELD_FOCUSED", (message, sender, sendResponse) => {
    const tabId = sender?.tab?.id;
    const frameId = sender?.frameId;
    if (tabId) {
      (async () => {
        let frameUrl = null;
        if (frameId != null && frameId > 0) {
          try {
            const frameInfo = await chrome.webNavigation.getFrame({
              tabId,
              frameId
            });
            frameUrl = frameInfo?.url || null;
          } catch {}
        }
        const effectiveUrl = frameUrl || sender?.url || "";
        if (!isIframeOriginAllowed(effectiveUrl)) {
          logger.warn(
            "[VK-bg] IFRAME_CARD_FIELD_FOCUSED blocked: suspicious origin",
            effectiveUrl?.slice(0, 60)
          );
          return;
        }
        const data = await getVaultEntries();
        chrome.tabs.
        sendMessage(tabId, {
          type: "SHOW_CARD_OVERLAY",
          entries: data.entries || [],
          locked: data.locked || false,
          fieldType: message.fieldType || "number",
          frameUrl,






          fieldRect: message.fieldRect || null
        }).
        catch(() => {});
      })();
    }
    sendResponse({ ok: true });
    return false;
  });


  dispatch.set("IFRAME_USER_DISMISS", (message, sender, sendResponse) => {
    const tabId = sender?.tab?.id;
    logger.debug(
      "[VK-bg] IFRAME_USER_DISMISS received, forwarding CLOSE_LOGIN_OVERLAY to tab",
      tabId
    );
    if (tabId) {
      chrome.tabs.
      sendMessage(tabId, { type: "CLOSE_LOGIN_OVERLAY" }).
      catch(() => {});
    }
    sendResponse({ ok: true });
    return false;
  });


  dispatch.set("IFRAME_LOGIN_FIELD_FOCUSED", (message, sender, sendResponse) => {
    const tabId = sender?.tab?.id;
    const frameId = sender?.frameId;
    if (tabId) {
      (async () => {
        let frameUrl = null;
        if (frameId != null && frameId > 0) {
          try {
            const frameInfo = await chrome.webNavigation.getFrame({
              tabId,
              frameId
            });
            frameUrl = frameInfo?.url || null;
          } catch {}
        }
        const effectiveUrl =
        frameUrl || message.frameUrl || sender?.url || "";
        if (!isIframeOriginAllowed(effectiveUrl)) {
          logger.warn(
            "[VK-bg] IFRAME_LOGIN_FIELD_FOCUSED blocked: suspicious origin",
            effectiveUrl?.slice(0, 60)
          );
          return;
        }
        const data = await getVaultEntries();
        chrome.tabs.
        sendMessage(tabId, {
          type: "SHOW_LOGIN_OVERLAY_FROM_IFRAME",
          entries: data.entries || [],
          locked: data.locked || false,
          fieldType: message.fieldType || "text",
          fieldKind: message.fieldKind || "login",
          fieldName: message.fieldName || "",
          frameUrl: frameUrl || message.frameUrl || null,
          frameName: message.frameName || "",
          sourceFrameId: frameId,
          confidence: typeof message.confidence === "number" && Number.isFinite(message.confidence) ? Math.max(0, Math.min(100, message.confidence)) : 0,
          fieldRect: message.fieldRect || null
        }, { frameId: 0 }).
        catch(() => {});
      })();
    }
    sendResponse({ ok: true });
    return false;
  });


  dispatch.set("FILL_LOGIN_FRAME", (message, sender, sendResponse) => {
    const tabId = sender?.tab?.id;
    const targetFrameId = message.sourceFrameId;
    if (
    tabId &&
    targetFrameId != null &&
    typeof targetFrameId === "number" &&
    targetFrameId > 0)
    {
      (async () => {


        const frameUrl = await resolveFrameUrl(tabId, targetFrameId);
        if (!isFillTargetAllowed(frameUrl, message.entryUrl)) {
          logger.warn(
            "[VK-bg] FILL_LOGIN_FRAME blocked: target frame origin mismatch",
            frameUrl?.slice(0, 60)
          );
          sendResponse({ success: false, error: "origin-mismatch" });
          return;
        }
        chrome.tabs.
        sendMessage(
          tabId,
          {
            type: "FILL_LOGIN_FRAME",
            username: message.username,
            password: message.password,
            entryUrl: message.entryUrl || frameUrl || null
          },
          { frameId: targetFrameId }
        ).
        then((res) => sendResponse(res || { success: false })).
        catch((err) => {
          logger.warn("[VK-bg] FILL_LOGIN_FRAME failed:", err);
          sendResponse({ success: false });
        });
      })();
      return true;
    }
    sendResponse({ success: false, error: "invalid target frame" });
    return false;
  });


  dispatch.set("FILL_IDENTITY_FRAME", (message, sender, sendResponse) => {
    const tabId = sender?.tab?.id;
    const targetFrameId = message.sourceFrameId;
    if (
    tabId &&
    targetFrameId != null &&
    typeof targetFrameId === "number" &&
    targetFrameId > 0)
    {
      (async () => {


        const frameUrl = await resolveFrameUrl(tabId, targetFrameId);
        if (!isFillTargetAllowed(frameUrl, undefined)) {
          logger.warn(
            "[VK-bg] FILL_IDENTITY_FRAME blocked: target frame disallowed",
            frameUrl?.slice(0, 60)
          );
          sendResponse({ success: false, error: "origin-mismatch" });
          return;
        }
        chrome.tabs.
        sendMessage(
          tabId,
          {
            type: "FILL_IDENTITY_FRAME",
            identity: message.identity
          },
          { frameId: targetFrameId }
        ).
        then((res) => sendResponse(res || { success: false })).
        catch((err) => {
          logger.warn("[VK-bg] FILL_IDENTITY_FRAME failed:", err);
          sendResponse({ success: false });
        });
      })();
      return true;
    }
    sendResponse({ success: false, error: "invalid target frame" });
    return false;
  });


  dispatch.set("FILL_TOTP_FRAME", (message, sender, sendResponse) => {
    const tabId = sender?.tab?.id;
    const targetFrameId = message.sourceFrameId;
    if (
    tabId &&
    targetFrameId != null &&
    typeof targetFrameId === "number" &&
    targetFrameId > 0)
    {
      (async () => {


        const frameUrl = await resolveFrameUrl(tabId, targetFrameId);
        if (!isFillTargetAllowed(frameUrl, undefined)) {
          logger.warn(
            "[VK-bg] FILL_TOTP_FRAME blocked: target frame disallowed",
            frameUrl?.slice(0, 60)
          );
          sendResponse({ success: false, error: "origin-mismatch" });
          return;
        }
        chrome.tabs.
        sendMessage(
          tabId,
          {
            type: "FILL_TOTP_FRAME",
            code: message.code
          },
          { frameId: targetFrameId }
        ).
        then((res) => sendResponse(res || { success: false })).
        catch((err) => {
          logger.warn("[VK-bg] FILL_TOTP_FRAME failed:", err);
          sendResponse({ success: false });
        });
      })();
      return true;
    }
    sendResponse({ success: false, error: "invalid target frame" });
    return false;
  });
}