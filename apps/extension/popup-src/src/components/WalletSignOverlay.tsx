import { useRef, useEffect, useState } from "react";
import { X, Loader2, Copy } from "lucide-react";
import QRCode from "qrcode";
import { useLocale } from "../context/LocaleContext";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { copyWithAutoClear } from "../lib/secureClipboard";
import type { SignOverlayState } from "../hooks/useIpfsSave";
import { sanitizeSvg } from "../utils/sanitizeSvg";

interface WalletSignOverlayProps {
  signOverlay: SignOverlayState;
  onClose: () => void;
}





export function WalletSignOverlay({ signOverlay, onClose }: WalletSignOverlayProps) {
  const { t } = useLocale();
  const overlayRef = useRef<HTMLDivElement>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  useFocusTrap(overlayRef, signOverlay.visible, onClose);


  useEffect(() => {
    if (!signOverlay.qrUri) {setQrSvg(null);return;}
    let cancelled = false;
    QRCode.toString(signOverlay.qrUri, { type: "svg", width: 200, margin: 2, color: { dark: "#000000", light: "#ffffff" } }).
    then((svg) => {if (!cancelled) setQrSvg(svg);}).
    catch(() => {});
    return () => {cancelled = true;};
  }, [signOverlay.qrUri]);

  if (!signOverlay.visible) return null;

  const shortAddr = signOverlay.address ?
  `${signOverlay.address.slice(0, 6)}…${signOverlay.address.slice(-4)}` :
  null;

  return (
    <div
      ref={overlayRef}
      className="locked-qr-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t("header.signInWallet")}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(0,0,0,0.88)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        gap: 14
      }}>
      
      {}
      <button
        type="button"
        onClick={onClose}
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          background: "rgba(255,255,255,0.08)",
          border: "1px solid rgba(255,255,255,0.12)",
          borderRadius: 8,
          padding: 6,
          color: "var(--vk-text-muted)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}
        aria-label={t("common.cancel")}>
        
        <X size={18} />
      </button>

      {}
      <h3
        style={{
          margin: 0,
          fontSize: 16,
          fontWeight: 600,
          color: "var(--vk-text)",
          textAlign: "center"
        }}>
        
        {t("header.signInWallet")}
      </h3>

      {}
      <p
        style={{
          margin: 0,
          fontSize: 13,
          color: "var(--vk-text-muted)",
          textAlign: "center",
          maxWidth: 260,
          lineHeight: 1.5
        }}>
        
        {t("header.signOverlayHint")}
      </p>

      {}
      {signOverlay.qrUri ?
      qrSvg ?
      <div dangerouslySetInnerHTML={{ __html: sanitizeSvg(qrSvg) }} style={{
        background: "#fff",
        padding: 12,
        borderRadius: 12,
        marginTop: 4,
        display: "inline-block"
      }} /> :

      <div style={{
        width: 200,
        height: 200,
        borderRadius: 12,
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.08)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        marginTop: 4
      }}>
            <Loader2 size={24} strokeWidth={2} style={{ color: "#34d399", animation: "spin 1.2s linear infinite" }} />
          </div> : (



      <div
        style={{
          width: 200,
          height: 200,
          borderRadius: 12,
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.08)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          marginTop: 4
        }}>
        
          <Loader2
          size={36}
          strokeWidth={2}
          style={{
            color: "#34d399",
            animation: "spin 1.2s linear infinite"
          }} />
        
          <span style={{ fontSize: 12, color: "var(--vk-text-muted)" }}>
            {t("sync.waitingSignature")}
          </span>
        </div>)
      }

      {}
      {signOverlay.qrUri &&
      <button
        type="button"
        className="list-toggle-link"
        style={{
          fontSize: 12,
          display: "flex",
          alignItems: "center",
          gap: 4,
          background: "none",
          border: "none",
          color: "var(--vk-text-muted)",
          cursor: "pointer",
          padding: "4px 8px"
        }}
        onClick={() => signOverlay.qrUri && copyWithAutoClear(signOverlay.qrUri)}>
        
          <Copy size={12} />
          {t("locked.copyUri")}
        </button>
      }

      {}
      {shortAddr &&
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "6px 14px",
          borderRadius: 8,
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.08)"
        }}>
        
          <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: "#34d399",
            display: "inline-block",
            animation: "wallet-sign-pulse 2s ease-in-out infinite"
          }} />
        
          <span style={{ fontFamily: "monospace", fontSize: 13, color: "var(--vk-text-muted)" }}>
            {shortAddr}
          </span>
        </div>
      }

      {}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
        <Loader2
          size={14}
          strokeWidth={2}
          style={{
            color: "#34d399",
            animation: "spin 1.2s linear infinite"
          }} />
        
        <span style={{ fontSize: 12, color: "var(--vk-text-muted)" }}>
          {t("sync.waitingSignature")}
        </span>
      </div>

      <style>
        {`
          @keyframes wallet-sign-pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.4; }
          }
          @keyframes spin {
            100% { transform: rotate(360deg); }
          }
        `}
      </style>
    </div>);

}