











import { logger } from "@vaultkeepr/logger";
import { useRef, useState, useEffect } from "react";
import type { IdentityData } from "../../../identity-fill";
export type { IdentityData } from "../../../identity-fill";
import { useOverlayState } from "../../core/useOverlayState";
import { useLocale } from "../../core/useLocale";
import { useAnchor } from "../../core/useAnchor";
import { usePosition } from "../../core/usePosition";
import { useDismissable } from "../../core/useDismissable";
import { overlayManager } from "../../core/OverlayManager";
import { theme, accentGradient, focusable } from "../../core/theme";

export interface IdentityEntry {
  id?: string;
  url?: string;
  username?: string;
  password?: string;
  notes?: string;
  folder?: string;
}


export interface IdentityOverlayProps {
  entries: IdentityEntry[];





  anchor?: HTMLElement | null;




  sourceFrameId?: number | null;
}

function parseIdentityData(entry: IdentityEntry): IdentityData {
  try {
    const raw = JSON.parse(entry.notes || "{}") as Record<string, unknown>;
    const get = (k: string) =>
    raw[k] != null ? String(raw[k]) : undefined;
    return {
      firstName: get("firstName"),
      lastName: get("lastName"),
      email: get("email"),
      phone: get("phone"),
      address: get("address"),
      address2: get("address2") ?? get("address_2"),
      address3: get("address3") ?? get("address_3"),
      city: get("city"),
      zip: get("zip") ?? get("postalCode") ?? get("postal_code"),
      state: get("state") ?? get("province") ?? get("region"),
      country: get("country") ?? get("countryCode"),
      company: get("company"),
      birthDate: get("birthDate") ?? get("dob"),
      civility: get("civility")
    };
  } catch {
    return {};
  }
}

function displayName(idData: IdentityData, fallback: string, defaultLabel: string): string {
  const combined = [idData.firstName, idData.lastName].filter(Boolean).join(" ");
  return combined || fallback || defaultLabel;
}

export function IdentityOverlay() {
  const { spec } = useOverlayState<IdentityOverlayProps>("identity");
  const { t } = useLocale();



  const fallbackAnchor = useAnchor();
  const anchor = spec?.props.anchor ?? fallbackAnchor;
  const { style } = usePosition(anchor, { align: "below" });
  const [busyId, setBusyId] = useState<string | number | null>(null);
  useEffect(() => setBusyId(null), [spec]);

  const rootRef = useRef<HTMLDivElement | null>(null);
  useDismissable({
    enabled: Boolean(spec),
    anchor: anchor ?? null,
    overlayRef: rootRef,
    onClose: () => overlayManager.close("identity", anchor ?? undefined)
  });

  if (!spec) return null;

  const { entries = [] } = spec.props;
  const sourceFrameId = spec.props.sourceFrameId ?? null;

  const close = () => overlayManager.close("identity");

  const handleClick = async (entry: IdentityEntry, id: string | number) => {
    if (busyId !== null) return;
    const pickedSpec = spec;
    const pickedAnchor = anchor ?? null;
    const pageHref = window.location.href;
    const isCurrent = () => overlayManager.get("identity") === pickedSpec &&
      window.location.href === pageHref && (!pickedAnchor || pickedAnchor.isConnected);
    setBusyId(id);
    const idData = parseIdentityData(entry);
    try {
      let ok: boolean;
      if (sourceFrameId != null) {
        const { requestFillIdentityInIframe } = await import("../../../iframe-messenger");
        if (!isCurrent()) return;
        ok = await requestFillIdentityInIframe(sourceFrameId, idData);
      } else {
        const { fillIdentityForm } = await import("../../../identity-fill");
        if (!isCurrent()) return;
        ok = await fillIdentityForm(idData, pickedAnchor ?? undefined);
      }
      if (ok && isCurrent()) {
        setBusyId(null);
        close();
      }
    } catch (err) {
      logger.error("[VK] identity: fill failed", err);
    } finally {
      if (overlayManager.get("identity") === pickedSpec) setBusyId(null);
    }
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={t("contentScript.identity.title")}
      data-vk-identity
      style={{
        ...style,
        pointerEvents: "auto",
        background: theme.bgGradient,
        border: `1px solid ${theme.accentBorder}`,
        borderRadius: theme.radius,
        boxShadow: theme.shadow,
        color: theme.text,
        padding: "8px 8px 6px",
        width: 220,
        maxWidth: 240,
        minWidth: 220,
        fontSize: 12,
        fontFamily: theme.fontFamily,
        boxSizing: "border-box",
        overflow: "hidden",
        animation: "vk-overlay-pop 140ms cubic-bezier(0.16, 1, 0.3, 1)"
      }}>
      
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "2px 4px 6px", minWidth: 0 }}>
        <div
          style={{
            width: 18,
            height: 18,
            borderRadius: 4,
            background: accentGradient,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            boxShadow: theme.accentGlow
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
            
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        </div>
        <h2
          style={{
            flex: 1,
            minWidth: 0,
            margin: 0,
            fontSize: 12,
            fontWeight: 600,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap"
          }}>
          
          {t("contentScript.identity.title")}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={t("common.close")}
          data-vk-identity-close
          style={{
            background: "transparent",
            border: "none",
            color: theme.textMuted,
            cursor: "pointer",
            padding: 4,
            lineHeight: 1,
            flexShrink: 0,
            borderRadius: 4
          }}>
          
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      {entries.length === 0 ?
      <div
        data-vk-identity-empty
        style={{
          color: theme.textMuted,
          textAlign: "center",
          padding: "12px 4px",
          fontSize: 11,
          overflowWrap: "anywhere"
        }}>
        
          {t("contentScript.identity.empty")}
        </div> :

      entries.map((entry, i) => {
        const idData = parseIdentityData(entry);
        const email = idData.email || "";
        const name = displayName(idData, entry.username || email, t("contentScript.identity.title"));
        const id = entry.id ?? i;
        const isBusy = busyId === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => handleClick(entry, id)}
            disabled={isBusy || busyId !== null && busyId !== id}
            data-vk-identity-entry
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
              cursor: isBusy ? "wait" : "pointer",
              textAlign: "left",
              animationDelay: `${i * 42}ms`,
              minWidth: 0,
              boxSizing: "border-box",
              overflow: "hidden"
            }}
            onFocus={(e) => {
              e.currentTarget.style.outline = focusable.outline;
              e.currentTarget.style.boxShadow = focusable.boxShadow;
            }}
            onBlur={(e) => {
              e.currentTarget.style.outline = "none";
              e.currentTarget.style.boxShadow = "none";
            }}>
            
              <span
              style={{
                flexShrink: 0,
                width: 20,
                height: 20,
                borderRadius: 4,
                background: theme.accentSoft,
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}>
              
                <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke={theme.accent}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden>
                
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span
                style={{
                  display: "block",
                  fontWeight: 500,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap"
                }}>
                
                  {isBusy ? t("contentScript.identity.analyzing") : name}
                </span>
                {(email && email !== name) &&
              <span
                style={{
                  display: "block",
                  fontSize: 9,
                  color: theme.textMuted,
                  marginTop: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap"
                }}>
                
                    {email}
                  </span>
              }
              </span>
              {}
              {email ?
            <button
              type="button"
              title="Copy email"
              aria-label="Copy email"
              data-vk-identity-copy-email
              onClick={(e) => {
                e.stopPropagation();
                try {
                  navigator.clipboard?.writeText(email).catch(() => {});
                } catch {}
              }}
              style={{
                background: "transparent",
                border: "none",
                color: theme.textMuted,
                cursor: "pointer",
                padding: 4,
                borderRadius: 6,
                lineHeight: 1,
                flexShrink: 0
              }}>
              
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <rect x="9" y="9" width="13" height="13" rx="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                </button> :
            null}
            </button>);

      })
      }
    </div>);

}