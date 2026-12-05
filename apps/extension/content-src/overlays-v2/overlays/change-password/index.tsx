

















import { logger } from "@vaultkeepr/logger";
import { useRef, useState, useEffect } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useLocale } from "../../core/useLocale";
import { useAnchor } from "../../core/useAnchor";
import { usePosition } from "../../core/usePosition";
import { useDismissable } from "../../core/useDismissable";
import { overlayManager } from "../../core/OverlayManager";
import { OverlayHeader } from "../../core/Overlay";
import { useFocusRing } from "../../core/useFocusRing";
import { showGenerateOverlay } from "../../shims/legacy";
import { theme, focusable } from "../../core/theme";
import { fillForm } from "../../../fill-handler";

export interface ChangePasswordEntry {
  id?: string;
  url: string;
  username: string;
  password?: string;
}

export interface ChangePasswordOverlayProps {
  entries: ChangePasswordEntry[];




  anchor?: HTMLElement | null;
}

export function ChangePasswordOverlay() {
  const { spec } = useOverlayState<ChangePasswordOverlayProps>("changePassword");
  const { t } = useLocale();
  const [busy, setBusy] = useState<"generate" | "fill" | null>(null);
  useEffect(() => setBusy(null), [spec]);




  const fallbackAnchor = useAnchor();
  const anchor = spec?.props.anchor ?? fallbackAnchor;
  const { style } = usePosition(anchor, { align: "below" });

  const rootRef = useRef<HTMLDivElement | null>(null);
  const ringGenerate = useFocusRing();
  const ringFill = useFocusRing();
  useDismissable({
    enabled: Boolean(spec),
    anchor: anchor ?? null,
    overlayRef: rootRef,
    onClose: () => overlayManager.close("changePassword", anchor ?? undefined)
  });

  if (!spec) return null;

  const { entries = [] } = spec.props;

  const close = () => overlayManager.close("changePassword");

  const handleGenerate = async () => {
    if (busy) return;
    setBusy("generate");
    try {











      showGenerateOverlay(anchor, { bypassJustClosed: true });
      close();
    } catch (err) {
      logger.error("[VK] changePassword: generate failed", err);
      setBusy(null);
    }
  };

  const handleFillEntry = async (entry: ChangePasswordEntry) => {
    if (busy || !entry.password) return;
    const pickedSpec = spec;
    const pickedAnchor = anchor ?? null;
    const pageHref = window.location.href;
    const isCurrent = () => overlayManager.get("changePassword") === pickedSpec &&
      window.location.href === pageHref && (!pickedAnchor || pickedAnchor.isConnected);
    if (!isCurrent()) return;
    setBusy("fill");
    try {
      const ok = await fillForm({
        username: entry.username,
        oldPassword: entry.password,
        newPassword: entry.password,
        entryUrl: entry.url,
        anchor: pickedAnchor
      });
      if (ok && isCurrent()) {
        setBusy(null);
        close();
      }
    } catch (error) {
      logger.error("[VK] changePassword: entry fill failed", error);
    } finally {
      if (overlayManager.get("changePassword") === pickedSpec) setBusy(null);
    }
  };

  const handleFillCurrent = () => {
    if (entries[0]) void handleFillEntry(entries[0]);
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={t("contentScript.changePassword.title")}
      data-vk-change-password
      style={{
        ...style,
        pointerEvents: "auto",
        background: theme.bgGradient,
        border: `1px solid rgba(251,191,36,0.4)`,
        borderRadius: theme.radius,
        boxShadow: theme.shadow,
        color: theme.text,
        padding: "8px 8px 6px",
        width: 220,
        maxWidth: 220,
        minWidth: 220,
        fontSize: 12,
        fontFamily: theme.fontFamily,
        boxSizing: "border-box",
        overflow: "hidden",
        animation: "vk-overlay-pop 140ms cubic-bezier(0.16, 1, 0.3, 1)"
      }}>
      
      <OverlayHeader
        icon={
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
          
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        }
        title={t("contentScript.changePassword.title")}
        onClose={close}
        closeLabel={t("common.close")}
        accent="#fbbf24"
        closeDataAttr="data-vk-change-password-close" />
      
      <button
        type="button"
        onClick={handleGenerate}
        disabled={busy !== null}
        data-vk-change-password-generate
        style={{
          display: "block",
          width: "100%",
          margin: "2px 0",
          background: "linear-gradient(145deg,#fbbf24,#d97706)",
          color: "#0f172a",
          border: "none",
          padding: "6px 10px",
          borderRadius: 6,
          fontSize: 11,
          fontWeight: 600,
          cursor: busy ? "wait" : "pointer",
          opacity: busy ? 0.6 : 1,
          minWidth: 0,
          boxSizing: "border-box",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap"
        }}
        {...ringGenerate}>
        
        {busy === "generate" ? "..." : t("contentScript.changePassword.generate")}
      </button>
      <button
        type="button"
        onClick={handleFillCurrent}
        disabled={busy !== null || entries.length === 0}
        data-vk-change-password-current
        style={{
          display: "block",
          width: "100%",
          margin: "2px 0",
          background: "rgba(255,255,255,0.05)",
          color: theme.textMuted,
          border: `1px solid ${theme.border}`,
          padding: "5px 10px",
          borderRadius: 6,
          fontSize: 11,
          fontWeight: 500,
          cursor: busy || entries.length === 0 ? "not-allowed" : "pointer",
          opacity: busy ? 0.6 : entries.length === 0 ? 0.4 : 1,
          minWidth: 0,
          boxSizing: "border-box",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap"
        }}
        {...ringFill}>
        
        {t("contentScript.changePassword.current")}
      </button>
      {entries.length > 0 &&
      <>
          <hr
          style={{
            margin: "6px 0",
            border: "none",
            borderTop: `1px solid ${theme.border}`
          }} />
        
          <div
          data-vk-change-password-list
          style={{
            maxHeight: 200,
            overflowY: "auto",
            overflowX: "hidden",
            marginTop: 2,
            scrollbarWidth: "thin",
            scrollbarColor: "rgba(251,191,36,0.4) transparent",
            minWidth: 0
          }}>
          
          {entries.map((entry, i) => {
            const displayUser = (entry.username || "—").slice(0, 40) + (
            entry.username && entry.username.length > 40 ? "…" : "");
            return (
              <button
                key={entry.id ?? i}
                type="button"
                onClick={() => handleFillEntry(entry)}
                disabled={!entry.password}
                data-vk-change-password-entry
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  width: "100%",
                  margin: "2px 0",
                  background: "transparent",
                  color: theme.text,
                  border: `1px solid ${theme.border}`,
                  padding: "5px 6px",
                  borderRadius: 6,
                  fontSize: 11,
                  cursor: entry.password ? "pointer" : "not-allowed",
                  opacity: entry.password ? 1 : 0.5,
                  textAlign: "left",
                  animationDelay: `${Math.min(i, 8) * 42}ms`,
                  minWidth: 0,
                  boxSizing: "border-box",
                  overflow: "hidden"
                }}>
                
                <div
                  style={{
                    flexShrink: 0,
                    width: 18,
                    height: 18,
                    borderRadius: 4,
                    background: "rgba(251,191,36,0.2)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center"
                  }}>
                  
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={theme.amber}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden>
                    
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 500,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap"
                    }}>
                    
                    {displayUser}
                  </div>
                  <div
                    style={{
                      fontSize: 9,
                      color: theme.textMuted,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap"
                    }}>
                    
                    {(() => {
                      try {
                        return new URL(entry.url).hostname;
                      } catch {
                        return entry.url;
                      }
                    })()}
                  </div>
                </div>
              </button>);

          })}
          </div>
        </>
      }
    </div>);

}