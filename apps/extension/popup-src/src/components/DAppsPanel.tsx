import { useState, useMemo, useEffect } from "react";
import {
  ChevronRight,
  Globe,
  ExternalLink,
  Trash2,
  RefreshCw,
  AlertTriangle,
  Shield,
  Search,
  Key } from
"lucide-react";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { useDAppTracker, type DAppVisit } from "../hooks/useDAppTracker";
import { setEtherscanApiKey, type TokenApproval } from "../lib/approvalScanner";

interface DAppsPanelProps {
  onClose: () => void;
}



const TYPE_LABELS: Record<string, {en: string;fr: string;}> = {
  dex: { en: "DEX", fr: "DEX" },
  lending: { en: "Lending", fr: "Prêt" },
  nft: { en: "NFT", fr: "NFT" },
  bridge: { en: "Bridge", fr: "Bridge" },
  yield: { en: "Yield", fr: "Rendement" },
  dao: { en: "DAO", fr: "DAO" },
  wallet: { en: "Wallet", fr: "Wallet" },
  gaming: { en: "Gaming", fr: "Gaming" },
  social: { en: "Social", fr: "Social" },
  other: { en: "Other", fr: "Autre" }
};

function typeLabel(type: string, locale: "en" | "fr"): string {
  return TYPE_LABELS[type]?.[locale] ?? type;
}



function timeAgo(ts: number, locale: "en" | "fr"): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (locale === "fr") {
    if (mins < 1) return "à l'instant";
    if (mins < 60) return `il y a ${mins} min`;
    if (hours < 24) return `il y a ${hours}h`;
    if (days < 30) return `il y a ${days}j`;
    return new Date(ts).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short"
    });
  }
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short"
  });
}



type FilterType =
"all" |
"dex" |
"lending" |
"nft" |
"bridge" |
"yield" |
"other";

const FILTER_DEFS: {key: FilterType;label: string;color: string;}[] = [
{ key: "all", label: "All", color: "var(--vk-text)" },
{ key: "dex", label: "DEX", color: "#818cf8" },
{ key: "lending", label: "Lending", color: "#22c55e" },
{ key: "nft", label: "NFT", color: "#f59e0b" },
{ key: "bridge", label: "Bridge", color: "#06b6d4" },
{ key: "yield", label: "Yield", color: "#a855f7" },
{ key: "other", label: "Other", color: "var(--vk-text-muted)" }];




export function DAppsPanel({ onClose }: DAppsPanelProps) {
  const { t, locale } = useLocale();
  const { address: ctxAddress } = useVault();
  const {
    visits,
    loading,
    refresh,
    clearAll,
    approvals,
    scanApprovals,
    scanLoading,
    scanError,
    unlimitedCount
  } = useDAppTracker();
  const [filter, setFilter] = useState<FilterType>("all");
  const [confirmClear, setConfirmClear] = useState(false);
  const [tab, setTab] = useState<"visits" | "approvals">("visits");
  const [showAll, setShowAll] = useState(false);

  const address = ctxAddress;


  useEffect(() => {
    if (address && approvals.length === 0 && !scanLoading) {
      scanApprovals(address);
    }
  }, [address]);

  const filtered = useMemo(() => {
    let list = visits;
    if (filter === "other")
    list = visits.filter(
      (v) => !["dex", "lending", "nft", "bridge", "yield"].includes(v.type)
    );else
    if (filter !== "all") list = visits.filter((v) => v.type === filter);
    return showAll ? list : list.slice(0, 20);
  }, [visits, filter, showAll]);

  const totalFiltered = useMemo(() => {
    if (filter === "other")
    return visits.filter(
      (v) => !["dex", "lending", "nft", "bridge", "yield"].includes(v.type)
    ).length;
    if (filter !== "all") return visits.filter((v) => v.type === filter).length;
    return visits.length;
  }, [visits, filter]);

  const typeCount = useMemo(() => {
    const map: Record<string, number> = {};
    for (const v of visits) {
      const key = ["dex", "lending", "nft", "bridge", "yield"].includes(v.type) ?
      v.type :
      "other";
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [visits]);

  const totalVisits = visits.reduce((a, v) => a + v.visitCount, 0);



  return (
    <div className="password-health-panel">
      {}
      <div className="health-header">
        <button type="button" className="btn-icon" onClick={onClose}>
          <ChevronRight size={18} style={{ transform: "rotate(180deg)" }} />
        </button>
        <h3 className="health-title" style={{ flex: 1 }}>
          {t("dapps.title")}
        </h3>
        <button
          type="button"
          className="btn-icon"
          onClick={refresh}
          title={t("dapps.refresh")}>
          
          <RefreshCw size={14} />
        </button>
      </div>

      {}
      <div
        style={{
          display: "flex",
          borderBottom: "1px solid var(--vk-border)"
        }}>
        
        {(["visits", "approvals"] as const).map((key) => {
          const isActive = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              style={{
                flex: 1,
                padding: "10px 0",
                fontSize: 12,
                fontWeight: isActive ? 600 : 400,
                background: "none",
                border: "none",
                cursor: "pointer",
                color: isActive ? "var(--vk-accent)" : "var(--vk-text-muted)",
                borderBottom: isActive ?
                "2px solid var(--vk-accent)" :
                "2px solid transparent",
                transition: "all 0.2s",
                fontFamily: "inherit"
              }}>
              
              {key === "visits" ?
              <>
                  <Globe
                  size={13}
                  style={{ marginRight: 4, verticalAlign: -2 }} />
                
                  {locale === "fr" ? "Visites" : "Visits"} ({visits.length})
                </> :

              <>
                  <Shield
                  size={13}
                  style={{ marginRight: 4, verticalAlign: -2 }} />
                
                  {locale === "fr" ? "Approbations" : "Approvals"}
                  {unlimitedCount > 0 &&
                <span
                  style={{
                    marginLeft: 5,
                    padding: "1px 6px",
                    borderRadius: 999,
                    background: "rgba(239,68,68,0.15)",
                    color: "#ef4444",
                    fontSize: 10,
                    fontWeight: 700
                  }}>
                  
                      {unlimitedCount}
                    </span>
                }
                </>
              }
            </button>);

        })}
      </div>

      {}
      <div className="health-scroll">
        {}
        {tab === "visits" &&
        <>
            {loading ?
          <div className="health-empty">
                <Globe size={32} strokeWidth={1.5} style={{ opacity: 0.3 }} />
                <p>{t("common.loading")}</p>
              </div> :
          visits.length === 0 ?
          <div className="health-empty">
                <Globe size={32} strokeWidth={1.5} style={{ opacity: 0.3 }} />
                <p style={{ fontWeight: 600, marginBottom: 0 }}>
                  {t("dapps.noVisits")}
                </p>
                <p style={{ fontSize: 11, opacity: 0.6, margin: 0 }}>
                  {t("dapps.noVisitsHint")}
                </p>
              </div> :

          <>
                {}
                <div className="health-stats-row">
                  <div
                className="health-stat"
                style={{ borderColor: "rgba(129,140,248,0.3)" }}>
                
                    <span
                  className="health-stat-value"
                  style={{ color: "#818cf8" }}>
                  
                      {visits.length}
                    </span>
                    <span className="health-stat-label">
                      {t("dapps.dappsTracked")}
                    </span>
                  </div>
                  <div
                className="health-stat"
                style={{ borderColor: "rgba(52,211,153,0.3)" }}>
                
                    <span
                  className="health-stat-value"
                  style={{ color: "#34d399" }}>
                  
                      {totalVisits}
                    </span>
                    <span className="health-stat-label">
                      {t("dapps.totalVisits")}
                    </span>
                  </div>
                  {unlimitedCount > 0 &&
              <div
                className="health-stat"
                style={{ borderColor: "rgba(239,68,68,0.3)" }}>
                
                      <span
                  className="health-stat-value"
                  style={{ color: "#ef4444" }}>
                  
                        {unlimitedCount}
                      </span>
                      <span className="health-stat-label">
                        {locale === "fr" ? "Illimitées" : "Unlimited"}
                      </span>
                    </div>
              }
                </div>

                {}
                <div className="health-filter-row">
                  {FILTER_DEFS.map((f) => {
                const count =
                f.key === "all" ? visits.length : typeCount[f.key] ?? 0;
                if (f.key !== "all" && count === 0) return null;
                const isActive = filter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    className={`health-filter-chip ${isActive ? "active" : ""}`}
                    style={
                    isActive ?
                    {
                      borderColor: f.color,
                      background: `${f.color}15`,
                      color: f.color
                    } :
                    undefined
                    }
                    onClick={() => {
                      setFilter(isActive ? "all" : f.key);
                      setShowAll(false);
                    }}>
                    
                        {f.label} ({count})
                      </button>);

              })}
                </div>

                {}
                <div className="health-entries">
                  {filtered.map((visit) =>
              <DAppRow
                key={visit.id}
                visit={visit}
                locale={locale as "en" | "fr"} />

              )}
                </div>

                {}
                {!showAll && totalFiltered > 20 &&
            <button
              type="button"
              className="health-show-more"
              onClick={() => setShowAll(true)}>
              
                    {locale === "fr" ?
              `Afficher tout (${totalFiltered})` :
              `Show all (${totalFiltered})`}
                  </button>
            }

                {}
                <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: 8,
                borderTop: "1px solid rgba(255,255,255,0.04)"
              }}>
              
                  <a
                href="https://revoke.cash"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: 11,
                  color: "var(--vk-accent)",
                  textDecoration: "none",
                  display: "flex",
                  alignItems: "center",
                  gap: 4
                }}>
                
                    <ExternalLink size={11} /> {t("dapps.revokeApprovals")}
                  </a>
                  {confirmClear ?
              <div style={{ display: "flex", gap: 4 }}>
                      <button
                  type="button"
                  className="health-filter-chip"
                  style={{
                    color: "#ef4444",
                    borderColor: "rgba(239,68,68,0.3)"
                  }}
                  onClick={() => {
                    clearAll();
                    setConfirmClear(false);
                  }}>
                  
                        {t("dapps.confirmClear")}
                      </button>
                      <button
                  type="button"
                  className="health-filter-chip"
                  onClick={() => setConfirmClear(false)}>
                  
                        {t("common.cancel")}
                      </button>
                    </div> :

              <button
                type="button"
                className="health-filter-chip"
                onClick={() => setConfirmClear(true)}
                style={{ display: "flex", alignItems: "center", gap: 4 }}>
                
                      <Trash2 size={10} /> {t("dapps.clearHistory")}
                    </button>
              }
                </div>
              </>
          }
          </>
        }

        {}
        {tab === "approvals" &&
        <>
            {!address ?
          <div className="health-empty">
                <Shield size={32} strokeWidth={1.5} style={{ opacity: 0.3 }} />
                <p style={{ fontWeight: 600, marginBottom: 0 }}>
                  {t("dapps.connectWallet")}
                </p>
                <p style={{ fontSize: 11, opacity: 0.6, margin: 0 }}>
                  {t("dapps.connectWalletHint")}
                </p>
              </div> :
          scanError === "ETHERSCAN_NO_KEY" ?
          <ApiKeySetup
            locale={locale as "en" | "fr"}
            onKeySaved={() => scanApprovals(address)} /> :

          scanLoading ?
          <div className="breach-progress">
                <div className="breach-progress-bar">
                  <div
                className="breach-progress-fill"
                style={{ width: "60%" }} />
              
                </div>
                <div className="breach-progress-text">
                  <RefreshCw size={12} className="breach-spinner" />
                  {t("dapps.scanning")}
                </div>
                <div
              style={{
                fontSize: 11,
                color: "var(--vk-text-muted)",
                opacity: 0.5
              }}>
              
                  {t("dapps.scanningHint")}
                </div>
              </div> :
          scanError ?
          <div className="health-empty">
                <AlertTriangle size={24} color="#ef4444" />
                <p style={{ color: "#ef4444", fontSize: 13 }}>{scanError}</p>
                <button
              type="button"
              className="breach-rescan-btn"
              onClick={() => scanApprovals(address)}>
              
                  <RefreshCw size={12} /> {t("dapps.retry")}
                </button>
              </div> :
          approvals.length === 0 ?
          <>
                {}
                <div className="breach-summary">
                  <div
                className="breach-summary-card"
                style={{ borderColor: "rgba(52,211,153,0.3)" }}>
                
                    <Shield size={24} color="#34d399" />
                    <div>
                      <div
                    className="breach-summary-title"
                    style={{ color: "#34d399" }}>
                    
                        {t("dapps.noApprovals")}
                      </div>
                      <div className="breach-summary-hint">
                        {t("dapps.noApprovalsHint")}
                      </div>
                    </div>
                  </div>
                </div>
                <button
              type="button"
              className="breach-rescan-btn"
              onClick={() => scanApprovals(address)}>
              
                  <Search size={12} /> {t("dapps.rescan")}
                </button>
              </> :

          <>
                {}
                <div className="breach-summary">
                  <div
                className="breach-summary-card"
                style={{
                  borderColor:
                  unlimitedCount > 0 ?
                  "rgba(239,68,68,0.3)" :
                  "rgba(52,211,153,0.3)"
                }}>
                
                    {unlimitedCount > 0 ?
                <AlertTriangle size={24} color="#ef4444" /> :

                <Shield size={24} color="#34d399" />
                }
                    <div style={{ flex: 1 }}>
                      <div
                    className="breach-summary-title"
                    style={{
                      color: unlimitedCount > 0 ? "#ef4444" : "#34d399"
                    }}>
                    
                        {unlimitedCount > 0 ?
                    `${unlimitedCount} ${t("dapps.unlimitedApprovals")}` :
                    t("dapps.allSafe")}
                      </div>
                      <div className="breach-summary-hint">
                        {approvals.length} {t("dapps.totalApprovals")}
                        {unlimitedCount > 0 && ` · ${t("dapps.revokeAdvice")}`}
                      </div>
                    </div>
                  </div>
                </div>

                {}
                <div className="health-stats-row">
                  <div
                className="health-stat"
                style={{ borderColor: "rgba(239,68,68,0.3)" }}>
                
                    <span
                  className="health-stat-value"
                  style={{ color: "#ef4444" }}>
                  
                      {unlimitedCount}
                    </span>
                    <span className="health-stat-label">
                      {locale === "fr" ? "Illimitées" : "Unlimited"}
                    </span>
                  </div>
                  <div
                className="health-stat"
                style={{ borderColor: "rgba(52,211,153,0.3)" }}>
                
                    <span
                  className="health-stat-value"
                  style={{ color: "#34d399" }}>
                  
                      {approvals.length - unlimitedCount}
                    </span>
                    <span className="health-stat-label">
                      {locale === "fr" ? "Limitées" : "Limited"}
                    </span>
                  </div>
                  <div
                className="health-stat"
                style={{ borderColor: "rgba(129,140,248,0.3)" }}>
                
                    <span
                  className="health-stat-value"
                  style={{ color: "#818cf8" }}>
                  
                      {approvals.length}
                    </span>
                    <span className="health-stat-label">Total</span>
                  </div>
                </div>

                {}
                {unlimitedCount > 0 &&
            <>
                    <div className="breach-section-title">
                      <AlertTriangle size={12} />
                      {locale === "fr" ?
                "Approbations illimitées" :
                "Unlimited Approvals"}
                    </div>
                    <div className="health-entries">
                      {approvals.
                filter((a) => a.isUnlimited).
                map((a, i) =>
                <ApprovalRow
                  key={`u-${i}`}
                  approval={a}
                  locale={locale as "en" | "fr"}
                  t={t} />

                )}
                    </div>
                  </>
            }

                {}
                {approvals.length - unlimitedCount > 0 &&
            <>
                    <div
                className="breach-section-title"
                style={{ color: "#34d399" }}>
                
                      <Shield size={12} />
                      {locale === "fr" ?
                "Approbations limitées" :
                "Limited Approvals"}
                    </div>
                    <div className="health-entries">
                      {approvals.
                filter((a) => !a.isUnlimited).
                map((a, i) =>
                <ApprovalRow
                  key={`l-${i}`}
                  approval={a}
                  locale={locale as "en" | "fr"}
                  t={t} />

                )}
                    </div>
                  </>
            }

                {}
                <button
              type="button"
              className="breach-rescan-btn"
              onClick={() => scanApprovals(address)}>
              
                  <RefreshCw size={12} /> {t("dapps.rescan")}
                </button>
              </>
          }
          </>
        }
      </div>
    </div>);

}



function DAppRow({ visit, locale }: {visit: DAppVisit;locale: "en" | "fr";}) {
  return (
    <div className="health-entry-row" style={{ cursor: "default" }}>
      {}
      <div
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.06)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 16,
          flexShrink: 0
        }}>
        
        {visit.icon}
      </div>

      {}
      <div className="health-entry-info">
        <div
          className="health-entry-title"
          style={{ display: "flex", alignItems: "center", gap: 6 }}>
          
          {visit.name}
          <span
            style={{
              fontSize: 8,
              fontWeight: 600,
              color: "#818cf8",
              background: "rgba(129,140,248,0.12)",
              padding: "1px 5px",
              borderRadius: 999,
              letterSpacing: 0.3,
              textTransform: "uppercase"
            }}>
            
            {typeLabel(visit.type, locale)}
          </span>
        </div>
        <div className="health-entry-user">
          {visit.domain} · {visit.visitCount}{" "}
          {locale === "fr" ? "visites" : "visits"}
        </div>
        {visit.wallet &&
        <div
          style={{
            fontSize: 10,
            color: "var(--vk-text-muted)",
            opacity: 0.5,
            fontFamily: "monospace",
            marginTop: 1
          }}>
          
            {visit.wallet.slice(0, 6)}…{visit.wallet.slice(-4)}
          </div>
        }
      </div>

      {}
      <div
        style={{
          fontSize: 10,
          color: "var(--vk-text-muted)",
          opacity: 0.6,
          whiteSpace: "nowrap"
        }}>
        
        {timeAgo(visit.lastVisit, locale)}
      </div>
    </div>);

}



function ApprovalRow({
  approval,
  locale,
  t




}: {approval: TokenApproval;locale: "en" | "fr";t: (k: string) => string;}) {
  const addr = approval.spenderAddress;
  return (
    <div className="health-entry-row" style={{ cursor: "default" }}>
      <div className="health-entry-info">
        <div
          className="health-entry-title"
          style={{ display: "flex", alignItems: "center", gap: 6 }}>
          
          {approval.tokenSymbol}
          {approval.isUnlimited &&
          <span
            style={{
              fontSize: 8,
              fontWeight: 700,
              letterSpacing: 0.3,
              color: "#ef4444",
              background: "rgba(239,68,68,0.12)",
              padding: "1px 5px",
              borderRadius: 999
            }}>
            
              {locale === "fr" ? "ILLIMITÉ" : "UNLIMITED"}
            </span>
          }
          <span
            style={{
              fontSize: 8,
              fontWeight: 500,
              letterSpacing: 0.3,
              color: "var(--vk-text-muted)",
              background: "rgba(255,255,255,0.04)",
              padding: "1px 5px",
              borderRadius: 999
            }}>
            
            {approval.chainName}
          </span>
        </div>
        <div className="health-entry-user">
          {approval.spenderName || `${addr.slice(0, 10)}…${addr.slice(-6)}`}
        </div>
      </div>

      {}
      <a
        href={`https://revoke.cash/address/${addr}?chainId=${approval.chainId}`}
        target="_blank"
        rel="noopener noreferrer"
        className="health-score-badge"
        style={{
          background: approval.isUnlimited ?
          "rgba(239,68,68,0.12)" :
          "rgba(52,211,153,0.12)",
          color: approval.isUnlimited ? "#ef4444" : "#34d399",
          textDecoration: "none",
          fontSize: 10,
          display: "flex",
          alignItems: "center",
          gap: 3
        }}>
        
        <ExternalLink size={10} />
        {t("dapps.revoke")}
      </a>
    </div>);

}



function ApiKeySetup({
  locale,
  onKeySaved



}: {locale: "en" | "fr";onKeySaved: () => void;}) {
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!key.trim()) return;
    setSaving(true);
    await setEtherscanApiKey(key);
    setSaving(false);
    onKeySaved();
  };

  return (
    <>
      {}
      <div className="breach-intro">
        <Key size={16} style={{ color: "var(--vk-accent)" }} />
        <div>
          <strong>
            {locale === "fr" ?
            "Clé API Etherscan requise" :
            "Etherscan API key required"}
          </strong>
          <br />
          {locale === "fr" ?
          "Pour scanner vos approbations on-chain, VaultKeepR a besoin d'une clé API Etherscan. C'est gratuit (100k appels/jour)." :
          "To scan your on-chain approvals, VaultKeepR needs an Etherscan API key. It's free (100k calls/day)."}
        </div>
      </div>

      {}
      <a
        href="https://etherscan.io/myapikey"
        target="_blank"
        rel="noopener noreferrer"
        className="breach-start-btn"
        style={{ textDecoration: "none" }}>
        
        <ExternalLink size={14} />
        {locale === "fr" ?
        "Obtenir une clé gratuite sur etherscan.io" :
        "Get a free key on etherscan.io"}
      </a>

      {}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <input
          type="text"
          placeholder={
          locale === "fr" ?
          "Coller votre clé API ici…" :
          "Paste your API key here…"
          }
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSave()}
          style={{
            width: "100%",
            padding: "12px 14px",
            fontSize: 13,
            fontFamily: "monospace",
            background: "rgba(255,255,255,0.03)",
            color: "var(--vk-text)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 10,
            outline: "none",
            boxSizing: "border-box",
            letterSpacing: 0.5
          }} />
        
        <button
          type="button"
          className="breach-rescan-btn"
          onClick={handleSave}
          disabled={!key.trim() || saving}
          style={{ opacity: !key.trim() ? 0.3 : 1, fontWeight: 600 }}>
          
          {saving ?
          <RefreshCw size={12} className="breach-spinner" /> :

          <Search size={12} />
          }
          {saving ?
          locale === "fr" ?
          "Sauvegarde…" :
          "Saving…" :
          locale === "fr" ?
          "Sauvegarder et scanner" :
          "Save & scan"}
        </button>
      </div>

      <div
        style={{
          fontSize: 10,
          color: "var(--vk-text-muted)",
          textAlign: "center",
          opacity: 0.4
        }}>
        
        {locale === "fr" ?
        "Stockée uniquement en local · Jamais transmise" :
        "Stored locally only · Never transmitted"}
      </div>
    </>);

}