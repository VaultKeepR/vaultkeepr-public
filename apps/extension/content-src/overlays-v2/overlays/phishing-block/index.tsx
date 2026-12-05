























import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useLocale } from "../../core/useLocale";
import { useTimers } from "../../core/useTimers";
import { overlayManager } from "../../core/OverlayManager";
import { theme, focusable, zIndexOverlay } from "../../core/theme";

export interface PhishingBlockProps {

  host: string;

  legitimateDomain?: string;

  type: "blocklist" | "fuzzy";

  onContinue?: () => void;

  onGoLegit?: (legit: string) => void;
}

const EN = {
  brand: "VAULTKEEPR SECURITY",
  title: "Suspicious site detected",
  subtitle: "This site may steal your credentials or cryptocurrency.",
  tagBlocklist: "Known phishing site",
  tagFuzzy: "Typosquatting detected",
  blockedLabel: "Blocked domain",
  legitLabel: "Official domain",
  btnGoLegit: "Go to the real site",
  btnGoBack: "Go back",
  btnIgnore: "I understand the risk, continue anyway",
  btnReportSafe: "Report as safe",
  footer: "Threat data powered by MetaMask / ChainPatrol community"
};

const FR = {
  brand: "VAULTKEEPR SECURITY",
  title: "Site suspect détecté",
  subtitle: "Ce site peut voler vos identifiants ou vos cryptomonnaies.",
  tagBlocklist: "Site de phishing connu",
  tagFuzzy: "Typosquatting détecté",
  blockedLabel: "Domaine bloqué",
  legitLabel: "Domaine officiel",
  btnGoLegit: "Aller sur le vrai site",
  btnGoBack: "Retour",
  btnIgnore: "Je comprends le risque, continuer quand même",
  btnReportSafe: "Signaler comme sûr",
  footer: "Données de menaces par la communauté MetaMask / ChainPatrol"
};

type Strings = typeof EN;

const S = {
  shield:
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 64 64"
    fill="none"
    width="56"
    height="56"
    aria-hidden="true">
    
      <defs>
        <linearGradient id="vk-pb-g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#d44d4d" />
          <stop offset="100%" stop-color="#a83535" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#vk-pb-g)" />
      <path
      d="M32 12L16 20v12c0 10 7 18 16 22 9-4 16-12 16-22V20L32 12z"
      stroke="white"
      strokeWidth="2.5"
      strokeLinejoin="round"
      fill="none" />
    
      <circle
      cx="32"
      cy="30"
      r="5"
      stroke="white"
      strokeWidth="2.5"
      fill="none" />
    
      <path
      d="M32 35v8"
      stroke="white"
      strokeWidth="2.5"
      strokeLinecap="round" />
    
    </svg>

};

export function PhishingBlock() {
  const { spec } = useOverlayState<PhishingBlockProps>("phishingBlock");
  const { locale } = useLocale();
  const { setTimeout } = useTimers();

  const s: Strings = useMemo(
    () => locale === "fr" ? FR : EN,
    [locale]
  );





  const [cooldownLeft, setCooldownLeft] = useState<number>(5);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (!spec) return;
    let disposed = false;
    (async () => {
      const siteHost = spec.props.host || "";
      let count = 0;
      try {
        const r = await chrome.storage.local.get("vkPhishingBypass");
        count = (r?.vkPhishingBypass as Record<string, number>)?.[siteHost] ?? 0;
      } catch {

      }
      const initial = [5, 30, 60][Math.min(count, 2)] ?? 5;
      if (disposed) return;
      setCooldownLeft(initial);
    })();
    const handle = setInterval(() => {
      setCooldownLeft((sVal) => Math.max(0, sVal - 1));
    }, 1000);
    return () => {
      disposed = true;
      clearInterval(handle);
    };
  }, [spec, setTimeout]);



  const emitTelemetry = (event: string, site: string) => {
    try {
      const res = chrome.runtime.sendMessage({
        type: "PHISHING_TELEMETRY",
        event,
        site
      });
      if (res && typeof (res as Promise<unknown>).then === "function") {
        (res as Promise<unknown>).catch(() => {});
      }
    } catch {

    }
  };

  if (!spec) return null;

  const { host, legitimateDomain, type, onContinue, onGoLegit } =
  spec.props ?? {} as PhishingBlockProps;
  const tag = type === "fuzzy" ? s.tagFuzzy : s.tagBlocklist;
  const legit = legitimateDomain ?? "";
  const legitUrl = legit ? `https://${legit}` : "";

  const onContinueClick = () => {

    try {
      (async () => {
        const r = await chrome.storage.local.get("vkPhishingBypass");
        const map: Record<string, number> = (r?.vkPhishingBypass ?? {}) as Record<string, number>;
        map[host] = (map[host] ?? 0) + 1;
        await chrome.storage.local.set({ vkPhishingBypass: map });
      })();
    } catch {

    }
    emitTelemetry("vk-phishing-bypass", host);
    onContinue?.();
    overlayManager.close("phishingBlock");
  };



  const onReportSafe = async () => {
    if (reporting) return;
    setReporting(true);
    try {
      const r = await chrome.storage.local.get("vkTrustedSites");
      const list: string[] = Array.isArray(r?.vkTrustedSites) ?
      r.vkTrustedSites as string[] :
      [];
      if (!list.includes(host)) {
        list.push(host);
        await chrome.storage.local.set({ vkTrustedSites: list });
      }
    } catch {

    }
    emitTelemetry("vk-phishing-report-safe", host);
    overlayManager.close("phishingBlock");
  };

  const onGoLegitClick = () => {
    if (legit && onGoLegit) onGoLegit(legit);
    overlayManager.close("phishingBlock");
  };

  const onGoBack = () => {



    try {
      chrome.runtime.sendMessage({ type: "TAB_GO_BACK" }, () => {
        void chrome.runtime.lastError;
      });
    } catch {

      try {
        if (window.history.length > 1) window.history.back();
      } catch {}
    }
    overlayManager.close("phishingBlock");
  };

  return (
    <div
      className="vk-pb-root"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="vk-pb-title"
      aria-describedby="vk-pb-subtitle"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: zIndexOverlay,
        background: "rgba(6, 3, 3, 0.96)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily:
        "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        color: "#f0e6e6",
        padding: 24,
        boxSizing: "border-box",
        animation: "vk-pb-slide-in 0.4s cubic-bezier(0.2,0.8,0.2,1) both"
      }}>
      
      <style>{`
        @keyframes vk-pb-slide-in {
          from { opacity: 0; transform: translateY(28px) scale(0.96); }
          to   { opacity: 1; transform: translateY(0)    scale(1); }
        }
        @keyframes vk-pb-pulse {
          0%, 100% { opacity: 0.6; transform: scale(1); }
          50%       { opacity: 1;   transform: scale(1.06); }
        }
        @keyframes vk-pb-blink {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.3; }
        }
      `}</style>

      {}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: "30%",
          left: "50%",
          width: 600,
          height: 600,
          transform: "translate(-50%, -50%)",
          background:
          "radial-gradient(circle, rgba(212,77,77,0.08) 0%, transparent 60%)",
          pointerEvents: "none",
          borderRadius: "50%"
        }} />
      

      {}
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 420,
          background: "rgba(22, 12, 12, 0.92)",
          border: "1px solid rgba(212,77,77,0.2)",
          borderRadius: 24,
          padding: "36px 32px 28px",
          textAlign: "center",
          boxShadow:
          "0 0 0 1px rgba(255,255,255,0.04) inset, 0 32px 80px rgba(0,0,0,0.7), 0 0 60px rgba(212,77,77,0.06)",
          boxSizing: "border-box"
        }}>
        
        {}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
            width: 88,
            height: 88,
            margin: "0 0 20px"
          }}>
          
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "50%",
              border: "2px solid rgba(212,77,77,0.4)",
              animation: "vk-pb-pulse 2s ease-in-out infinite"
            }} />
          
          <div
            style={{
              position: "absolute",
              inset: -10,
              borderRadius: "50%",
              border: "1px solid rgba(212,77,77,0.15)",
              animation: "vk-pb-pulse 2s ease-in-out 0.3s infinite"
            }} />
          
          {S.shield}
        </div>

        {}
        <div
          style={{
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: 3,
            color: "rgba(212,77,77,0.5)",
            margin: "0 0 14px",
            textTransform: "uppercase"
          }}>
          
          {s.brand}
        </div>

        {}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            background: "rgba(212,77,77,0.1)",
            border: "1px solid rgba(212,77,77,0.3)",
            borderRadius: 999,
            padding: "5px 14px",
            fontSize: 11,
            fontWeight: 600,
            color: "#d44d4d",
            letterSpacing: 0.3,
            margin: "0 0 20px"
          }}>
          
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "#d44d4d",
              flexShrink: 0,
              animation: "vk-pb-blink 1.2s ease-in-out infinite"
            }} />
          
          {tag}
        </div>

        {}
        <h2
          id="vk-pb-title"
          style={{
            fontSize: 22,
            fontWeight: 700,
            color: "#f0e6e6",
            margin: "0 0 8px",
            lineHeight: 1.2,
            letterSpacing: -0.3
          }}>
          
          {s.title}
        </h2>
        <p
          id="vk-pb-subtitle"
          style={{
            fontSize: 13,
            color: "rgba(181,168,168,0.65)",
            margin: "0 0 24px",
            lineHeight: 1.6
          }}>
          
          {s.subtitle}
        </p>

        {}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            margin: "0 0 24px"
          }}>
          
          <DomainRow
            label={s.blockedLabel}
            value={host}
            tone="blocked" />
          
          {legit ?
          <DomainRow
            label={s.legitLabel}
            value={legit}
            tone="legit" /> :

          null}
        </div>

        <hr
          style={{
            height: 1,
            background: "rgba(255,255,255,0.06)",
            margin: "0 0 20px",
            border: "none"
          }} />
        

        {}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10
          }}>
          
          {legit ?
          <button
            type="button"
            onClick={onGoLegitClick}
            className="vk-pb-btn vk-pb-btn-primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              width: "100%",
              background:
              "linear-gradient(135deg, #d44d4d 0%, #a83535 100%)",
              color: "#fff",
              border: "none",
              borderRadius: 12,
              padding: "13px 24px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
              ...focusable
            }}>
            
              {s.btnGoLegit} →
            </button> :

          <button
            type="button"
            onClick={onGoBack}
            className="vk-pb-btn vk-pb-btn-secondary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              background: "rgba(255,255,255,0.05)",
              color: "rgba(240,230,230,0.8)",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: 12,
              padding: "12px 24px",
              fontSize: 13,
              fontWeight: 500,
              cursor: "pointer",
              ...focusable
            }}>
            
              {s.btnGoBack}
            </button>
          }
          <button
            type="button"
            onClick={onReportSafe}
            disabled={reporting}
            className="vk-pb-btn vk-pb-btn-ghost"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              background: "none",
              color: "rgba(52,211,153,0.5)",
              border: "1px solid rgba(52,211,153,0.15)",
              borderRadius: 12,
              padding: "10px 24px",
              fontSize: 12,
              fontWeight: 500,
              cursor: reporting ? "not-allowed" : "pointer",
              ...focusable
            }}>
            
            {s.btnReportSafe}
          </button>
          <button
            type="button"
            onClick={onContinueClick}
            disabled={cooldownLeft > 0}
            className="vk-pb-btn vk-pb-btn-ghost"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              width: "100%",
              background: "none",
              color:
              cooldownLeft > 0 ?
              "rgba(181,168,168,0.15)" :
              "rgba(181,168,168,0.4)",
              border: "none",
              padding: 8,
              fontSize: 11,
              cursor: cooldownLeft > 0 ? "not-allowed" : "pointer",
              ...focusable
            }}>
            
            {cooldownLeft > 0 ?
            `${s.btnIgnore} (${cooldownLeft}s)` :
            s.btnIgnore}
          </button>
        </div>

        <p
          style={{
            margin: "20px 0 0",
            fontSize: 10,
            color: "rgba(181,168,168,0.2)",
            letterSpacing: 0.2,
            lineHeight: 1.5
          }}>
          
          {s.footer}
        </p>
      </div>
    </div>);

}

function DomainRow({
  label,
  value,
  tone




}: {label: string;value: string;tone: "blocked" | "legit";}) {
  const labelColor =
  tone === "blocked" ? "rgba(212,77,77,0.7)" : "rgba(52,211,153,0.7)";
  const valueColor = tone === "blocked" ? "#d44d4d" : "#34d399";
  const borderColor =
  tone === "blocked" ?
  "rgba(212,77,77,0.25)" :
  "rgba(52,211,153,0.2)";
  const bg =
  tone === "blocked" ?
  "rgba(212,77,77,0.05)" :
  "rgba(52,211,153,0.04)";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: "rgba(10,5,5,0.6)",
        border: `1px solid ${borderColor}`,
        backgroundColor: bg,
        borderRadius: 12,
        padding: "10px 14px",
        gap: 10
      }}>
      
      <span
        style={{
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: 0.5,
          textTransform: "uppercase",
          flexShrink: 0,
          whiteSpace: "nowrap",
          color: labelColor
        }}>
        
        {label}
      </span>
      <span
        style={{
          fontFamily:
          "SF Mono, Fira Code, JetBrains Mono, Menlo, monospace",
          fontSize: 13,
          fontWeight: 600,
          textAlign: "right",
          wordBreak: "break-all",
          color: valueColor
        }}>
        
        {value}
      </span>
    </div>);

}