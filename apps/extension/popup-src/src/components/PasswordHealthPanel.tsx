import { useMemo, useState } from "react";
import { ChevronRight, AlertTriangle, Lock } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useDemoMode } from "../context/DemoContext";
import { maskUsername } from "../lib/demo";
import {
  analyzeVaultHealth,
  type PasswordStrength,
  type PasswordHealthEntry } from
"@vaultkeepr/core";



function getScoreColor(score: number): string {
  if (score >= 75) return "#22c55e";
  if (score >= 50) return "#3b82f6";
  if (score >= 25) return "#f59e0b";
  return "#ef4444";
}

const STRENGTH_CFG: Record<PasswordStrength, {color: string;bg: string;label: string;}> = {
  critical: { color: "#ef4444", bg: "rgba(239,68,68,0.12)", label: "Critical" },
  weak: { color: "#f59e0b", bg: "rgba(245,158,11,0.12)", label: "Weak" },
  fair: { color: "#3b82f6", bg: "rgba(59,130,246,0.12)", label: "Fair" },
  strong: { color: "#22c55e", bg: "rgba(34,197,94,0.12)", label: "Strong" }
};

function ScoreRing({ score, size = 100 }: {score: number;size?: number;}) {
  const strokeWidth = 5;
  const r = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - score / 100 * circ;
  const color = getScoreColor(score);

  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={strokeWidth} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={color} strokeWidth={strokeWidth}
        strokeDasharray={`${circ}`} strokeDashoffset={offset}
        strokeLinecap="round"
        style={{ transition: "stroke-dashoffset 0.8s ease" }} />
      
      {}
    </svg>);

}



type FilterKey = PasswordStrength | "reused" | "expired" | "twoFactorMissing" | "unsecureWebsites" | null;

const FILTERS: {key: FilterKey;label: string;color: string;}[] = [
{ key: null, label: "All", color: "var(--vk-text)" },
{ key: "critical", label: "Critical", color: "#ef4444" },
{ key: "weak", label: "Weak", color: "#f59e0b" },
{ key: "fair", label: "Fair", color: "#3b82f6" },
{ key: "strong", label: "Strong", color: "#22c55e" },
{ key: "reused", label: "Reused", color: "#a855f7" },
{ key: "expired", label: "Expired", color: "#f97316" },
{ key: "twoFactorMissing", label: "2FA Missing", color: "#f59e0b" },
{ key: "unsecureWebsites", label: "Unsecure", color: "#ef4444" }];




export function PasswordHealthPanel({ onClose }: {onClose: () => void;}) {
  const { entries, setSelectedEntryId, setSettingsOpen, filteredEntries: allEntries } = useVault();
  const { isDemoMode } = useDemoMode();
  const report = useMemo(() => analyzeVaultHealth(entries as any), [entries]);

  const [filter, setFilter] = useState<FilterKey>(null);
  const [showAll, setShowAll] = useState(false);

  const filteredEntries = useMemo(() => {
    let list = report.entries;
    if (filter === "reused") list = list.filter((e) => e.reusedWith.length > 0);else
    if (filter === "expired") list = list.filter((e) => e.expired);else
    if (filter === "twoFactorMissing") list = list.filter((e) => e.twoFactorMissing);else
    if (filter === "unsecureWebsites") list = list.filter((e) => e.unsecureUrl);else
    if (filter) list = list.filter((e) => e.strength === filter);
    list = [...list].sort((a, b) => a.score - b.score);
    return showAll ? list : list.slice(0, 20);
  }, [report, filter, showAll]);

  const totalFiltered = useMemo(() => {
    if (filter === "reused") return report.entries.filter((e) => e.reusedWith.length > 0).length;
    if (filter === "expired") return report.entries.filter((e) => e.expired).length;
    if (filter === "twoFactorMissing") return report.entries.filter((e) => e.twoFactorMissing).length;
    if (filter === "unsecureWebsites") return report.entries.filter((e) => e.unsecureUrl).length;
    if (filter) return report.entries.filter((e) => e.strength === filter).length;
    return report.entries.length;
  }, [report, filter]);

  const getSiteLabel = (entry: PasswordHealthEntry) => {
    if (isDemoMode) return "Demo Account";
    if (entry.url) {
      try {return new URL(entry.url.startsWith("http") ? entry.url : `https://${entry.url}`).hostname.replace(/^www\./, "");}
      catch {return entry.url;}
    }
    return entry.username || "—";
  };

  const handleEntryClick = (entryId: string) => {
    const entry = allEntries.find((e) => e.id === entryId);
    if (entry) {
      setSelectedEntryId(entryId);
      setSettingsOpen(false);
      onClose();
    }
  };

  const color = getScoreColor(report.overallScore);

  return (
    <div className="password-health-panel">
      {}
      <div className="health-header">
        <button type="button" className="btn-icon" onClick={onClose}>
          <ChevronRight size={18} style={{ transform: "rotate(180deg)" }} />
        </button>
        <h3 className="health-title">Password Health</h3>
      </div>

      <div className="health-scroll">
        {report.stats.total === 0 ?
        <div className="health-empty">
            <Lock size={32} strokeWidth={1.5} style={{ opacity: 0.3 }} />
            <p>No credentials to analyze.</p>
          </div> :

        <>
            {}
            <div className="health-score-section">
              <div className="health-ring-wrap">
                <ScoreRing score={report.overallScore} size={90} />
                <div className="health-ring-label">
                  <span className="health-ring-value" style={{ color }}>{report.overallScore}</span>
                  <span className="health-ring-sub">/ 100</span>
                </div>
              </div>
              <div className="health-score-info">
                <div className="health-score-title">Vault Health</div>
                <div className="health-score-hint">
                  {report.overallScore >= 75 ?
                "Your passwords are generally strong." :
                report.overallScore >= 50 ?
                "Some improvements recommended." :
                report.overallScore >= 25 ?
                "Warning: several weak passwords." :

                <div style={{ display: "flex", alignItems: "center", gap: 4, color: "#ef4444" }}>
                        <AlertTriangle size={12} />
                        Many critical passwords!
                      </div>
                }
                </div>
              </div>
            </div>

            {}
            <div className="health-stats-row">
              <div className="health-stat" style={{ borderColor: "rgba(239,68,68,0.3)" }}>
                <span className="health-stat-value" style={{ color: "#ef4444" }}>{report.stats.critical}</span>
                <span className="health-stat-label">Critical</span>
              </div>
              <div className="health-stat" style={{ borderColor: "rgba(245,158,11,0.3)" }}>
                <span className="health-stat-value" style={{ color: "#f59e0b" }}>{report.stats.weak}</span>
                <span className="health-stat-label">Weak</span>
              </div>
              <div className="health-stat" style={{ borderColor: "rgba(59,130,246,0.3)" }}>
                <span className="health-stat-value" style={{ color: "#3b82f6" }}>{report.stats.fair}</span>
                <span className="health-stat-label">Fair</span>
              </div>
              <div className="health-stat" style={{ borderColor: "rgba(34,197,94,0.3)" }}>
                <span className="health-stat-value" style={{ color: "#22c55e" }}>{report.stats.strong}</span>
                <span className="health-stat-label">Strong</span>
              </div>
              {report.stats.reused > 0 &&
            <div className="health-stat" style={{ borderColor: "rgba(168,85,247,0.3)" }}>
                  <span className="health-stat-value" style={{ color: "#a855f7" }}>{report.stats.reused}</span>
                  <span className="health-stat-label">Reused</span>
                </div>
            }
              {report.stats.expired > 0 &&
            <div className="health-stat" style={{ borderColor: "rgba(249,115,22,0.3)" }}>
                  <span className="health-stat-value" style={{ color: "#f97316" }}>{report.stats.expired}</span>
                  <span className="health-stat-label">Expired</span>
                </div>
            }
              {report.stats.twoFactorMissing > 0 &&
            <div className="health-stat" style={{ borderColor: "rgba(245,158,11,0.3)" }}>
                  <span className="health-stat-value" style={{ color: "#f59e0b" }}>{report.stats.twoFactorMissing}</span>
                  <span className="health-stat-label">2FA Missing</span>
                </div>
            }
              {report.stats.unsecureWebsites > 0 &&
            <div className="health-stat" style={{ borderColor: "rgba(239,68,68,0.3)" }}>
                  <span className="health-stat-value" style={{ color: "#ef4444" }}>{report.stats.unsecureWebsites}</span>
                  <span className="health-stat-label">Unsecure</span>
                </div>
            }
            </div>

            {}
            <div className="health-filter-row">
              {FILTERS.map((f) => {
              const isActive = filter === f.key;
              return (
                <button
                  key={f.key ?? "all"}
                  type="button"
                  className={`health-filter-chip ${isActive ? "active" : ""}`}
                  style={isActive ? { borderColor: f.color, background: `${f.color}15`, color: f.color } : undefined}
                  onClick={() => {setFilter(isActive ? null : f.key);setShowAll(false);}}>
                  
                    {f.label}
                  </button>);

            })}
            </div>

            {}
            <div className="health-entries">
              {filteredEntries.map((entry) => {
              const cfg = STRENGTH_CFG[entry.strength];
              return (
                <button
                  key={entry.entryId}
                  type="button"
                  className="health-entry-row"
                  onClick={() => handleEntryClick(entry.entryId)}>
                  
                    <div className="health-entry-info">
                      <div className="health-entry-title">{getSiteLabel(entry)}</div>
                      {entry.username && <div className="health-entry-user">{isDemoMode ? maskUsername(entry.username) : entry.username}</div>}
                      {entry.issues.length > 0 &&
                    <div className="health-entry-issue">
                          <AlertTriangle size={10} />
                          {entry.issues[0]}
                        </div>
                    }
                    </div>
                    <div className="health-score-badge" style={{ background: cfg.bg, color: cfg.color }}>
                      {entry.score}
                    </div>
                  </button>);

            })}
            </div>

            {}
            {!showAll && totalFiltered > 20 &&
          <button type="button" className="health-show-more" onClick={() => setShowAll(true)}>
                Show all ({totalFiltered})
              </button>
          }
          </>
        }
      </div>
    </div>);

}