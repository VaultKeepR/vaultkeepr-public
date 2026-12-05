













import { logger } from "@vaultkeepr/logger";
import { useEffect, useRef, useState } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useLocale } from "../../core/useLocale";
import { useTimers } from "../../core/useTimers";
import { overlayManager } from "../../core/OverlayManager";
import { theme, accentGradient, focusable } from "../../core/theme";
import { useFloaterStack, floaterStackStyle } from "../../core/useFloaterStack";
import { requestFillTotpInIframe } from "../../../iframe-messenger";
import { requestClipboardClear } from "../../../clipboard-clear";
import { simulateUserFill } from "../../../fill-handler";

export interface TotpEntryShort {
  id: string;
  label: string;
  code: string;
  entryId?: string;
  remaining?: number;
  period?: number;
  targetField?: HTMLElement | null;
}

export interface TotpOverlayProps {

  entries: TotpEntryShort[];

  currentIndex?: number;

  pageUrl: string;

  targetField?: HTMLElement | null;

  sourceFrameId?: number | null;
}

const RADIUS = 14;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function TotpOverlay() {
  const { spec } = useOverlayState<TotpOverlayProps>("totp");
  const { t } = useLocale();
  const { setInterval, setTimeout: scheduleTimeout, clearAll } = useTimers();
  const [busy, setBusy] = useState(false);
  useEffect(() => setBusy(false), [spec]);
  const copiedRef = useRef(false);
  const stack = useFloaterStack();










  useEffect(() => {
    if (!spec) return;
    const props = spec.props;
    const pageHref = window.location.href;
    const isCurrent = () => overlayManager.get("totp") === spec && window.location.href === pageHref;
    const currentEntry = props.entries[props.currentIndex ?? 0];
    if (!currentEntry) return;

    const tick = () => {
      if (!isCurrent()) return;
      const entry = props.entries[props.currentIndex ?? 0];
      if (!entry) return;
      try {
        if (
        typeof chrome === "undefined" ||
        !chrome.runtime?.id ||
        typeof chrome.runtime.sendMessage !== "function")
        {
          return;
        }
      } catch {
        return;
      }
      try {
        chrome.runtime.sendMessage(
          { type: "GET_TOTP_FOR_SITE", url: props.pageUrl, entryId: entry.entryId ?? entry.id },
          (res) => {
            if (!isCurrent() || chrome.runtime.lastError || !res) return;
            if (res.code && res.code !== entry.code) {




              const updatedEntries = props.entries.map((e) =>
              e.id === entry.id ?
              { ...e, code: res.code, remaining: res.remaining } :
              e
              );
              overlayManager.open("totp", {
                props: { ...props, entries: updatedEntries }
              });
            }
          }
        );
      } catch {

      }
    };

    return setInterval(tick, 1000);
  }, [spec]);

  useEffect(() => {
    if (spec) {
      stack.invalidate();



      const t = globalThis.setTimeout(() => stack.invalidate(), 0);
      return () => globalThis.clearTimeout(t);
    }


  }, [spec, stack.invalidate]);

  if (!spec) return null;

  const props = spec.props;
  const entries = props.entries;
  const idx = Math.min(props.currentIndex ?? 0, Math.max(0, entries.length - 1));
  const entry = entries[idx];
  if (!entry) return null;

  const remaining = entry.remaining ?? 30;
  const period = entry.period ?? 30;
  const progress = Math.max(0, Math.min(1, remaining / period));
  const dashOffset = CIRCUMFERENCE * (1 - progress);

  const close = () => {
    clearAll();
    overlayManager.close("totp");
  };

  const handleFill = async () => {
    if (busy) return;
    const pickedSpec = spec;
    const pageHref = window.location.href;
    const isCurrent = () => overlayManager.get("totp") === pickedSpec && window.location.href === pageHref;
    setBusy(true);
    try {
      let ok = false;
      if (props.sourceFrameId != null) {
        ok = await requestFillTotpInIframe(props.sourceFrameId, entry.code);
      } else {
        const field = entry.targetField ?? props.targetField ?? document.activeElement as HTMLElement | null;
        if (field?.isConnected && "value" in field) ok = (await simulateUserFill(field, entry.code)).ok;
      }
      if (ok && isCurrent()) {
        scheduleTimeout(() => {
          if (isCurrent()) close();
        }, 600);
      }
    } catch (error) {
      logger.error("[VK] totp: fill failed", error);
    } finally {
      if (isCurrent()) setBusy(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(entry.code);
      copiedRef.current = true;
      requestClipboardClear();
    } catch (err) {
      logger.error("[VK] totp: clipboard write failed", err);
    }
  };

  const handleSwitch = (delta: number) => {
    const newIndex = (idx + delta + entries.length) % entries.length;
    if (newIndex === idx) return;
    overlayManager.open("totp", {
      props: { ...props, currentIndex: newIndex }
    });
  };

  return (
    <div
      role="status"
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      aria-live="polite"
      aria-label={t("contentScript.totp.title")}
      data-vk-totp
      data-vk-floater-kind="totp"
      style={floaterStackStyle(stack, "totp", {
        background: theme.bgGradient,
        border: `1px solid ${theme.accentBorder}`,
        boxShadow: theme.shadow,
        fontFamily: theme.fontFamily,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        color: theme.text,
        fontSize: 12,
        width: 240,
        maxWidth: 280,
        minWidth: 220,
        padding: "10px 12px",
        borderRadius: theme.radius,
        boxSizing: "border-box"
      })}>
      
      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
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
            aria-hidden>
            
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap"
          }}>
          
          {entry.label}
        </span>
        {entries.length > 1 &&
        <div style={{ display: "flex", gap: 1, alignItems: "center", flexShrink: 0 }}>
            <button
            type="button"
            onClick={() => handleSwitch(-1)}
            data-vk-totp-prev
            aria-label={t("totp.previous")}
            style={{
              background: "transparent",
              border: "none",
              color: theme.textMuted,
              cursor: "pointer",
              padding: 4,
              lineHeight: 1,
              borderRadius: 4
            }}>
            
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <span style={{ fontSize: 9, color: theme.textMuted }}>
              {idx + 1}/{entries.length}
            </span>
            <button
            type="button"
            onClick={() => handleSwitch(1)}
            data-vk-totp-next
            aria-label={t("totp.next")}
            style={{
              background: "transparent",
              border: "none",
              color: theme.textMuted,
              cursor: "pointer",
              padding: 4,
              lineHeight: 1,
              borderRadius: 4
            }}>
            
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>
        }
        <button
          type="button"
          onClick={close}
          aria-label={t("common.close")}
          data-vk-totp-close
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
          
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        <svg width="32" height="32" viewBox="0 0 36 36" style={{ transform: "rotate(-90deg)", flexShrink: 0 }}>
          <circle
            cx="18"
            cy="18"
            r={RADIUS}
            fill="none"
            stroke={theme.border}
            strokeWidth="2.5" />
          
          <circle
            cx="18"
            cy="18"
            r={RADIUS}
            fill="none"
            stroke={theme.accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 0.95s linear" }} />
          
        </svg>
        <div
          data-vk-totp-code
          style={{
            fontFamily: "monospace",
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: "0.1em",
            color: theme.text,
            flex: 1,
            minWidth: 0,
            lineHeight: 1
          }}>
          
          {(entry.code || "------").slice(0, 6).replace(/(.{3})/, "$1 ")}
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, minWidth: 0 }}>
        <button
          type="button"
          onClick={handleFill}
          data-vk-totp-fill
          style={{
            flex: 1,
            minWidth: 0,
            background: accentGradient,
            color: "#fff",
            border: "none",
            padding: "5px 8px",
            borderRadius: 6,
            fontSize: 11,
            fontWeight: 600,
            cursor: "pointer",
            boxShadow: theme.accentGlow
          }}
          onFocus={(e) => {
            e.currentTarget.style.outline = focusable.outline;
            e.currentTarget.style.boxShadow = `${focusable.boxShadow}, ${theme.accentGlow}`;
          }}
          onBlur={(e) => {
            e.currentTarget.style.outline = "none";
            e.currentTarget.style.boxShadow = theme.accentGlow;
          }}>
          
          {t("contentScript.totp.fill")}
        </button>
        <button
          type="button"
          onClick={handleCopy}
          data-vk-totp-copy
          style={{
            background: "rgba(255,255,255,0.04)",
            color: theme.text,
            border: `1px solid ${theme.border}`,
            padding: "5px 8px",
            borderRadius: 6,
            fontSize: 11,
            fontWeight: 500,
            cursor: "pointer",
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
          
          {copiedRef.current ? t("common.copied") : t("contentScript.totp.copy")}
        </button>
      </div>
    </div>);

}










export function NoTotpHint() {
  const { spec } = useOverlayState<{pageUrl?: string;}>("totpHint");
  const { t } = useLocale();
  const { setTimeout } = useTimers();
  const stack = useFloaterStack();

  useEffect(() => {
    if (!spec) return;
    return setTimeout(() => overlayManager.close("totpHint"), 6000);
  }, [spec, setTimeout]);

  useEffect(() => {
    if (spec) {
      stack.invalidate();
      const t = globalThis.setTimeout(() => stack.invalidate(), 0);
      return () => globalThis.clearTimeout(t);
    }


  }, [spec, stack.invalidate]);

  if (!spec) return null;

  return (
    <div
      role="status"
      data-vk-totp-hint
      data-vk-floater-kind="totpHint"
      style={floaterStackStyle(stack, "totpHint", {
        background: theme.bgGradient,
        border: `1px solid ${theme.accentBorder}`,
        boxShadow: theme.shadow,
        fontFamily: theme.fontFamily,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        color: theme.text,
        fontSize: 12,
        minWidth: 220,
        maxWidth: 300,
        padding: "10px 12px",
        borderRadius: theme.radius,
        boxSizing: "border-box"
      })}>
      
      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
        <div
          style={{
            width: 18,
            height: 18,
            borderRadius: 4,
            background: accentGradient,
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
            aria-hidden>
            
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            flex: 1,
            minWidth: 0,
            overflowWrap: "anywhere"
          }}>
          
          {t("contentScript.totp.noCode")}
        </span>
        <button
          type="button"
          onClick={() => overlayManager.close("totpHint")}
          aria-label={t("common.close")}
          data-vk-totp-hint-close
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
          
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      <p
        style={{
          margin: 0,
          fontSize: 11,
          lineHeight: 1.4,
          color: theme.textMuted,
          overflowWrap: "anywhere"
        }}>
        
        {t("contentScript.totp.hintBody")}
      </p>
    </div>);

}