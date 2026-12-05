


















import { logger } from "@vaultkeepr/logger";
import { useRef, useState } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useTimers } from "../../core/useTimers";
import { useLocale } from "../../core/useLocale";
import { useAnchor } from "../../core/useAnchor";
import { usePosition } from "../../core/usePosition";
import { useDismissable } from "../../core/useDismissable";
import { overlayManager } from "../../core/OverlayManager";
import { OverlayHeader } from "../../core/Overlay";
import { useFocusRing } from "../../core/useFocusRing";
import { setPendingSaveData } from "../../../autosave-observer";
import { showSavePrompt, showGenerateOverlay } from "../../shims/legacy";
import { theme } from "../../core/theme";

export interface SignupOverlayProps {

  anchor?: HTMLElement | null;

  skipTos?: boolean;
}

export function SignupOverlay(_props: SignupOverlayProps = {}) {
  const { spec } = useOverlayState<SignupOverlayProps>("signup");
  const { t } = useLocale();
  const { setTimeout } = useTimers();
  const [busy, setBusy] = useState<"generate" | "alias" | null>(null);
  const [aliasError, setAliasError] = useState<string | null>(null);



  const [needsLicenseKey, setNeedsLicenseKey] = useState(false);


  const fallbackAnchor = useAnchor();
  const anchor = spec?.props.anchor ?? fallbackAnchor;
  const { style } = usePosition(anchor, { align: "below" });

  const rootRef = useRef<HTMLDivElement | null>(null);

  useDismissable({
    enabled: Boolean(spec),
    anchor: anchor ?? null,
    overlayRef: rootRef,
    onClose: () => overlayManager.close("signup", anchor ?? undefined)
  });

  if (!spec) return null;


  if (!spec.props.skipTos) {
    setTimeout(() => {



    }, 300);
  }

  const handleGenerate = async () => {
    if (busy) return;
    setBusy("generate");
    try {













      // Signup contract: the generate action also fills the known username/email
      // fields so the form is complete once the generated password lands.
      if (anchor) {
        void (async () => {
          const { findMatchingEntries, scoreEntry } = await import("../../../utils");
          const { getCachedEntries } = await import("../../../entries-cache");
          const { simulateUserFill } = await import("../../../fill-handler");
          const { checkElementPresentation } = await import("../../../v3/detection/visibility");
          const { isFieldOptedOut } = await import("../../../v3/detection/honeypot");
          const pageUrl = window.location.href;
          getCachedEntries((entries, locked) => {
            if (locked) return;
            const best = findMatchingEntries(entries ?? [], pageUrl)
              .sort((a, b) => scoreEntry(b, pageUrl) - scoreEntry(a, pageUrl))
              .find((e) => String(e.username || "").trim().length > 0);
            if (!best) return;
            const form = anchor.closest("form");
            const scope = form ?? anchor.parentElement;
            if (!scope) return;
            const fields = Array.from(scope.querySelectorAll<HTMLInputElement>(
              'input[autocomplete="email"], input[autocomplete="username"], input[type="email"]'
            )).filter((el) => checkElementPresentation(el).visible && !isFieldOptedOut(el));
            for (const field of fields) {
              simulateUserFill(field, String(best.username).trim());
            }
          });
        })();
      }
      showGenerateOverlay(anchor, { bypassJustClosed: true });
      overlayManager.close("signup");
      globalThis.setTimeout(async () => {
        const { collectCredentials } = await import("../../../login-detect");
        const { showSavePrompt } = await import("../../shims/legacy");
        const data = collectCredentials();
        if (data && data.password) {
          showSavePrompt("add", null, {
            url: data.url,
            username: data.username,
            password: data.password
          });
        }
      }, 2000);
    } catch (err) {
      logger.error("[VK] signup: generate failed", err);
      setBusy(null);
    }
  };

  const handleAlias = async () => {
    if (busy) return;
    setBusy("alias");
    setAliasError(null);
    setNeedsLicenseKey(false);
    try {
      const actions = await import("../../../overlay-actions");
      const siteName = document.title || location.hostname;
      const res = await actions.createAliasAndFill(location.href, siteName);
      if (res.ok) {






        const aliasData = {
          url: location.href,
          username: res.alias || "",
          password: res.password || ""
        };
        try {
          setPendingSaveData(aliasData);
        } catch (_) {


        }
        overlayManager.close("signup");
        overlayManager.open("toast", {
          props: { message: t("contentScript.toast.generated") }
        });










        globalThis.setTimeout(() => showSavePrompt("add", null, aliasData), 2000);
        return;
      }
      const errMsg = (res.error || "").trim();
      if (res.isPremiumError) {
        setAliasError(t("contentScript.signup.aliasPremium"));
        setNeedsLicenseKey(!!res.needsLicenseKey);
      } else if (/deverrouill|unlock/i.test(errMsg)) {
        setAliasError(t("contentScript.signup.aliasLocked"));
      } else if (errMsg && errMsg.length < 80) {
        setAliasError(errMsg);
      } else {
        setAliasError(t("contentScript.signup.aliasError"));
      }
    } catch (err) {
      logger.error("[VK] signup: alias failed", err);
      setAliasError(t("contentScript.signup.aliasError"));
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

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={t("contentScript.signup.title")}
      data-vk-signup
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
        maxWidth: 220,
        minWidth: 220,
        fontSize: theme.fontSize,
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
          
            <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="8.5" cy="7" r="4" />
            <line x1="20" y1="8" x2="20" y2="14" />
            <line x1="23" y1="11" x2="17" y2="11" />
          </svg>
        }
        title={t("contentScript.signup.title")}
        onClose={() => overlayManager.close("signup")}
        closeLabel={t("common.close")}
        closeDataAttr="data-vk-signup-close" />
      
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 4,
          marginTop: 2,
          minWidth: 0
        }}>
        
        <SignupAction
          onClick={handleGenerate}
          disabled={busy !== null}
          busy={busy === "generate"}
          label={t("contentScript.signup.generate")}
          dataAttr="data-vk-signup-generate">
          
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
            <polyline points="14 2 14 8 20 8" />
            <path d="M9 13l2 2 4-4" />
          </svg>
        </SignupAction>
        <SignupAction
          onClick={handleAlias}
          disabled={busy !== null}
          busy={busy === "alias"}
          label={aliasError ?? t("contentScript.signup.alias")}
          error={!!aliasError}
          dataAttr="data-vk-signup-alias">
          
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
            <polyline points="22,6 12,13 2,6" />
          </svg>
        </SignupAction>
      </div>
      {needsLicenseKey &&
      <button
        type="button"
        onClick={handleOpenPremiumSettings}
        data-vk-signup-license-key-cta
        style={{
          display: "block",
          width: "100%",
          marginTop: 4,
          background: theme.accentSoft,
          color: theme.accent,
          border: `1px solid ${theme.accentBorder}`,
          padding: "4px 6px",
          borderRadius: 6,
          fontSize: 10,
          fontWeight: 600,
          cursor: "pointer",
          textAlign: "left",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          boxSizing: "border-box"
        }}>
        
          {t("contentScript.signup.aliasAddLicenseKey")}
        </button>
      }
    </div>);

}

interface SignupActionProps {
  onClick: () => void;
  disabled: boolean;
  busy: boolean;
  label: string;
  dataAttr: string;
  error?: boolean;
  children: React.ReactNode;
}

function SignupAction({ onClick, disabled, busy, label, dataAttr, error, children }: SignupActionProps) {
  const ring = useFocusRing();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      {...{ [dataAttr]: "" }}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        background: error ? "rgba(220, 38, 38, 0.18)" : "rgba(255,255,255,0.04)",
        color: error ? "#fca5a5" : theme.text,
        border: `1px solid ${error ? "rgba(220,38,38,0.45)" : theme.border}`,
        padding: "6px 4px",
        borderRadius: 6,
        fontSize: 10,
        fontWeight: 500,
        cursor: disabled ? "wait" : "pointer",
        opacity: disabled ? 0.5 : 1,
        minHeight: 38,
        minWidth: 0,
        maxWidth: "100%",
        lineHeight: 1.2,
        transition: "background 120ms, border-color 120ms",
        boxSizing: "border-box",
        overflow: "hidden"
      }}
      {...ring}>
      
      <span style={{ display: "inline-flex", flexShrink: 0 }}>{children}</span>
      <span
        style={{
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "100%",
          padding: "0 2px",
          textAlign: "center",
          minWidth: 0
        }}>
        
        {busy ? "…" : label}
      </span>
    </button>);

}