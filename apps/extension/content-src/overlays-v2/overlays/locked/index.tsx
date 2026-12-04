







import { useRef } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { overlayManager } from "../../core/OverlayManager";
import { useLocale } from "../../core/useLocale";
import { useDismissable } from "../../core/useDismissable";
import { theme } from "../../core/theme";
import { useFloaterStack, floaterStackStyle } from "../../core/useFloaterStack";

export function LockedOverlay() {
  const { spec } = useOverlayState("locked");
  const { t } = useLocale();
  const stack = useFloaterStack();
  const overlayRef = useRef<HTMLDivElement | null>(null);


  useDismissable({
    enabled: true,
    overlayRef,
    anchor: null,
    noAutoClose: true,
    onClose: () => overlayManager.close("locked")
  });

  if (!spec) return null;

  return (
    <div
      ref={overlayRef}
      role="alertdialog"
      aria-modal="false"
      aria-label={t("contentScript.locked.title")}
      data-vk-locked
      data-vk-floater-kind="locked"
      style={floaterStackStyle(stack, "locked", {
        padding: "12px 14px",
        borderRadius: theme.radius,
        background: theme.bgGradient,
        color: theme.text,
        border: `1px solid rgba(251, 191, 36, 0.4)`,
        boxShadow: theme.shadow,
        fontSize: theme.fontSize,
        fontFamily: theme.fontFamily,
        maxWidth: 320,
        minWidth: 220,
        width: "auto",
        display: "flex",
        alignItems: "flex-start",
        gap: 10,
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)"
      })}>
      
      <div
        style={{
          width: 26,
          height: 26,
          borderRadius: 8,
          background: "linear-gradient(145deg,#fbbf24,#d97706)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          boxShadow: "0 0 16px rgba(251,191,36,0.3)"
        }}>
        
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden>
          
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontWeight: 600,
            fontSize: theme.fontSize,
            marginBottom: 2,
            overflowWrap: "anywhere"
          }}>
          
          {t("contentScript.locked.title")}
        </div>
        <div
          style={{
            color: theme.textMuted,
            fontSize: theme.fontSizeSm,
            lineHeight: 1.4,
            overflowWrap: "anywhere"
          }}>
          
          {t("contentScript.locked.body")}
        </div>
      </div>
      <button
        type="button"
        onClick={() => overlayManager.close("locked")}
        aria-label="Close"
        style={{
          background: "transparent",
          border: "none",
          color: theme.textMuted,
          cursor: "pointer",
          padding: 6,
          lineHeight: 1,
          flexShrink: 0,
          borderRadius: 8
        }}>
        
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden>
          
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>);

}