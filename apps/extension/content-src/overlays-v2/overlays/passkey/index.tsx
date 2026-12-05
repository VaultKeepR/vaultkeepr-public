











import { useEffect, useRef } from "react";
import { logger } from "@vaultkeepr/logger";
import { useOverlayState } from "../../core/useOverlayState";
import { useLocale } from "../../core/useLocale";
import { overlayManager } from "../../core/OverlayManager";
import { useDismissable } from "../../core/useDismissable";
import { theme, accentGradient, focusable } from "../../core/theme";
import { useFloaterStack, floaterStackStyle } from "../../core/useFloaterStack";

export interface PasskeyEntryShort {
  id: string;
  label: string;
  rpId?: string;
  created?: number;
}

export interface PasskeyOverlayProps {

  entries: PasskeyEntryShort[];

  rpId?: string;
}

export function PasskeyOverlay() {
  const { spec } = useOverlayState<PasskeyOverlayProps>("passkey");
  const { t } = useLocale();
  const stack = useFloaterStack();
  const entries = spec?.props.entries ?? [];
  const rpId = spec?.props.rpId ?? "";
  const overlayRef = useRef<HTMLDivElement | null>(null);



  const handleCancel = () => {
    try {
      chrome.runtime.sendMessage({ type: "PASSKEY_CANCEL" }, () => {
        void chrome.runtime.lastError;
      });
    } catch (err) {
      logger.error("[VK] passkey: cancel failed", err);
    }
    overlayManager.close("passkey");
  };

  const handleUse = (entry: PasskeyEntryShort) => {
    try {
      chrome.runtime.sendMessage(
        { type: "PASSKEY_USE", passkeyId: entry.id, rpId },
        () => void chrome.runtime.lastError
      );
    } catch (err) {
      logger.error("[VK] passkey: use failed", err);
    }
    overlayManager.close("passkey");
  };



  useDismissable({
    enabled: true,
    overlayRef,
    anchor: null,
    noAutoClose: true,
    onClose: handleCancel
  });

  useEffect(() => {
    const first = overlayRef.current?.querySelector<HTMLElement>("button");
    const timer = setTimeout(() => first?.focus(), 30);
    return () => clearTimeout(timer);
  }, []);

  if (entries.length === 0) {
    return (
      <div
        ref={overlayRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("contentScript.passkey.empty")}
        className="vk-floater"
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        style={floaterStackStyle(stack, "passkey", { width: 280 })}>
        
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
            {t("contentScript.passkey.title")}
          </div>
          <div style={{ fontSize: 12, opacity: 0.75, marginBottom: 12 }}>
            {t("contentScript.passkey.empty")}
          </div>
          <button className="vk-btn" style={focusable} onClick={handleCancel}>
            {t("common.cancel")}
          </button>
        </div>
      </div>);

  }

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={t("contentScript.passkey.title")}
      className="vk-floater"
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={floaterStackStyle(stack, "passkey", { width: 320 })}>
      
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
          {t("contentScript.passkey.title")}
        </div>
        <div style={{ fontSize: 12, opacity: 0.75, marginBottom: 12 }}>
          {t("contentScript.passkey.subtitle", { 0: rpId || "" })}
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {entries.map((entry) =>
          <li key={entry.id} style={{ marginBottom: 8 }}>
              <button
              className="vk-btn"
              style={{
                ...focusable,
                width: "100%",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}
              onClick={() => handleUse(entry)}>
              
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                  {entry.label}
                </span>
                <span style={{ fontSize: 11, opacity: 0.6 }}>{t("contentScript.passkey.use")}</span>
              </button>
            </li>
          )}
        </ul>
        <button
          className="vk-btn"
          style={{ ...focusable, width: "100%", marginTop: 4, background: accentGradient }}
          onClick={handleCancel}>
          
          {t("common.cancel")}
        </button>
      </div>
    </div>);

}