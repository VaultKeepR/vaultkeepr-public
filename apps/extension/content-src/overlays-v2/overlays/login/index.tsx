

























import { logger } from "@vaultkeepr/logger";
import { useRef, useState, useEffect, useLayoutEffect } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useLocale } from "../../core/useLocale";
import { useAnchor } from "../../core/useAnchor";
import { usePosition } from "../../core/usePosition";
import { useDismissable } from "../../core/useDismissable";
import { overlayManager } from "../../core/OverlayManager";
import { OverlayHeader } from "../../core/Overlay";
import { useFocusRing } from "../../core/useFocusRing";
import { setPendingSaveData } from "../../../autosave-observer";
import { showSavePrompt, showGenerateOverlay } from "../../shims/legacy";
import { theme, cardBase, easeOut } from "../../core/theme";
import { requestClipboardClear } from "../../../clipboard-clear";

export interface LoginEntry {
  id?: string;
  url?: string;
  username?: string;
  password?: string;
  name?: string;
  fresh?: boolean;
  lastUsedAt?: string;
}

export interface LoginOverlayProps {
  entries: LoginEntry[];
  pageUrl?: string;
  anchor?: HTMLElement | null;
  sourceFrameId?: number | null;
}


function copyText(text: string, opts?: {secret?: boolean;}): void {
  if (!text) return;
  try {
    const pending = navigator.clipboard?.writeText(text);
    if (pending && typeof pending.then === "function") {
      // Only credentials get the auto-clear; usernames are not secrets.
      pending.then(() => {
        if (opts?.secret) requestClipboardClear();
      }, () => {});
    }
  } catch {}
}


function openEntryInPopup(entry: LoginEntry): void {
  try {
    chrome.runtime.sendMessage(
      { type: "OPEN_ENTRY_IN_POPUP", entryId: entry.id },
      () => void chrome.runtime.lastError
    );
  } catch {}
}

export function LoginOverlay() {
  const { spec } = useOverlayState<LoginOverlayProps>("login");
  const { t } = useLocale();
  const fallbackAnchor = useAnchor();
  const anchor = spec?.props.anchor ?? fallbackAnchor;







  const rootRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(0);
  const position = spec?.position ?? { align: "below" as const };
  const { style } = usePosition(anchor, position, { width: theme.cardWidth, height: cardHeight });
  const [busy, setBusy] = useState<"alias" | "generate" | "fill" | null>(null);
  const [aliasError, setAliasError] = useState<string | null>(null);
  const [needsLicenseKey, setNeedsLicenseKey] = useState(false);
  useEffect(() => setBusy(null), [spec]);

  const [query, setQuery] = useState("");

  const [activeIndex, setActiveIndex] = useState(-1);
  const listRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!spec || !root) {
      setCardHeight(0);
      return;
    }
    const measure = () => {
      const rect = root.getBoundingClientRect();
      const height = Math.max(root.offsetHeight || rect.height, root.scrollHeight);
      setCardHeight((previous) => previous === height ? previous : height);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [spec]);

  useDismissable({
    enabled: Boolean(spec),
    anchor: anchor ?? null,
    overlayRef: rootRef,
    // Native events from our pending fill are not a user dismissal. Escape,
    // outside clicks, navigation and detachment still cancel the picker.
    noAutoClose: busy === "fill",
    noCloseOnTyping: busy === "fill",
    noCloseOnFocusOut: busy === "fill",
    onClose: () => overlayManager.close("login", anchor ?? undefined)
  });


  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const row = listRef.current.querySelector<HTMLElement>(
      `[data-vk-login-entry][data-vk-index="${activeIndex}"]`
    );
    row?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (!spec) return null;

  const { entries = [] } = spec.props;
  const sourceFrameId = spec.props.sourceFrameId ?? null;


  const filteredEntries = query.trim() ?
  entries.filter((e) => {
    const q = query.toLowerCase();
    const u = (e.username || "").toLowerCase();
    const h = (() => {
      try {
        return new URL(e.url || "").hostname.toLowerCase();
      } catch {
        return (e.url || "").toLowerCase();
      }
    })();
    return u.includes(q) || h.includes(q);
  }) :
  entries;


  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (filteredEntries.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % filteredEntries.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) =>
      i <= 0 ? filteredEntries.length - 1 : i - 1
      );
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      const entry = filteredEntries[activeIndex];
      if (entry) handlePick(entry);
    }
  };

  const close = () => overlayManager.close("login");

  const handlePick = async (entry: LoginEntry) => {
    if (busy) return;
    const pickedSpec = spec;
    const pickedAnchor = anchor ?? null;
    const pageHref = window.location.href;
    const isCurrent = () => overlayManager.get("login") === pickedSpec &&
      window.location.href === pageHref && (!pickedAnchor || pickedAnchor.isConnected);
    setBusy("fill");
    try {
      let ok: boolean;
      if (sourceFrameId != null) {
        const { requestFillInIframe } = await import("../../../iframe-messenger");
        if (!isCurrent()) return;
        ok = await requestFillInIframe(
          sourceFrameId,
          entry.username || "",
          entry.password || "",
          entry.url || null
        );
      } else {
        const { fillForm } = await import("../../../fill-handler");
        if (!isCurrent()) return;
        ok = await fillForm({
          username: entry.username || "",
          password: entry.password || "",
          entryUrl: entry.url || undefined,
          anchor: pickedAnchor
        });
      }
      if (ok && isCurrent()) {
        overlayManager.open("toast", {
          props: { message: t("contentScript.toast.filled") || "Filled" }
        });
        setBusy(null);
        close();
      }
    } catch (err) {
      logger.error("[VK] login: fillForm failed", err);
    } finally {
      if (overlayManager.get("login") === pickedSpec) setBusy(null);
    }
  };

  const handleAlias = async () => {
    if (busy) return;
    setBusy("alias");
    setAliasError(null);
    setNeedsLicenseKey(false);
    try {
      const { createAliasAndFill } = await import("../../../overlay-actions");
      const siteName = document.title || location.hostname;
      const res = await createAliasAndFill(location.href, siteName);
      if (res.ok) {
        const aliasData = {
          url: location.href,
          username: res.alias || "",
          password: res.password || ""
        };
        try {
          setPendingSaveData(aliasData);
        } catch (_) {}
        overlayManager.open("toast", { props: { message: t("contentScript.toast.generated") } });
        close();
        globalThis.setTimeout(() => showSavePrompt("add", null, aliasData), 2000);
        return;
      }
      const errMsg = (res.error || "").trim();
      if (res.isPremiumError) {
        setAliasError(t("contentScript.login.aliasPremium"));
        setNeedsLicenseKey(!!res.needsLicenseKey);
      } else if (/deverrouill|unlock/i.test(errMsg)) {
        setAliasError(t("contentScript.login.aliasLocked"));
      } else if (errMsg && errMsg.length < 80) {
        setAliasError(errMsg);
      } else {
        setAliasError(t("contentScript.login.aliasError"));
      }
    } catch (err) {
      logger.error("[VK] login: alias failed", err);
      setAliasError(t("contentScript.login.aliasError"));
    } finally {
      setBusy(null);
    }
  };

  const handleOpenPremiumSettings = async () => {
    try {
      await chrome.runtime.sendMessage({ type: "OPEN_PREMIUM_SETTINGS" });
      if (
      typeof chrome !== "undefined" &&
      chrome.action &&
      typeof chrome.action.openPopup === "function")
      {
        await chrome.action.openPopup();
      }
    } catch (e) {
      logger.warn("[VK] openPremiumSettings failed:", e);
    }
  };

  const handleGenerate = async () => {
    if (busy) return;
    setBusy("generate");
    try {
      showGenerateOverlay(anchor, { bypassJustClosed: true });
      close();
      globalThis.setTimeout(() => {
        void import("../../../login-detect").then(({ collectCredentials }) => {
          const data = collectCredentials();
          if (data && data.password) {
            showSavePrompt("add", null, {
              url: data.url,
              username: data.username,
              password: data.password
            });
          }
        });
      }, 2000);
    } catch (err) {
      logger.error("[VK] login: generate failed", err);
      setBusy(null);
    }
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      aria-label={t("contentScript.login.title")}
      data-vk-login
      style={{
        ...cardBase,
        ...style,
        maxWidth: theme.cardWidth,
        minWidth: 0,
        padding: 0,
        animation: `vk-overlay-pop 180ms ${easeOut}`
      }}>
      
      <OverlayHeader
        icon={
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden>
          
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
            <polyline points="10 17 15 12 10 7" />
            <line x1="15" y1="12" x2="3" y2="12" />
          </svg>
        }
        title={t("contentScript.login.title")}
        onClose={close}
        closeLabel={t("common.close")}
        closeDataAttr="data-vk-login-close" />
      
      <div
        data-vk-login-list
        role="listbox"
        aria-label={t("contentScript.login.title")}
        aria-activedescendant={
        activeIndex >= 0 ? `vk-login-entry-${activeIndex}` : undefined
        }
        ref={listRef}
        onKeyDown={onListKeyDown}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 2,
          padding: `0 ${theme.padSm}px`,
          maxHeight: 320,
          overflowY: "auto"
        }}>
        
        {entries.length > 1 &&
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(-1);
          }}
          placeholder={t("contentScript.login.search") || "Search…"}
          data-vk-login-search
          style={{
            background: "rgba(255,255,255,0.04)",
            border: `1px solid ${theme.border}`,
            color: theme.text,
            borderRadius: theme.radiusSm,
            padding: "6px 8px",
            fontSize: theme.fontSizeSm,
            outline: "none",
            marginBottom: 4,
            flexShrink: 0,
            boxSizing: "border-box"
          }} />

        }
        {filteredEntries.length === 0 ?
        <div
          data-vk-login-empty
          style={{
            color: theme.textMuted,
            textAlign: "center",
            padding: "20px 8px",
            fontSize: theme.fontSize,
            lineHeight: 1.4
          }}>
          
            {t("contentScript.login.noMatch")}
          </div> :

        filteredEntries.map((entry, i) => {
          const isFresh = entry.fresh === true;
          return (
            <EntryRow



              key={entry.id ?? `${i}-${entry.username ?? ""}-${entry.url ?? ""}`}
              id={`vk-login-entry-${i}`}
              entry={entry}
              isFresh={isFresh}
              busy={busy !== null}
              delay={Math.min(i, 8) * 35}
              onClick={() => handlePick(entry)}
              noName={t("contentScript.login.noName")}
              updateLabel={t("contentScript.login.update")}
              active={i === activeIndex}
              index={i}
              t={t}
              onCopyUsername={() => copyText(entry.username || "")}
              onCopyPassword={() => copyText(entry.password || "", { secret: true })}
              onView={() => openEntryInPopup(entry)} />);


        })
        }
      </div>
      <div
        data-vk-login-actions
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 8,
          marginTop: 4,
          padding: `${theme.padXs}px ${theme.padSm}px ${theme.padSm}px`,
          borderTop: `1px solid ${theme.border}`
        }}>
        
        <CompactAction
          onClick={handleGenerate}
          disabled={busy !== null}
          busy={busy === "generate"}
          label={t("contentScript.login.generate")}
          dataAttr="data-vk-login-generate">
          
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
            <polyline points="14 2 14 8 20 8" />
            <path d="M9 13l2 2 4-4" />
          </svg>
        </CompactAction>
        <CompactAction
          onClick={handleAlias}
          disabled={busy !== null}
          busy={busy === "alias"}
          label={aliasError ?? t("contentScript.login.alias")}
          error={!!aliasError}
          dataAttr="data-vk-login-alias"
          extraAttrs={aliasError ? { "data-vk-login-alias-error": "1" } : undefined}>
          
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
            <polyline points="22,6 12,13 2,6" />
          </svg>
        </CompactAction>
      </div>
      {}
      <button
        type="button"
        onClick={() => {
          try {
            const host = window.location.hostname;
            chrome.runtime.sendMessage(
              { type: "NEVER_SAVE_SITE", host },
              () => void chrome.runtime.lastError
            );
          } catch {}
          close();
        }}
        data-vk-login-never
        style={{
          display: "block",
          width: `calc(100% - ${theme.padSm * 2}px)`,
          margin: `0 ${theme.padSm}px ${theme.padSm}px`,
          background: "transparent",
          border: "none",
          color: theme.textMuted,
          fontSize: theme.fontSizeSm,
          cursor: "pointer",
          textAlign: "left",
          padding: 0,
          textDecoration: "underline"
        }}>
        
        {t("contentScript.savePrompt.neverForSite") || "Never for this site"}
      </button>
      {needsLicenseKey &&
      <button
        type="button"
        onClick={handleOpenPremiumSettings}
        data-vk-login-license-key-cta
        style={{
          display: "block",
          width: `calc(100% - ${theme.padSm * 2}px)`,
          margin: `0 ${theme.padSm}px ${theme.padSm}px`,
          background: theme.accentSoft,
          color: theme.accent,
          border: `1px solid ${theme.accentBorder}`,
          padding: "8px 12px",
          borderRadius: theme.radiusSm,
          fontSize: theme.fontSizeSm,
          fontWeight: 600,
          cursor: "pointer",
          textAlign: "left",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          boxSizing: "border-box",
          transition: `background 120ms ${easeOut}`
        }}>
        
          {t("contentScript.login.aliasAddLicenseKey")}
        </button>
      }
    </div>);

}


function EntryRow({
  entry,
  isFresh,
  busy,
  delay,
  onClick,
  noName,
  updateLabel,
  active,
  index,
  onCopyUsername,
  onCopyPassword,
  onView,
  t,
  id















}: {entry: LoginEntry;isFresh: boolean;busy: boolean;delay: number;onClick: () => void;noName: string;updateLabel: string;active?: boolean;index?: number;onCopyUsername?: () => void;onCopyPassword?: () => void;onView?: () => void;t: (key: string, params?: Record<string, string | number>) => string;id?: string;}) {
  const ring = useFocusRing();
  const hostname = (() => {
    try {
      return new URL(entry.url ?? "").hostname;
    } catch {
      return entry.url ?? "";
    }
  })();
  const initial = (entry.username || noName).slice(0, 1).toUpperCase();






  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (busy) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  };
  return (
    <div
      role="option"
      id={id}
      aria-selected={active || undefined}
      aria-disabled={busy || undefined}

      aria-busy={busy || undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation();
        if (!busy) onClick();
      }}
      onKeyDown={handleRowKeyDown}
      data-vk-login-entry
      data-vk-fresh={isFresh ? "1" : undefined}
      data-vk-index={index}
      title={entry.username || noName}
      {...ring}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        width: "100%",
        margin: "1px 0",
        background: active ?
        theme.surfaceHover :
        isFresh ?
        theme.accentSoft :
        "transparent",
        color: theme.text,
        border: `1px solid ${active ? theme.accentBorder : isFresh ? theme.accentBorder : "transparent"}`,
        padding: "10px 12px",
        borderRadius: theme.radiusSm,
        fontSize: theme.fontSize,
        cursor: busy ? "wait" : "pointer",
        textAlign: "left",
        animationDelay: `${delay}ms`,
        minWidth: 0,
        flexShrink: 0,
        overflow: "hidden",
        boxSizing: "border-box",
        transition: `background 120ms ${easeOut}, border-color 120ms ${easeOut}, transform 120ms ${easeOut}`
      }}
      onMouseEnter={(e) => {
        if (!busy && !isFresh) {
          e.currentTarget.style.background = theme.surfaceHover;
        }
      }}
      onMouseLeave={(e) => {
        if (!isFresh) e.currentTarget.style.background = "transparent";
      }}>
      
      <span
        aria-hidden
        style={{
          flexShrink: 0,
          width: 28,
          height: 28,
          borderRadius: 8,
          background: isFresh ?
          theme.accent :
          `linear-gradient(135deg, ${theme.surfaceActive}, ${theme.surface})`,
          color: isFresh ? "#fff" : theme.text,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 13,
          fontWeight: 700,
          lineHeight: 1
        }}>
        
        {initial}
      </span>
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <span
          style={{
            display: "block",
            fontWeight: 500,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontSize: theme.fontSize,
            lineHeight: 1.3
          }}>
          
          {entry.username || noName}
        </span>
        <span
          style={{
            display: "block",
            fontSize: theme.fontSizeSm,
            color: theme.textMuted,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            lineHeight: 1.2
          }}>
          
          {isFresh ? updateLabel : hostname}
        </span>
      </span>
      {}
      <span
        style={{
          display: "flex",
          gap: 2,
          flexShrink: 0,
          alignItems: "center"
        }}
        onClick={(e) => e.stopPropagation()}>
        
        {onCopyUsername &&
        <button
          type="button"
          title="Copy username"
          aria-label={t("contentScript.login.copyUsername")}
          data-vk-login-copy-user
          onClick={(e) => {
            e.stopPropagation();
            onCopyUsername();
          }}
          style={{
            background: "transparent",
            border: "none",
            color: theme.textMuted,
            cursor: "pointer",
            padding: 4,
            borderRadius: 6,
            lineHeight: 1
          }}>
          
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </button>
        }
        {onCopyPassword &&
        <button
          type="button"
          title="Copy password"
          aria-label={t("contentScript.login.copyPassword")}
          data-vk-login-copy-pw
          onClick={(e) => {
            e.stopPropagation();
            onCopyPassword();
          }}
          style={{
            background: "transparent",
            border: "none",
            color: theme.textMuted,
            cursor: "pointer",
            padding: 4,
            borderRadius: 6,
            lineHeight: 1
          }}>
          
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </button>
        }
        {onView &&
        <button
          type="button"
          title="View / edit"
          aria-label={t("common.view")}
          data-vk-login-view
          onClick={(e) => {
            e.stopPropagation();
            onView();
          }}
          style={{
            background: "transparent",
            border: "none",
            color: theme.textMuted,
            cursor: "pointer",
            padding: 4,
            borderRadius: 6,
            lineHeight: 1
          }}>
          
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
        }
      </span>
    </div>);

}


interface CompactActionProps {
  onClick: () => void;
  disabled: boolean;
  busy: boolean;
  label: string;
  dataAttr: string;
  extraAttrs?: Record<string, string>;
  error?: boolean;
  children: React.ReactNode;
}

function CompactAction({ onClick, disabled, busy, label, dataAttr, extraAttrs, error, children }: CompactActionProps) {
  const testProps: Record<string, string> = { [dataAttr]: "" };
  const ring = useFocusRing();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}

      aria-busy={busy || undefined}
      title={label}
      aria-label={label}
      {...testProps}
      {...extraAttrs ?? {}}
      {...ring}
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        background: error ? "rgba(220, 38, 38, 0.18)" : theme.surface,
        color: error ? "#fca5a5" : theme.text,
        border: `1px solid ${error ? "rgba(220,38,38,0.45)" : theme.border}`,
        padding: "8px 10px",
        borderRadius: theme.radiusSm,
        fontSize: theme.fontSizeSm,
        fontWeight: 500,
        cursor: disabled ? "wait" : "pointer",
        opacity: disabled ? 0.5 : 1,
        minHeight: 36,
        minWidth: 0,
        maxWidth: "100%",
        lineHeight: 1.1,
        transition: `background 120ms ${easeOut}, border-color 120ms ${easeOut}`,
        boxSizing: "border-box",
        overflow: "hidden"
      }}
      onMouseEnter={(e) => {
        if (!disabled && !error) {
          e.currentTarget.style.background = theme.surfaceHover;
        }
      }}
      onMouseLeave={(e) => {
        if (!error) e.currentTarget.style.background = theme.surface;
      }}>
      
      <span style={{ display: "inline-flex", flexShrink: 0 }}>{children}</span>
      <span
        style={{
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "100%",
          minWidth: 0
        }}>
        
        {busy ? "…" : label}
      </span>
    </button>);

}