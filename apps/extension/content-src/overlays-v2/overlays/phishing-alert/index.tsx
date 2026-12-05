






import { useOverlayState } from "../../core/useOverlayState";
import { useLocale } from "../../core/useLocale";
import { overlayManager } from "../../core/OverlayManager";
import { theme, focusable, zIndexOverlay } from "../../core/theme";

export interface PhishingProps {
  reason: string;
  onAcknowledge?: () => void;
}

export function PhishingAlert() {
  const { spec } = useOverlayState<PhishingProps>("phishing");
  const { t } = useLocale();

  if (!spec) return null;

  const handleAcknowledge = () => {
    spec.props.onAcknowledge?.();
    overlayManager.close("phishing");
  };

  return (
    <div
      role="alertdialog"
      data-vk-phishing
      style={{
        position: "fixed",
        top: 16,
        right: 16,
        zIndex: zIndexOverlay,
        pointerEvents: "auto",
        padding: "10px 12px",
        borderRadius: theme.radius,
        background: "linear-gradient(165deg,#3a0808 0%,#1f0808 55%,#2a0c0c 100%)",
        color: "#fde2e2",
        border: `1px solid rgba(220, 38, 38, 0.5)`,
        boxShadow: theme.shadow,
        fontSize: 12,
        fontFamily: theme.fontFamily,
        maxWidth: 300,
        display: "flex",
        flexDirection: "column",
        gap: 6
      }}>
      
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, minWidth: 0 }}>
        <div
          style={{
            width: 18,
            height: 18,
            borderRadius: 4,
            background: "linear-gradient(145deg,#dc2626,#7f1d1d)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0
          }}>
          
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden>
            
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, marginBottom: 2, overflowWrap: "anywhere" }}>
            {t("contentScript.phishing.title")}
          </div>
          <div style={{ color: "#fecaca", fontSize: 11, overflowWrap: "anywhere" }}>
            {spec.props.reason}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={handleAcknowledge}
        style={{
          alignSelf: "flex-end",
          background: "rgba(255,255,255,0.12)",
          border: "1px solid rgba(255,255,255,0.25)",
          color: "#fff",
          padding: "4px 10px",
          borderRadius: 6,
          cursor: "pointer",
          fontSize: 11,
          fontWeight: 600,
          minWidth: 0,
          flexShrink: 0
        }}
        onFocus={(e) => {
          e.currentTarget.style.outline = focusable.outline;
          e.currentTarget.style.boxShadow = focusable.boxShadow;
        }}
        onBlur={(e) => {
          e.currentTarget.style.outline = "none";
          e.currentTarget.style.boxShadow = "none";
        }}>
        
        {t("contentScript.phishing.understood")}
      </button>
    </div>);

}