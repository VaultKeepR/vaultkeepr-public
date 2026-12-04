import { useState, useCallback, useRef, useEffect } from "react";
import { Shield, ChevronRight, AlertTriangle, CheckCircle, Loader, BrainCircuit, ExternalLink, Copy, Eye, EyeOff, Mail, Plus, X } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useDemoMode } from "../context/DemoContext";
import { useLocale } from "../context/LocaleContext";
import { maskUsername } from "../lib/demo";
import {
  checkVaultBreaches,
  checkEmailBreaches,
  type BreachResult,
  type BreachReport,
  type EmailBreachReport } from
"@vaultkeepr/core";



function BreachDetailView({
  result,
  entry,
  onBack,
  isDemoMode





}: {result: BreachResult;entry: any;onBack: () => void;isDemoMode: boolean;}) {
  const { locale } = useLocale();
  const isFr = locale === "fr";
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const siteLabel = (() => {
    if (isDemoMode) return "demo.example.com";
    if (result.url) {
      try {return new URL(result.url.startsWith("http") ? result.url : `https://${result.url}`).hostname.replace(/^www\./, "");}
      catch {return result.url;}
    }
    return "—";
  })();

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(null), 1500);
    });
  };

  return (
    <div style={{ padding: "0 16px 16px" }}>
      {}
      <button
        type="button"
        onClick={onBack}
        style={{
          display: "flex", alignItems: "center", gap: 4,
          background: "none", border: "none", color: "var(--vk-text-muted)",
          cursor: "pointer", fontSize: 12, padding: "8px 0", marginBottom: 4
        }}>
        
        <ChevronRight size={14} style={{ transform: "rotate(180deg)" }} />
        {isFr ? "Retour aux résultats" : "Back to results"}
      </button>

      {}
      <div style={{
        display: "flex", alignItems: "center", gap: 10, padding: "12px 14px",
        background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)",
        borderRadius: 12, marginBottom: 12
      }}>
        <AlertTriangle size={24} stroke="#ef4444" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--vk-text)" }}>{siteLabel}</div>
          <div style={{ fontSize: 11, color: "#ef4444", fontWeight: 600, marginTop: 2 }}>
            {isFr ?
            `Mot de passe exposé ${result.breachCount.toLocaleString()} fois` :
            `Password exposed ${result.breachCount.toLocaleString()} times`}
          </div>
        </div>
        <div style={{
          fontSize: 18, fontWeight: 800, color: "#ef4444",
          background: "rgba(239,68,68,0.1)", padding: "4px 10px", borderRadius: 8
        }}>
          {result.breachCount.toLocaleString()}×
        </div>
      </div>

      {}
      <div style={{
        background: "var(--vk-surface)", border: "1px solid var(--vk-border)",
        borderRadius: 10, padding: "10px 12px", marginBottom: 12
      }}>
        {}
        <div style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 600, color: "var(--vk-text-muted)", textTransform: "uppercase", marginBottom: 2 }}>
            {isFr ? "Identifiant" : "Username"}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 13, color: "var(--vk-text)", flex: 1 }}>
              {isDemoMode ? maskUsername(result.username || "") : result.username || "—"}
            </span>
            {result.username &&
            <button
              type="button"
              onClick={() => copyText(result.username!, "username")}
              style={{ background: "none", border: "none", cursor: "pointer", padding: 2 }}>
              
                <Copy size={13} color={copied === "username" ? "#22c55e" : "var(--vk-text-muted)"} />
              </button>
            }
          </div>
        </div>

        {}
        <div>
          <div style={{ fontSize: 10, fontWeight: 600, color: "var(--vk-text-muted)", textTransform: "uppercase", marginBottom: 2 }}>
            {isFr ? "Mot de passe" : "Password"}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 13, color: "var(--vk-text)", flex: 1, fontFamily: "monospace", letterSpacing: showPassword ? 0 : 2 }}>
              {isDemoMode ? "••••••••" : showPassword ? entry?.password || "—" : "••••••••••"}
            </span>
            {!isDemoMode && entry?.password &&
            <>
                <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                style={{ background: "none", border: "none", cursor: "pointer", padding: 2 }}>
                
                  {showPassword ? <EyeOff size={13} color="var(--vk-text-muted)" /> : <Eye size={13} color="var(--vk-text-muted)" />}
                </button>
                <button
                type="button"
                onClick={() => copyText(entry.password, "password")}
                style={{ background: "none", border: "none", cursor: "pointer", padding: 2 }}>
                
                  <Copy size={13} color={copied === "password" ? "#22c55e" : "var(--vk-text-muted)"} />
                </button>
              </>
            }
          </div>
        </div>

        {}
        {result.url &&
        <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--vk-border)" }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: "var(--vk-text-muted)", textTransform: "uppercase", marginBottom: 2 }}>URL</div>
            <a
            href={result.url.startsWith("http") ? result.url : `https://${result.url}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontSize: 12, color: "var(--vk-accent)", display: "flex", alignItems: "center", gap: 4, textDecoration: "none" }}>
            
              {siteLabel}
              <ExternalLink size={10} />
            </a>
          </div>
        }
      </div>

      <style>{`
        @keyframes vk-spin { to { transform: rotate(360deg) } }
        .spin-animation { animation: vk-spin 1s linear infinite; }
      `}</style>
    </div>);

}



export function BreachScannerPanel({ onClose }: {onClose: () => void;}) {
  const { entries, filteredEntries: allEntries } = useVault();
  const { isDemoMode } = useDemoMode();
  const { locale } = useLocale();
  const isFr = locale === "fr";

  const [scanning, setScanning] = useState(false);
  const [report, setReport] = useState<BreachReport | null>(null);
  const [liveResults, setLiveResults] = useState<BreachResult[]>([]);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const abortRef = useRef<AbortController | null>(null);
  const [selectedBreach, setSelectedBreach] = useState<BreachResult | null>(null);


  const [monitoredEmails, setMonitoredEmails] = useState<string[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [emailScanning, setEmailScanning] = useState(false);
  const [emailReport, setEmailReport] = useState<EmailBreachReport | null>(null);

  const [emailConsentOpen, setEmailConsentOpen] = useState(false);
  const emailAbortRef = useRef<AbortController | null>(null);


  useEffect(() => {
    chrome.storage?.local?.get("vaultKeeperMonitoredEmails", (data) => {
      if (data?.vaultKeeperMonitoredEmails) {
        setMonitoredEmails(data.vaultKeeperMonitoredEmails as string[]);
      }
    });
  }, []);

  const saveMonitoredEmails = (emails: string[]) => {
    setMonitoredEmails(emails);
    chrome.storage?.local?.set({ vaultKeeperMonitoredEmails: emails });
  };

  const addEmail = () => {
    const email = newEmail.trim();
    if (!email || !email.includes("@")) return;
    if (monitoredEmails.includes(email)) return;
    saveMonitoredEmails([...monitoredEmails, email]);
    setNewEmail("");
  };

  const removeEmail = (email: string) => {
    saveMonitoredEmails(monitoredEmails.filter((e) => e !== email));
  };

  const startEmailScan = useCallback(async () => {
    if (monitoredEmails.length === 0) return;


    const consent = await new Promise<boolean>((resolve) => {
      chrome.storage?.local?.get("vk_email_breach_consent", (r) => {
        resolve(r?.vk_email_breach_consent === true);
      });
    });
    if (!consent) {
      setEmailConsentOpen(true);
      return;
    }
    runEmailScan();
  }, [monitoredEmails]);

  const runEmailScan = useCallback(async () => {
    if (monitoredEmails.length === 0) return;
    const ac = new AbortController();
    emailAbortRef.current = ac;
    setEmailScanning(true);
    setEmailReport(null);

    try {
      const result = await checkEmailBreaches(monitoredEmails, {
        signal: ac.signal
      });
      if (!ac.signal.aborted) setEmailReport(result);
    } catch {

    } finally {
      setEmailScanning(false);
      emailAbortRef.current = null;
    }
  }, [monitoredEmails]);


  const confirmEmailConsent = () => {
    chrome.storage?.local?.set({ vk_email_breach_consent: true });
    setEmailConsentOpen(false);
    runEmailScan();
  };

  const getSiteLabel = (result: BreachResult) => {
    if (isDemoMode) return "Demo Leak Source";
    if (result.url) {
      try {return new URL(result.url.startsWith("http") ? result.url : `https://${result.url}`).hostname.replace(/^www\./, "");}
      catch {return result.url;}
    }
    return result.username || "—";
  };

  const startScan = useCallback(async () => {
    const ac = new AbortController();
    abortRef.current = ac;
    setScanning(true);
    setReport(null);
    setLiveResults([]);
    setProgress({ current: 0, total: 0 });
    setSelectedBreach(null);

    try {
      const result = await checkVaultBreaches(entries, {
        signal: ac.signal,
        delayMs: 1500,
        onProgress: (res, idx, total) => {
          setLiveResults((prev) => [...prev, res]);
          setProgress({ current: idx + 1, total });
        }
      });
      if (!ac.signal.aborted) setReport(result);
    } catch {

    } finally {
      setScanning(false);
      abortRef.current = null;
    }
  }, [entries]);

  const stopScan = () => {
    abortRef.current?.abort();
    setScanning(false);
  };

  const handleEntryClick = (result: BreachResult) => {
    setSelectedBreach(result);
  };

  const breachedResults = (report?.results ?? liveResults).filter((r) => r.breachCount > 0);
  const safeResults = (report?.results ?? liveResults).filter((r) => r.checked && r.breachCount === 0);


  if (selectedBreach) {
    const entry = (allEntries as any[]).find((e) => e.id === selectedBreach.entryId);
    return (
      <div className="password-health-panel">
        <div className="health-header">
          <button type="button" className="btn-icon" onClick={onClose}>
            <ChevronRight size={18} style={{ transform: "rotate(180deg)" }} />
          </button>
          <h3 className="health-title">{isFr ? "Détail de la fuite" : "Breach Detail"}</h3>
        </div>
        <div className="health-scroll">
          <BreachDetailView
            result={selectedBreach}
            entry={entry}
            onBack={() => setSelectedBreach(null)}
            isDemoMode={isDemoMode} />
          
        </div>
      </div>);

  }

  return (
    <div className="password-health-panel">
      {}
      <div className="health-header">
        <button type="button" className="btn-icon" onClick={onClose}>
          <ChevronRight size={18} style={{ transform: "rotate(180deg)" }} />
        </button>
        <h3 className="health-title">{isFr ? "Scanner de Fuites" : "Breach Scanner"}</h3>
      </div>

      <div className="health-scroll">
        {}
        <div className="breach-intro" style={{ borderBottom: "1px solid var(--vk-border)", paddingBottom: 14, marginBottom: 14 }}>
          <Mail size={20} stroke="var(--vk-text-muted)" />
          <div style={{ flex: 1 }}>
            <p style={{ margin: "0 0 4px" }}>
              {isFr ?
              <>Vérifiez si vos adresses email apparaissent dans des fuites de données (via <strong>LeakCheck</strong> et <strong>HIBP</strong>).</> :
              <>Check if your email addresses have appeared in data breaches (via <strong>LeakCheck</strong> and <strong>HIBP</strong>).</>}
            </p>
            <span style={{ fontSize: 10, color: "var(--vk-text-muted)" }}>
              {isFr ?
              "L'email est envoyé à LeakCheck.io pour vérification." :
              "Your email is sent to LeakCheck.io for verification."}
            </span>
          </div>
        </div>

        {}
        <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
          <input
            type="email"
            className="add-input-seamless"
            placeholder={isFr ? "votre@email.com" : "your@email.com"}
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addEmail()}
            style={{ flex: 1, fontSize: 12, padding: "6px 10px" }} />
          
          <button
            type="button"
            onClick={addEmail}
            style={{
              width: 30, height: 30, borderRadius: 8, border: "1px solid rgba(129,140,248,0.3)",
              background: "var(--vk-accent-soft)", color: "var(--vk-accent)", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center"
            }}>
            
            <Plus size={14} />
          </button>
        </div>

        {monitoredEmails.length > 0 &&
        <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 12 }}>
            {monitoredEmails.map((email) => {
            const emailRes = emailReport?.results?.find((r) => r.email === email);
            const isBreached = emailRes?.found;
            return (
              <div key={email} style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "5px 8px", borderRadius: 6,
                background: isBreached ? "rgba(239,68,68,0.06)" : emailRes?.checked ? "rgba(34,197,94,0.04)" : "rgba(255,255,255,0.02)",
                border: `1px solid ${isBreached ? "rgba(239,68,68,0.15)" : "rgba(255,255,255,0.04)"}`,
                fontSize: 12
              }}>
                  <span style={{ flex: 1, color: "var(--vk-text)", fontSize: 11 }}>{email}</span>
                  {isBreached &&
                <span style={{ fontSize: 10, color: "#ef4444", fontWeight: 600 }}>
                      {emailRes!.breachCount}×
                    </span>
                }
                  {emailRes?.checked && !isBreached &&
                <CheckCircle size={12} stroke="#22c55e" />
                }
                  <button
                  type="button"
                  onClick={() => removeEmail(email)}
                  style={{ background: "none", border: "none", cursor: "pointer", padding: 2, color: "var(--vk-text-muted)" }}>
                  
                    <X size={12} />
                  </button>
                </div>);

          })}
          </div>
        }

        {monitoredEmails.length > 0 && !emailScanning &&
        <button type="button" className="breach-start-btn" onClick={startEmailScan} style={{ marginBottom: 14, background: "rgba(129,140,248,0.08)", borderColor: "rgba(129,140,248,0.3)", color: "#818cf8" }}>
            <Mail size={14} />
            {isFr ? "Scanner les emails" : "Scan Emails"}
          </button>
        }

        {}
        {emailConsentOpen &&
        <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, border: "1px solid rgba(245,158,11,0.4)", background: "rgba(245,158,11,0.08)" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <AlertTriangle size={16} stroke="#f59e0b" style={{ marginTop: 2, flexShrink: 0 }} />
              <div style={{ fontSize: 12, lineHeight: 1.5, color: "var(--vk-text)" }}>
                {isFr ?
              "Pour vérifier les fuites, vos adresses email complètes sont envoyées à leakcheck.io (un service tiers). Aucune autre donnée n'est transmise." :
              "To check for breaches, your full email addresses are sent to leakcheck.io (a third-party service). No other data is transmitted."}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button type="button" className="breach-start-btn" onClick={confirmEmailConsent} style={{ flex: 1, background: "rgba(52,211,153,0.12)", borderColor: "rgba(52,211,153,0.4)", color: "#34d399" }}>
                {isFr ? "J'accepte" : "I agree"}
              </button>
              <button type="button" className="breach-start-btn" onClick={() => setEmailConsentOpen(false)} style={{ flex: 1, background: "rgba(100,116,139,0.1)", borderColor: "rgba(100,116,139,0.3)", color: "var(--vk-text-muted)" }}>
                {isFr ? "Annuler" : "Cancel"}
              </button>
            </div>
          </div>
        }

        {emailScanning &&
        <div className="breach-progress" style={{ marginBottom: 14 }}>
            <div className="breach-progress-text">
              <Loader size={12} className="breach-spinner" />
              {isFr ? "Scan des emails en cours…" : "Scanning emails…"}
            </div>
          </div>
        }

        {emailReport &&
        <div className="breach-summary" style={{ marginBottom: 14 }}>
            <div className="breach-summary-card" style={{ borderColor: emailReport.breachedCount > 0 ? "rgba(239,68,68,0.4)" : "rgba(34,197,94,0.4)" }}>
              {emailReport.breachedCount > 0 ?
            <>
                  <AlertTriangle size={20} stroke="#ef4444" />
                  <div>
                    <div className="breach-summary-title" style={{ color: "#ef4444", fontSize: 12 }}>
                      {isFr ?
                  `${emailReport.breachedCount} email${emailReport.breachedCount > 1 ? "s" : ""} compromis` :
                  `${emailReport.breachedCount} email${emailReport.breachedCount > 1 ? "s" : ""} breached`}
                    </div>
                  </div>
                </> :

            <>
                  <CheckCircle size={20} stroke="#22c55e" />
                  <div>
                    <div className="breach-summary-title" style={{ color: "#22c55e", fontSize: 12 }}>
                      {isFr ? "Aucun email compromis" : "No emails breached"}
                    </div>
                  </div>
                </>
            }
            </div>
          </div>
        }

        {}
        <div className="breach-intro">
          <Shield size={20} stroke="var(--vk-text-muted)" />
          <p>
            {isFr ?
            <>Vérifiez si vos mots de passe apparaissent dans des fuites de données connues via <strong>Have I Been Pwned</strong> (k-anonymity — aucun mot de passe ne quitte votre appareil).</> :
            <>Check if your passwords have appeared in known data breaches using <strong>Have I Been Pwned</strong> (k-anonymity — no passwords leave your device).</>}
          </p>
        </div>

        {}
        {!scanning && !report &&
        <button type="button" className="breach-start-btn" onClick={startScan}>
            <Shield size={16} />
            {isFr ? "Lancer le scan" : "Start Scan"}
          </button>
        }

        {scanning &&
        <div className="breach-progress">
            <div className="breach-progress-bar">
              <div
              className="breach-progress-fill"
              style={{ width: `${progress.total > 0 ? progress.current / progress.total * 100 : 0}%` }} />
            
            </div>
            <div className="breach-progress-text">
              <Loader size={12} className="breach-spinner" />
              {isFr ? `Scan ${progress.current} / ${progress.total}…` : `Scanning ${progress.current} / ${progress.total}…`}
            </div>
            <button type="button" className="breach-stop-btn" onClick={stopScan}>
              {isFr ? "Arrêter" : "Stop"}
            </button>
          </div>
        }

        {}
        {report &&
        <div className="breach-summary">
            <div className="breach-summary-card" style={{ borderColor: breachedResults.length > 0 ? "rgba(239,68,68,0.4)" : "rgba(34,197,94,0.4)" }}>
              {breachedResults.length > 0 ?
            <>
                  <AlertTriangle size={24} stroke="#ef4444" />
                  <div>
                    <div className="breach-summary-title" style={{ color: "#ef4444" }}>
                      {isFr ?
                  `${breachedResults.length} mot${breachedResults.length > 1 ? "s" : ""} de passe compromis` :
                  `${breachedResults.length} password${breachedResults.length > 1 ? "s" : ""} breached`}
                    </div>
                    <div className="breach-summary-hint">
                      {isFr ? "Changez ces mots de passe immédiatement." : "Change these passwords immediately."}
                    </div>
                  </div>
                </> :

            <>
                  <CheckCircle size={24} stroke="#22c55e" />
                  <div>
                    <div className="breach-summary-title" style={{ color: "#22c55e" }}>
                      {isFr ? "Aucune fuite détectée" : "No breaches found"}
                    </div>
                    <div className="breach-summary-hint">
                      {isFr ? `${report.checkedCount} mots de passe vérifiés.` : `${report.checkedCount} passwords checked.`}
                    </div>
                  </div>
                </>
            }
            </div>

            <button type="button" className="breach-rescan-btn" onClick={startScan}>
              <Shield size={14} />
              {isFr ? "Re-scanner" : "Re-scan"}
            </button>
          </div>
        }

        {}
        {breachedResults.length > 0 &&
        <>
            <div className="breach-section-title">
              <AlertTriangle size={12} stroke="#ef4444" />
              {isFr ? `Compromis (${breachedResults.length})` : `Breached (${breachedResults.length})`}
            </div>
            <div className="health-entries">
              {breachedResults.map((result) =>
            <button
              key={result.entryId}
              type="button"
              className="health-entry-row"
              onClick={() => handleEntryClick(result)}>
              
                  <div className="health-entry-info">
                    <div className="health-entry-title">{getSiteLabel(result)}</div>
                    {result.username && <div className="health-entry-user">{isDemoMode ? maskUsername(result.username) : result.username}</div>}
                    <div style={{ fontSize: 10, color: "var(--vk-text-muted)", marginTop: 2, display: "flex", alignItems: "center", gap: 3 }}>
                      <BrainCircuit size={10} />
                      {isFr ? "Cliquer pour l'analyse IA" : "Click for AI analysis"}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div className="health-score-badge" style={{ background: "rgba(239,68,68,0.12)", color: "#ef4444" }}>
                      {result.breachCount.toLocaleString()}×
                    </div>
                    <ChevronRight size={14} color="var(--vk-text-muted)" />
                  </div>
                </button>
            )}
            </div>
          </>
        }

        {}
        {safeResults.length > 0 &&
        <>
            <div className="breach-section-title" style={{ color: "#22c55e" }}>
              <CheckCircle size={12} />
              {isFr ? `Sains (${safeResults.length})` : `Safe (${safeResults.length})`}
            </div>
            <div className="health-entries">
              {safeResults.slice(0, 10).map((result) =>
            <div
              key={result.entryId}
              className="health-entry-row"
              style={{ cursor: "default" }}>
              
                  <div className="health-entry-info">
                    <div className="health-entry-title">{getSiteLabel(result)}</div>
                    {result.username && <div className="health-entry-user">{isDemoMode ? maskUsername(result.username) : result.username}</div>}
                  </div>
                  <div className="health-score-badge" style={{ background: "rgba(34,197,94,0.12)", color: "#22c55e" }}>
                    <CheckCircle size={12} />
                  </div>
                </div>
            )}
              {safeResults.length > 10 &&
            <div className="breach-safe-more">+ {safeResults.length - 10} {isFr ? "sains de plus" : "more safe"}</div>
            }
            </div>
          </>
        }
      </div>
    </div>);

}