import { useState, useEffect } from "react";
import { getTOTPCode, getTOTPRemainingSeconds } from "@vaultkeepr/core";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { usePremium } from "../hooks/usePremium";
import { Clock, Copy, KeyRound, Crown, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import {
  getDisplaySiteName,
  getFaviconUrl,
  entryMatchesTab,
  isWebPage } from
"../lib/entries";
import { copyWithAutoClear } from "../lib/secureClipboard";

export default function TOTPPanel() {
  const { entries, address, currentTabUrl } = useVault();
  const { t } = useLocale();
  const { isPremium, getUpgradeUrl } = usePremium(address || undefined);
  const [, setNow] = useState(Date.now());
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const totpEntries = entries.filter((e) => e.totpSecret);


  const onWebPage = isWebPage(currentTabUrl);
  const matchingTotpEntries = onWebPage ?
  totpEntries.filter((e) => entryMatchesTab(e, currentTabUrl)) :
  [];
  const hasMatches = matchingTotpEntries.length > 0;


  const displayedEntries =
  hasMatches && !showAll ? matchingTotpEntries : totpEntries;


  if (!isPremium) {
    return (
      <div
        className="empty-state"
        style={{ padding: "40px 24px", textAlign: "center" }}>
        
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 18,
            background: "rgba(245,158,11,0.12)",
            border: "1px solid rgba(245,158,11,0.25)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 20px"
          }}>
          
          <Crown size={28} color="#f59e0b" />
        </div>
        <h3
          style={{
            fontSize: 16,
            fontWeight: 700,
            color: "var(--vk-text)",
            marginBottom: 8
          }}>
          
          {t("detailPane.premiumRequired") || "Fonctionnalité Premium"}
        </h3>
        <p
          style={{
            fontSize: 13,
            color: "var(--vk-text-muted)",
            lineHeight: 1.6,
            marginBottom: 20,
            maxWidth: 280,
            margin: "0 auto 20px"
          }}>
          
          {t("totp.premiumDesc") ||
          "L'authentification TOTP est réservée aux membres Premium. Gérez tous vos codes 2FA en un seul endroit."}
        </p>
        <a
          href={getUpgradeUrl()}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "var(--vk-accent)",
            borderRadius: 14,
            padding: "12px 24px",
            color: "#fff",
            textDecoration: "none",
            fontWeight: 700,
            fontSize: 14,
            
          }}>
          
          <Crown size={16} />
          {t("sync.subscribe") || "Passer Premium"}
        </a>
      </div>);

  }

  if (totpEntries.length === 0) {
    return (
      <div className="empty-state">
        <Clock
          size={40}
          strokeWidth={1.5}
          color="var(--vk-text-muted)"
          style={{ marginBottom: 16 }} />
        
        <p>{t("detailPane.noTotp") || "Aucun code TOTP disponible"}</p>
        <p
          style={{ fontSize: 12, color: "var(--vk-text-muted)", marginTop: 8 }}>
          
          {t("totp.emptyHint")}
        </p>
      </div>);

  }

  return (
    <div className="totp-panel">
      <div
        className="tools-panel-header"
        style={{
          padding: "16px 20px 8px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between"
        }}>
        
        <h2
          className="tools-panel-title"
          style={{
            margin: 0,
            fontSize: 18,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            gap: 8
          }}>
          
          {t("tabs.totp") || "Codes TOTP"}
          <Crown size={14} color="var(--vk-accent)" strokeWidth={2.5} />
        </h2>
        {hasMatches && totpEntries.length > matchingTotpEntries.length &&
        <button
          onClick={() => setShowAll((v) => !v)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            background: "none",
            border: "none",
            cursor: "pointer",
            fontSize: 12,
            color: "var(--vk-text-muted)",
            padding: "4px 8px",
            borderRadius: 8,
            transition: "color 0.15s"
          }}>
          
            {showAll ?
          t("totp.showMatching") || "Ce site" :
          t("totp.showAll") || "Tous"}
            <ChevronDown
            size={12}
            style={{
              transform: showAll ? "rotate(180deg)" : "none",
              transition: "transform 0.2s"
            }} />
          
          </button>
        }
      </div>
      {hasMatches && !showAll &&
      <div
        style={{
          padding: "0 20px 4px",
          fontSize: 11,
          color: "var(--vk-text-muted)"
        }}>
        
          {matchingTotpEntries.length === 1 ?
          t("totp.codesForSite").replace("{count}", "1") :
          t("totp.codesForSitePlural").replace("{count}", String(matchingTotpEntries.length))}
        </div>
      }
      <div
        className="totp-list"
        style={{
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 12
        }}>
        
        {displayedEntries.map((entry) => {
          const code =
          getTOTPCode(entry.totpSecret!, entry.totpAlgorithm as any) ||
          "--- ---";
          const sec = getTOTPRemainingSeconds();
          const p = sec / 30 * 100;
          const siteTitle = entry.url ?
          getDisplaySiteName(entry.url) :
          entry.username || t("detailPane.noName");
          const favicon = getFaviconUrl(entry.url || "");

          return (
            <div
              key={entry.id}
              className="totp-card"
              style={{
                background: "var(--card-bg, rgba(255,255,255,0.03))",
                border: "1px solid var(--card-border, rgba(255,255,255,0.07))",
                borderRadius: 14,
                padding: 16,
                display: "flex",
                alignItems: "center",
                gap: 16
              }}>
              
              <div
                className="totp-card-icon"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: "rgba(255,255,255,0.05)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0
                }}>
                
                {favicon ?
                <>
                  <img
                    src={favicon}
                    width={18}
                    height={18}
                    alt=""
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                      (e.currentTarget.nextElementSibling as HTMLElement)?.style.removeProperty("display");
                    }} />
                  <span
                    style={{ display: "none" }}
                    className="totp-favicon-fallback">
                    <KeyRound size={16} />
                  </span>
                </> :

                <KeyRound size={16} />
                }
              </div>
              <div
                className="totp-card-content"
                style={{ flex: 1, minWidth: 0 }}>
                
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: "var(--vk-text)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis"
                  }}>
                  
                  {siteTitle}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--vk-text-muted)",
                    marginTop: 2
                  }}>
                  
                  {entry.username}
                </div>
              </div>
              <div
                className="totp-card-code"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end"
                }}>
                
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      fontSize: 20,
                      fontWeight: 700,
                      fontFamily: "monospace",
                      letterSpacing: 2,
                      color: "var(--vk-text)"
                    }}>
                    
                    {code.slice(0, 3)} {code.slice(3)}
                  </span>
                  <button
                    onClick={async () => {
                      try {
                        await copyWithAutoClear(code);
                        toast.success(t("common.copied"));
                      } catch {
                        toast.error(t("common.error"));
                      }
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--vk-text-muted)",
                      cursor: "pointer",
                      padding: 4
                    }}>
                    
                    <Copy size={14} />
                  </button>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginTop: 4
                  }}>
                  
                  <div
                    style={{
                      width: 40,
                      height: 4,
                      background: "rgba(255,255,255,0.1)",
                      borderRadius: 2,
                      overflow: "hidden"
                    }}>
                    
                    <div
                      style={{
                        height: "100%",
                        background:
                        sec < 5 ?
                        "var(--vk-destructive)" :
                        "var(--vk-accent)",
                        width: `${p}%`,
                        transition: "width 1s linear"
                      }} />
                    
                  </div>
                  <span
                    style={{
                      fontSize: 10,
                      color:
                      sec < 5 ?
                      "var(--vk-destructive)" :
                      "var(--vk-text-muted)",
                      fontWeight: 600,
                      width: 14
                    }}>
                    
                    {sec}s
                  </span>
                </div>
              </div>
            </div>);

        })}
      </div>
    </div>);

}