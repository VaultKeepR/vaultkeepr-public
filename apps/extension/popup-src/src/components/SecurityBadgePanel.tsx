import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ChevronRight,
  Shield,
  Award,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  X,
  ExternalLink } from
"lucide-react";
import QRCode from "qrcode";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { useIdentity } from "@vaultkeepr/smart-account";
import { analyzeVaultHealth } from "@vaultkeepr/core";
import {
  loadAttestation,
  clearAttestation,
  getBadgeLevel,
  BADGE_CONFIG,
  getShareableUrl,
  type SecurityAttestation,
  type SecurityMetrics,
  type BadgeLevel } from
"../lib/attestationService";
import { copyWithAutoClear } from "../lib/secureClipboard";

interface SecurityBadgePanelProps {
  onClose: () => void;
}



function BadgeShieldIcon({
  level,
  size = 36



}: {level: BadgeLevel;size?: number;}) {
  const cfg = BADGE_CONFIG[level];
  const id = `vk-badge-${level}-${size}`;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      width={size}
      height={size}
      style={{ filter: `drop-shadow(0 0 ${size * 0.15}px ${cfg.glow})` }}>
      
      <defs>
        <linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={cfg.colorFrom} />
          <stop offset="100%" stopColor={cfg.colorTo} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#${id})`} />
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
      
    </svg>);

}



function BadgeRing({
  level,
  size = 100



}: {level: BadgeLevel;size?: number;}) {
  const cfg = BADGE_CONFIG[level];
  const scores: Record<BadgeLevel, number> = {
    platinum: 100,
    gold: 80,
    silver: 55,
    bronze: 30,
    none: 5
  };
  const score = scores[level];
  const strokeWidth = 5;
  const r = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - score / 100 * circ;

  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={strokeWidth} />
      
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={cfg.color}
        strokeWidth={strokeWidth}
        strokeDasharray={`${circ}`}
        strokeDashoffset={offset}
        strokeLinecap="round"
        style={{ transition: "stroke-dashoffset 0.8s ease" }} />
      
    </svg>);

}



export function SecurityBadgePanel({ onClose }: SecurityBadgePanelProps) {
  const { locale } = useLocale();
  const { entries, address: vaultAddress } = useVault();
  const { address: identityAddress } = useIdentity();

  const [attestation, setAttestation] = useState<SecurityAttestation | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [resolvedAddress] = useState<string | null>(null);


  const [signQrUri, setSignQrUri] = useState<string | null>(null);
  const [, setSignQrPending] = useState(false);
  const signQrCanvasRef = useRef<HTMLCanvasElement>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingTimestampRef = useRef<number>(0);

  const t = useCallback(
    (en: string, fr: string) => locale === "fr" ? fr : en,
    [locale]
  );


  const walletAddress = vaultAddress || identityAddress || resolvedAddress;

  useEffect(() => {

  }, [vaultAddress, identityAddress]);


  const metrics: SecurityMetrics = useMemo(() => {
    const health = analyzeVaultHealth(entries);
    return {
      securityScore: health.overallScore,
      totalCredentials: health.stats.total,
      criticalPasswords: health.stats.critical,
      weakPasswords: health.stats.weak,
      fairPasswords: health.stats.fair,
      strongPasswords: health.stats.strong,
      reusedPasswords: health.stats.reused,
      hasBreaches: false,
      unlimitedApprovals: 0,
      dappsTracked: 0
    };
  }, [entries]);

  const currentBadge = getBadgeLevel(metrics);
  const currentCfg = BADGE_CONFIG[currentBadge];


  useEffect(() => {
    loadAttestation().then((att) => {
      setAttestation(att);
      setLoading(false);
    });
  }, []);


  useEffect(() => {
    if (signQrUri && signQrCanvasRef.current) {
      QRCode.toCanvas(signQrCanvasRef.current, signQrUri, {
        width: 200,
        margin: 2
      }).catch(() => {});
    }
  }, [signQrUri]);


  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);


  const generate = async () => {
    if (!walletAddress) {
      setError(
        t("Connect your wallet first", "Connectez votre wallet d'abord")
      );
      return;
    }

    setGenerating(true);
    setError(null);


    const timestamp = Math.floor(Date.now() / 1000);
    pendingTimestampRef.current = timestamp;

    try {

      setError(
        t("EAS attestation signing via WalletConnect is deprecated. " +
        "Sign directly with your Smart Account.",
        "La signature d'attestation EAS via WalletConnect est obsolète. " +
        "Signez directement avec votre Smart Account.")
      );
      setGenerating(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setGenerating(false);
    }
  };


  const cancelQrSign = () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = null;
    setSignQrUri(null);
    setSignQrPending(false);
    setGenerating(false);
  };


  const copyLink = async () => {
    if (!attestation) return;
    const url = getShareableUrl(attestation);
    try {
      await copyWithAutoClear(url, { delayMs: 60_000 });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t("Copy failed — try manually", "Échec de la copie"));
    }
  };


  const revoke = async () => {
    await clearAttestation();
    setAttestation(null);
  };

  const attBadge = attestation ? getBadgeLevel(attestation.metrics) : null;
  const attCfg = attBadge ? BADGE_CONFIG[attBadge] : null;



  return (
    <div className="password-health-panel">
      {}
      <div className="health-header">
        <button type="button" className="btn-icon" onClick={onClose}>
          <ChevronRight size={18} style={{ transform: "rotate(180deg)" }} />
        </button>
        <h3
          className="health-title"
          style={{ display: "flex", alignItems: "center", gap: 6 }}>
          
          <Award size={16} style={{ color: "var(--vk-accent)" }} />
          {t("Security Attestation", "Attestation de Sécurité")}
        </h3>
      </div>

      <div className="health-scroll">
        {loading ?
        <div className="health-empty">
            <RefreshCw size={24} className="breach-spinner" />
            <p>{t("Loading…", "Chargement…")}</p>
          </div> :

        <>
            {}
            {signQrUri &&
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 16,
              padding: "20px 0"
            }}>
            
                <div
              style={{
                background: "rgba(167,139,250,0.08)",
                border: "1px solid rgba(167,139,250,0.2)",
                borderRadius: 16,
                padding: 16,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 12
              }}>
              
                  <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--vk-text)"
                }}>
                
                    {t("Scan with your wallet", "Scannez avec votre wallet")}
                  </div>
                  <canvas
                ref={signQrCanvasRef}
                style={{ background: "#fff", padding: 8, borderRadius: 12 }} />
              
                  <div
                style={{
                  fontSize: 11,
                  color: "var(--vk-text-muted)",
                  textAlign: "center",
                  lineHeight: 1.5,
                  maxWidth: 220
                }}>
                
                    {t(
                  "After connecting, approve the signature request in your wallet to generate your attestation.",
                  "Après connexion, approuvez la demande de signature dans votre wallet pour générer votre attestation."
                )}
                  </div>
                  <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  color: "var(--vk-accent)",
                  fontSize: 11,
                  fontWeight: 500
                }}>
                
                    <RefreshCw size={12} className="breach-spinner" />
                    {t("Waiting for signature…", "En attente de signature…")}
                  </div>
                </div>
                <button
              type="button"
              className="breach-rescan-btn"
              onClick={cancelQrSign}
              style={{ gap: 6 }}>
              
                  <X size={12} />
                  {t("Cancel", "Annuler")}
                </button>
              </div>
          }

            {}
            {!signQrUri &&
          <>
                {}
                <div className="health-score-section">
                  <div className="health-ring-wrap">
                    <BadgeRing level={currentBadge} size={90} />
                    <div className="health-ring-label">
                      <BadgeShieldIcon level={currentBadge} size={40} />
                    </div>
                  </div>
                  <div className="health-score-info">
                    <div
                  className="health-score-title"
                  style={{ color: currentCfg.color }}>
                  
                      {currentCfg.label[locale === "fr" ? "fr" : "en"]}
                    </div>
                    <div className="health-score-hint">
                      {currentCfg.desc[locale === "fr" ? "fr" : "en"]}
                    </div>
                    <div
                  style={{
                    fontSize: 11,
                    color: "var(--vk-text-muted)",
                    marginTop: 4
                  }}>
                  
                      Score:{" "}
                      <strong style={{ color: currentCfg.color }}>
                        {metrics.securityScore}
                      </strong>
                      /100
                    </div>
                  </div>
                </div>

                {}
                <div className="health-stats-row">
                  <div
                className="health-stat"
                style={{ borderColor: "rgba(34,197,94,0.3)" }}>
                
                    <span
                  className="health-stat-value"
                  style={{ color: "#22c55e" }}>
                  
                      {metrics.strongPasswords}
                    </span>
                    <span className="health-stat-label">
                      {t("Strong", "Forts")}
                    </span>
                  </div>
                  <div
                className="health-stat"
                style={{ borderColor: "rgba(245,158,11,0.3)" }}>
                
                    <span
                  className="health-stat-value"
                  style={{ color: "#f59e0b" }}>
                  
                      {metrics.weakPasswords}
                    </span>
                    <span className="health-stat-label">
                      {t("Weak", "Faibles")}
                    </span>
                  </div>
                  <div
                className="health-stat"
                style={{ borderColor: "rgba(239,68,68,0.3)" }}>
                
                    <span
                  className="health-stat-value"
                  style={{ color: "#ef4444" }}>
                  
                      {metrics.criticalPasswords}
                    </span>
                    <span className="health-stat-label">
                      {t("Critical", "Critique")}
                    </span>
                  </div>
                  <div
                className="health-stat"
                style={{ borderColor: "rgba(168,85,247,0.3)" }}>
                
                    <span
                  className="health-stat-value"
                  style={{ color: "#a855f7" }}>
                  
                      {metrics.reusedPasswords}
                    </span>
                    <span className="health-stat-label">
                      {t("Reused", "Réutil.")}
                    </span>
                  </div>
                </div>

                {}
                {attestation && attCfg && attBadge &&
            <>
                    <div
                className="breach-section-title"
                style={{ color: attCfg.color }}>
                
                      <Shield size={12} />
                      {t("Active Attestation", "Attestation Active")}
                    </div>

                    <div className="breach-summary">
                      <div
                  className="breach-summary-card"
                  style={{ borderColor: attCfg.border }}>
                  
                        <BadgeShieldIcon level={attBadge} size={36} />
                        <div style={{ flex: 1 }}>
                          <div
                      className="breach-summary-title"
                      style={{ color: attCfg.color }}>
                      
                            {attCfg.label[locale === "fr" ? "fr" : "en"]}
                          </div>
                          <div className="breach-summary-hint">
                            Score: {attestation.metrics.securityScore}/100
                            {" · "}
                            {new Date(
                        attestation.timestamp * 1000
                      ).toLocaleDateString(
                        locale === "fr" ? "fr-FR" : "en-US"
                      )}
                          </div>
                          <div
                      style={{
                        fontSize: 10,
                        color: "var(--vk-text-muted)",
                        marginTop: 4,
                        opacity: 0.5
                      }}>
                      
                            {t("Expires", "Expire")}:{" "}
                            {new Date(attestation.expiresAt).toLocaleDateString(
                        locale === "fr" ? "fr-FR" : "en-US"
                      )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {}
                    <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid rgba(255,255,255,0.05)",
                  fontFamily: "monospace",
                  fontSize: 10,
                  color: "var(--vk-text-muted)",
                  wordBreak: "break-all",
                  lineHeight: 1.6
                }}>
                
                      <div
                  style={{
                    fontSize: 9,
                    fontWeight: 600,
                    opacity: 0.5,
                    marginBottom: 4,
                    fontFamily: "inherit",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em"
                  }}>
                  
                        EAS Attestation UID
                      </div>
                      {attestation.eas?.uid?.slice(0, 42) || "—"}…
                    </div>

                    {}
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <a
                  href={attestation.easScanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="breach-rescan-btn"
                  style={{
                    flex: 1,
                    textDecoration: "none",
                    justifyContent: "center"
                  }}>
                  
                        <ExternalLink size={12} />
                        {t("View on EASScan", "Voir sur EASScan")}
                      </a>
                      <button
                  type="button"
                  className="breach-rescan-btn"
                  style={{ flex: 1 }}
                  onClick={copyLink}>
                  
                        {copied ?
                  <Check size={12} color="#22c55e" /> :

                  <Copy size={12} />
                  }
                        {copied ?
                  t("Copied!", "Copié !") :
                  t("Copy link", "Copier le lien")}
                      </button>
                      <button
                  type="button"
                  className="breach-rescan-btn"
                  style={{ flex: 1 }}
                  onClick={revoke}>
                  
                        <AlertTriangle size={12} />
                        {t("Revoke", "Révoquer")}
                      </button>
                    </div>
                  </>
            }

                {}
                {error &&
            <div
              className="breach-intro"
              style={{
                background: "rgba(239,68,68,0.06)",
                borderColor: "rgba(239,68,68,0.15)"
              }}>
              
                    <AlertTriangle size={14} color="#ef4444" />
                    <div style={{ color: "#ef4444", fontSize: 12 }}>
                      {error}
                    </div>
                  </div>
            }

                {}
                <div className="breach-intro">
                  <Shield size={16} style={{ color: "var(--vk-accent)" }} />
                  <div>
                    <strong>{t("How it works", "Comment ça marche")}</strong>
                    <br />
                    {t(
                  "VaultKeepR analyzes your security posture and creates a cryptographic attestation signed by your wallet. Scan the QR code with your wallet to sign. No gas fees.",
                  "VaultKeepR analyse votre posture de sécurité et crée une attestation cryptographique signée par votre wallet. Scannez le QR code avec votre wallet pour signer. Pas de frais de gas."
                )}
                  </div>
                </div>

                {}
                <button
              type="button"
              className="breach-start-btn"
              onClick={generate}
              disabled={generating}
              style={{ opacity: generating ? 0.6 : 1 }}>
              
                  {generating ?
              <>
                      <RefreshCw size={14} className="breach-spinner" />
                      {t("Preparing QR…", "Préparation du QR…")}
                    </> :
              attestation ?
              <>
                      <RefreshCw size={14} />
                      {t("Update Attestation", "Mettre à jour l'attestation")}
                    </> :

              <>
                      <Award size={14} />
                      {t(
                  "Generate Security Badge",
                  "Générer le badge de sécurité"
                )}
                    </>
              }
                </button>

                {}
                <div
              className="breach-section-title"
              style={{ color: "var(--vk-text-muted)" }}>
              
                  <Award size={12} />
                  {t("Badge Levels", "Niveaux de badge")}
                </div>

                <div className="health-entries">
                  {(
              ["platinum", "gold", "silver", "bronze"] as BadgeLevel[]).
              map((level) => {
                const cfg = BADGE_CONFIG[level];
                const isCurrentLevel = level === currentBadge;
                return (
                  <div
                    key={level}
                    className="health-entry-row"
                    style={{
                      cursor: "default",
                      borderColor: isCurrentLevel ? cfg.border : undefined,
                      background: isCurrentLevel ? cfg.bg : undefined
                    }}>
                    
                        <BadgeShieldIcon level={level} size={28} />
                        <div className="health-entry-info">
                          <div
                        className="health-entry-title"
                        style={{
                          color: isCurrentLevel ? cfg.color : undefined
                        }}>
                        
                            {cfg.label[locale === "fr" ? "fr" : "en"]}
                            {isCurrentLevel &&
                        <span
                          style={{
                            fontSize: 8,
                            fontWeight: 700,
                            marginLeft: 6,
                            color: cfg.color,
                            background: cfg.bg,
                            padding: "1px 6px",
                            borderRadius: 999,
                            border: `1px solid ${cfg.border}`
                          }}>
                          
                                {t("CURRENT", "ACTUEL")}
                              </span>
                        }
                          </div>
                          <div className="health-entry-user">
                            {cfg.desc[locale === "fr" ? "fr" : "en"]}
                          </div>
                        </div>
                      </div>);

              })}
                </div>

                {}
                <div
              style={{
                textAlign: "center",
                fontSize: 10,
                color: "var(--vk-text-muted)",
                opacity: 0.4,
                paddingTop: 8
              }}>
              
                  {t(
                "Offchain attestation · No gas fees · EIP-191 signed",
                "Attestation offchain · Sans frais de gas · Signé EIP-191"
              )}
                </div>
              </>
          }
          </>
        }
      </div>
    </div>);

}