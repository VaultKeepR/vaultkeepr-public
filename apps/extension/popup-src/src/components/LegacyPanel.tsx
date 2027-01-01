











import { useState, useEffect, useCallback, useRef } from "react";
import {
  Shield, Users, Clock, HeartPulse, UserPlus, UserMinus,
  Link, QrCode, ChevronLeft, AlertTriangle,
  ArrowRight, Activity, Mail, Wallet } from
"lucide-react";
import { motion } from "framer-motion";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { usePremium } from "../hooks/usePremium";
import { toast } from "sonner";
import { SettingsCard, SectionTitle } from "./SettingsUI";
import { ConfirmDialog } from "./ConfirmDialog";
import { syncBeneficiariesToIpfs, fetchBeneficiariesFromIpfs, type BeneSyncAuthOptions, type ArmLegacyClaim } from "@vaultkeepr/legacy";
import { getCachedPassword } from "../lib/getCachedPassword";
import { getSiteOrigin } from "../lib/publicSite";

import { logger } from "@vaultkeepr/logger";
type LegacyView = "overview" | "setup";

function legacyArmErrorKey(error: unknown): string {
  const code = typeof error === "string" ? error : error instanceof Error ? error.message : String(error ?? "");
  switch (code) {
    case "legacyErrorNoSecretKey": return "legacy.errorNoSecretKey";
    case "legacyErrorNoIdentity": return "legacy.errorNoIdentity";
    case "legacyErrorNoVaultCid": return "legacy.errorNoVaultCid";
    case "legacyErrorEnvelopeUpload": return "legacy.errorEnvelopeUpload";
    case "legacyErrorClaimsNotSaved": return "legacy.errorClaimsNotSaved";
    case "legacyErrorRearmRevoked": return "legacy.errorRearmRevoked";
    case "legacyErrorPremiumRequired": return "legacy.errorPremiumRequired";
    case "legacyErrorRevocation": return "legacy.errorRevocation";
    case "legacyErrorVaultLocked": return "legacy.errorVaultLocked";
    case "legacyErrorHeartbeat": return "legacy.errorHeartbeat";
    default: return "legacy.errorActivation";
  }
}

function legacyInviteErrorKey(status: number, serverError: string): string {
  const message = serverError.toLowerCase();
  if (status === 403 && /premium|paiement|payment/.test(message)) {
    return "legacy.inviteErrorPremium";
  }
  if (status === 403 && /preuve|proof/.test(message)) {
    return "legacy.inviteErrorProof";
  }
  return "legacy.inviteErrorGeneric";
}

interface BeneficiaryEntry {
  label: string;
  email?: string;
  address?: string;
  status: "pending" | "confirmed";
}

export function LegacyPanel({ onClose }: {onClose: () => void;}) {
  const { t } = useLocale();
  const { address } = useVault();
  const { isPremium } = usePremium(address || undefined);

  const getApiOrigin = () =>
  (window as unknown as {VAULT_APP_URL?: string;}).VAULT_APP_URL || "https://app.vaultkeepr.xyz";

  const resolveOwnerAddress = async (): Promise<string> => {
    try {
      const res: any = await new Promise((resolve) =>
      chrome.runtime.sendMessage({ type: "GET_SA_ADDRESS" }, resolve));
      if (res?.address) return res.address as string;
    } catch {}
    try {
      const stored: any = await chrome.storage.local.get("vaultKeeperSAAddress");
      if (stored?.vaultKeeperSAAddress) return stored.vaultKeeperSAAddress as string;
    } catch {}
    return address || "";
  };

  const [view, setView] = useState<LegacyView>("overview");
  const [isActive, setIsActive] = useState(false);
  const [loading, setLoading] = useState(true);


  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryEntry[]>([]);
  const [claims, setClaims] = useState<{ envelopeCid: string; claims: ArmLegacyClaim[] } | null>(null);
  const [rearmConfirmOpen, setRearmConfirmOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [delayDays, setDelayDays] = useState(90);
  const [graceDays, setGraceDays] = useState(7);
  const [activating, setActivating] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);


  const [daysRemaining, setDaysRemaining] = useState(0);
  const [beneficiaryCount, setBeneficiaryCount] = useState(0);
  const [lastHeartbeat, setLastHeartbeat] = useState<Date | null>(null);
  const [statusLevel, setStatusLevel] = useState<"green" | "yellow" | "red">("green");
  const [revokeConfirmOpen, setRevokeConfirmOpen] = useState(false);
  const [sendingHeartbeat, setSendingHeartbeat] = useState(false);
  const [revokePending, setRevokePending] = useState(false);


  const getMasterPassword = useCallback(async (): Promise<string | null> => {
    return getCachedPassword();
  }, []);


  const requestOwnerProof = useCallback((signer: string, action: string): Promise<{ signature: string; message: string } | null> =>
    new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "OWNER_PROOF", action, address: signer }, (res: any) => {
        resolve(res?.ok && res.signature && res.message ? { signature: res.signature, message: res.message } : null);
      });
    }), []);

  const getAuthOptions = useCallback(async (ownerAddr: string): Promise<BeneSyncAuthOptions | undefined> => {
    // Each request asks the background for its own proof: the key stays there, and no delegation is sent.
    return {
      proofFor: (action) => requestOwnerProof(ownerAddr, action)
    };
  }, [requestOwnerProof]);


  const syncBeneficiaries = useCallback(async (list: BeneficiaryEntry[], ownerAddr: string) => {
    if (!isPremium) return;
    const pw = await getMasterPassword();
    if (!pw || !ownerAddr || list.length === 0) return;
    const auth = await getAuthOptions(ownerAddr);
    syncBeneficiariesToIpfs(ownerAddr, pw, list, auth).catch(() => {});
  }, [getMasterPassword, getAuthOptions, isPremium]);

  const statusColor = statusLevel === "green" ? "#34d399" : statusLevel === "yellow" ? "#fbbf24" : "#ef4444";

  useEffect(() => {
    checkStatus();
    chrome.storage.local.get("vaultKeeperLegacyBeneficiaries").then((stored: any) => {
      if (stored.vaultKeeperLegacyBeneficiaries?.length) {
        setBeneficiaries(stored.vaultKeeperLegacyBeneficiaries as BeneficiaryEntry[]);
      }
    }).catch(() => {});
  }, [address]);

  useEffect(() => {
    if (beneficiaries.length > 0) {
      chrome.storage.local.set({ vaultKeeperLegacyBeneficiaries: beneficiaries });
    }
  }, [beneficiaries]);


  const syncedOnce = useRef(false);
  useEffect(() => {
    if (!syncedOnce.current) {syncedOnce.current = true;return;}
    if (!address || !isPremium) return;
    syncBeneficiaries(beneficiaries, address);
  }, [beneficiaries, address, isPremium, syncBeneficiaries]);

  const loadClaims = useCallback(async (ownerAddr: string) => {
    if (!ownerAddr) {
      setClaims(null);
      return;
    }
    try {
      const res: any = await new Promise((resolve) =>
        chrome.runtime.sendMessage({ type: "LEGACY_GET_CLAIMS", ownerAddress: ownerAddr }, resolve)
      );
      setClaims(res?.ok && res.claims ? res.claims : null);
    } catch {
      setClaims(null);
    }
  }, []);

  const checkStatus = useCallback(async () => {
    if (!address) {setLoading(false);return;}
    try {

      const pw = await getMasterPassword();
      if (pw) {
        let saAddr: string | null = null;
        try {
          const stored: any = await chrome.storage.local.get("vaultKeeperSAAddress");
          if (stored.vaultKeeperSAAddress) saAddr = stored.vaultKeeperSAAddress as string;
        } catch {}
        const ownerAddr = saAddr || address;
        fetchBeneficiariesFromIpfs(ownerAddr, pw).
        then((remote) => {
          if (remote && remote.length > 0) {
            setBeneficiaries(remote);
            chrome.storage.local.set({ vaultKeeperLegacyBeneficiaries: remote });
          }
        }).
        catch(() => {});
      }
      let queryAddrSA: string | null = null;
      try {
        queryAddrSA = await Promise.race([
        new Promise<string | null>((resolve) =>
        chrome.runtime.sendMessage({ type: "GET_SA_ADDRESS" }, (res: any) =>
        resolve(res?.address || null)
        )
        ),
        new Promise<null>((_, reject) => setTimeout(() => reject(null), 2000))]
        ).catch(() => null);
      } catch {}

      if (!queryAddrSA) {
        try {
          const stored: any = await chrome.storage.local.get("vaultKeeperSAAddress");
          if (stored.vaultKeeperSAAddress) queryAddrSA = stored.vaultKeeperSAAddress as string;
        } catch {}
      }

      const queryAddr = queryAddrSA || address;
      void loadClaims(queryAddr);
      const res = await fetch(`${getApiOrigin()}/api/legacy/status?owner=${queryAddr}`);
      if (res.ok) {
        const data = await res.json();
        if (data.active) {
          setIsActive(true);
          setDaysRemaining(data.daysRemaining);
          setBeneficiaryCount(data.beneficiaryCount ?? 0);
          setLastHeartbeat(data.lastHeartbeat ? new Date(data.lastHeartbeat * 1000) : null);
          if (data.daysRemaining > 30) setStatusLevel("green");else
          if (data.daysRemaining > 7) setStatusLevel("yellow");else
          setStatusLevel("red");

          if (data.beneficiaryAddresses?.length) {
            const stored: any = await chrome.storage.local.get("vaultKeeperLegacyBeneficiaries");
            const localBeneficiaries: BeneficiaryEntry[] = stored.vaultKeeperLegacyBeneficiaries ?? [];


            const saLower = queryAddr.toLowerCase();
            const realAddresses = (data.beneficiaryAddresses as string[]).filter(
              (a) => a.toLowerCase() !== saLower
            );

            if (realAddresses.length) {


              const merged: BeneficiaryEntry[] = realAddresses.map((addr, i) => {
                const local = localBeneficiaries.find(
                  (b) => b.address?.toLowerCase() === addr.toLowerCase()
                );
                return local ?? {
                  label: `Bénéficiaire ${i + 1}`,
                  address: addr,
                  status: "confirmed" as const
                };
              });



              const pendingLocal = localBeneficiaries.filter(
                (b) => b.status === "pending" && !b.address
              );

              setBeneficiaries([...merged, ...pendingLocal]);
            } else if (localBeneficiaries.length) {

              setBeneficiaries(localBeneficiaries);
            }
          }
        }
      }
    } catch (e) {
      logger.error("[LegacyPanel] checkStatus error:", e);
    }
    setLoading(false);
  }, [address, loadClaims]);

  const handleAddBeneficiary = async () => {
    const label = newLabel.trim();
    const email = newEmail.trim();
    const addr = newAddress.trim();

    if (!label) {toast.error(t("legacy.beneficiaryLabel"));return;}
    if (!email && !addr) {toast.error(t("legacy.contactRequired"));return;}
    if (beneficiaries.length >= 5) {toast.error(t("legacy.errorTooManyBeneficiaries"));return;}

    const entry: BeneficiaryEntry = {
      label,
      email: email || undefined,
      address: addr || undefined,
      status: addr ? "confirmed" : "pending"
    };

    if (email && address) {
      setSendingInvite(true);
      try {
        const ownerAddress = await resolveOwnerAddress();
        const proof = await requestOwnerProof(address, "legacy-invite");
        const res = await fetch(`${getApiOrigin()}/api/legacy/invite`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ownerAddress,
            walletAddress: address,
            signature: proof?.signature,
            message: proof?.message,
            beneficiary: { email, label },
            locale: document.documentElement.lang || "fr"
          })
        });
        if (!res.ok) {
          const data: { error?: unknown } = await res.json().catch(() => ({}));
          const serverError = typeof data?.error === "string" ? data.error : "";
          toast.error(t(legacyInviteErrorKey(res.status, serverError)));
          setSendingInvite(false);
          return;
        }
        toast.success(t("legacy.inviteSent"));
      } catch {
        toast.error(t("legacy.inviteErrorGeneric"));
        setSendingInvite(false);
        return;
      }
      setSendingInvite(false);
    }

    setBeneficiaries((prev) => [...prev, entry]);
    setNewLabel("");setNewEmail("");setNewAddress("");
  };

  const handleRemoveBeneficiary = (index: number) => {
    setBeneficiaries((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length === 0) chrome.storage.local.remove("vaultKeeperLegacyBeneficiaries");
      return next;
    });
  };

  const handleCopyInviteLink = async () => {
    if (!address) return;
    const ownerAddress = await resolveOwnerAddress();
    const payload = btoa(JSON.stringify({ o: ownerAddress, v: 1, t: Date.now() }));
    const link = `${getSiteOrigin()}/legacy/invite#base64(${payload})`;
    await navigator.clipboard.writeText(link);
    toast.success(t("legacy.inviteLinkCopied"));
  };

  const runActivate = async (rearm: boolean) => {
    if (beneficiaries.length === 0) return;
    setActivating(true);
    try {
      const res: any = await new Promise((resolve) =>
        chrome.runtime.sendMessage(
          {
            type: "LEGACY_REGISTER",
            delayDays,
            graceDays,
            rearm,
            beneficiaries: beneficiaries.map((b) => ({
              label: b.label,
              email: b.email,
              address: b.address
            }))
          },
          resolve
        )
      );
      if (!res?.ok) {
        toast.error(t(legacyArmErrorKey(res?.error)));
        if (rearm && res?.error === "legacyErrorRearmRevoked") setIsActive(false);
        if (rearm) checkStatus();
        return;
      }
      setIsActive(true);
      setBeneficiaryCount(beneficiaries.length);
      toast.success(t("legacy.activateSuccess"));
      const owner = await resolveOwnerAddress();
      await loadClaims(owner);
      checkStatus();
    } catch {
      toast.error(t("legacy.errorActivation"));
    } finally {
      setActivating(false);
    }
  };

  const handleActivate = async () => {
    if (beneficiaries.length === 0) return;
    if (isActive) {
      setRearmConfirmOpen(true);
      return;
    }
    await runActivate(false);
  };

  const handleCopyClaimLink = async (claim: ArmLegacyClaim) => {
    if (!claim.claimUrl) return;
    try {
      await navigator.clipboard.writeText(claim.claimUrl);
      toast.success(t("legacy.claimLinkCopied"));
    } catch {}
  };

  const handleRevoke = async () => {
    setRevokePending(true);
    try {
      const res: any = await new Promise((resolve) =>
      chrome.runtime.sendMessage({ type: "LEGACY_REVOKE" }, resolve)
      );
      if (res?.ok) {
        setIsActive(false);
        setRevokeConfirmOpen(false);
        setBeneficiaries([]);
        setClaims(null);
        chrome.storage.local.remove("vaultKeeperLegacyBeneficiaries");
        toast.success(t("legacy.inactive"));
        setView("overview");
      } else {
        toast.error(t(legacyArmErrorKey(res?.error)));
      }
    } catch {
      toast.error(t("legacy.errorRevocation"));
    }
    setRevokePending(false);
  };

  const handleSendHeartbeat = async () => {
    setSendingHeartbeat(true);
    try {
      const res: any = await new Promise((resolve) =>
      chrome.runtime.sendMessage({ type: "LEGACY_HEARTBEAT" }, resolve)
      );
      if (res?.ok) {
        toast.success(res.message || t("legacy.heartbeat"));
        checkStatus();
      } else {
        toast.error(t(legacyArmErrorKey(res?.error)));
      }
    } catch {
      toast.error(t("legacy.errorHeartbeat"));
    }
    setSendingHeartbeat(false);
  };

  const formatAddress = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`;


  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 48 }}>
        <span className="spinner" />
      </div>);

  }


  if (!isPremium && !isActive) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="legacy-panel">
        <header className="settings-header">
          <button type="button" className="btn-icon" onClick={onClose}>
            <ChevronLeft size={20} strokeWidth={2.5} />
          </button>
          <h2 className="settings-title">{t("legacy.title")}</h2>
        </header>
        <div style={{ padding: "48px 24px", textAlign: "center" }}>
          <div style={{
            width: 64, height: 64, borderRadius: 20, margin: "0 auto 16px",
            background: "rgba(168,85,247,0.12)",
            display: "flex", alignItems: "center", justifyContent: "center"
          }}>
            <Shield size={30} stroke="var(--vk-accent)" strokeWidth={1.5} />
          </div>
          <h3 style={{ fontSize: 18, fontWeight: 800, color: "var(--vk-text)", margin: "0 0 8px" }}>
            {t("legacy.premiumRequired")}
          </h3>
          <p style={{ fontSize: 13, color: "var(--vk-text-muted)", margin: 0, lineHeight: 1.6 }}>
            {t("legacy.premiumRequiredDescription")}
          </p>
        </div>
      </motion.div>);

  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="legacy-panel">
      {}
      <header className="settings-header">
        <button type="button" className="btn-icon" onClick={view === "overview" ? onClose : () => setView("overview")}>
          <ChevronLeft size={20} strokeWidth={2.5} />
        </button>
        <h2 className="settings-title">{t("legacy.title")}</h2>
      </header>

      <div className="settings-v2-scroll">

        {}
        {view === "overview" &&
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>

            {}
            <div style={{ textAlign: "center", padding: "24px 16px 16px" }}>
              <div style={{
              width: 64, height: 64, borderRadius: 20, margin: "0 auto 12px",
              background: "rgba(168,85,247,0.12)",
              display: "flex", alignItems: "center", justifyContent: "center"
            }}>
                <Shield size={30} stroke="var(--vk-accent)" strokeWidth={1.5} />
              </div>
              <h3 style={{ fontSize: 17, fontWeight: 800, color: "var(--vk-text)", margin: "0 0 6px" }}>
                {t("legacy.title")}
              </h3>
              <p style={{ fontSize: 12, color: "var(--vk-text-muted)", margin: 0, lineHeight: 1.5 }}>
                {t("legacy.description")}
              </p>
            </div>

            {!isPremium && isActive ?
          <div style={{
            background: "rgba(168,85,247,0.10)",
            borderRadius: 12, border: "1px solid rgba(168,85,247,0.3)",
            padding: "12px 14px", fontSize: 12, color: "var(--vk-text-muted)", lineHeight: 1.5
          }}>
                {t("legacy.premiumExistingReadOnly")}
              </div> :
          null}

            {isActive ?
          <>
                {}
                <div style={{
              background: "var(--vk-surface)",
              borderRadius: 14,
              border: `1px solid ${statusColor}40`,
              padding: "16px 18px"
            }}>
                  {}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--vk-text)" }}>
                      {t("legacy.status")}
                    </span>
                    <span style={{
                  fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 8,
                  background: `${statusColor}20`, color: statusColor
                }}>
                      {t("legacy.active")}
                    </span>
                  </div>

                  {}
                  <div style={{
                height: 6, borderRadius: 3, background: "rgba(255,255,255,0.06)",
                marginBottom: 10, overflow: "hidden"
              }}>
                    <div style={{
                  height: "100%", borderRadius: 3,
                  width: `${Math.max(5, Math.min(100, daysRemaining / delayDays * 100))}%`,
                  background: statusLevel === "green" ?
                  "#10b981" :
                  statusLevel === "yellow" ?
                  "#f59e0b" :
                  "#ef4444",
                  transition: "width 0.5s ease"
                }} />
                  </div>

                  {}
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--vk-text-muted)", marginBottom: 8 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <Clock size={11} stroke="var(--vk-text-muted)" />
                      {daysRemaining} {t("legacy.daysRemaining")}
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <Users size={11} stroke="var(--vk-text-muted)" />
                      {beneficiaryCount} {t("legacy.beneficiaries")}
                    </span>
                  </div>

                  {lastHeartbeat &&
              <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--vk-text-muted)", marginBottom: 10 }}>
                      <Activity size={11} stroke="var(--vk-text-muted)" />
                      {t("legacy.lastHeartbeat")}: {lastHeartbeat.toLocaleDateString()}
                    </div>
              }

                  {}
                  <div style={{
                borderRadius: 8, padding: "8px 12px",
                background: `${statusColor}10`,
                border: `1px solid ${statusColor}30`,
                textAlign: "center"
              }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: statusColor }}>
                      {statusLevel === "green" ? t("legacy.statusGreen") :
                  statusLevel === "yellow" ? t("legacy.statusYellow") :
                  t("legacy.statusRed")}
                    </span>
                  </div>
                </div>

                {}
                {}
                {isPremium &&
            <button
              type="button"
              onClick={sendingHeartbeat ? undefined : handleSendHeartbeat}
              disabled={sendingHeartbeat}
              style={actionBtnStyle}>
              
                  <div style={{ ...actionIconStyle, background: "rgba(52,211,153,0.12)" }}>
                    {sendingHeartbeat ?
                <span className="spinner" style={{ width: 16, height: 16 }} /> :
                <HeartPulse size={18} stroke="#34d399" />}
                  </div>
                  <span style={actionLabelStyle}>{t("legacy.sendHeartbeat")}</span>
                  <ArrowRight size={16} stroke="var(--vk-text-muted)" style={{ marginLeft: "auto" }} />
                </button>
            }

                {}
                <button type="button" onClick={() => setView("setup")} style={actionBtnStyle}>
                  <div style={{ ...actionIconStyle, background: "rgba(99,102,241,0.12)" }}>
                    <Users size={18} stroke="var(--vk-text-muted)" />
                  </div>
                  <span style={actionLabelStyle}>{t("legacy.beneficiaries")}</span>
                  <ArrowRight size={16} stroke="var(--vk-text-muted)" style={{ marginLeft: "auto" }} />
                </button>

                {}
                <button
              type="button"
              onClick={() => setRevokeConfirmOpen(true)}
              style={{ ...actionBtnStyle, border: "1px solid rgba(239,68,68,0.2)" }}>
              
                  <div style={{ ...actionIconStyle, background: "rgba(239,68,68,0.12)" }}>
                    <AlertTriangle size={18} stroke="#ef4444" />
                  </div>
                  <span style={{ ...actionLabelStyle, color: "#ef4444" }}>{t("legacy.revoke")}</span>
                  <ArrowRight size={16} stroke="#ef444480" style={{ marginLeft: "auto" }} />
                </button>
              </> : (


          <button
            type="button"
            onClick={() => setView("setup")}
            style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              padding: "14px 24px", borderRadius: 12, fontWeight: 800, fontSize: 15,
              color: "#fff", border: "none", cursor: "pointer",
              background: "var(--vk-accent)"
            }}>
            
                <Shield size={18} />
                {t("legacy.setup")}
              </button>)
          }

            {}
            <SectionTitle>{t("legacy.incomingTitle")}</SectionTitle>
            <SettingsCard>
              <div style={{ padding: "14px 18px", textAlign: "center" }}>
                <p style={{ fontSize: 12, color: "var(--vk-text-muted)", margin: 0 }}>
                  {t("legacy.incomingDescription")}
                </p>
              </div>
            </SettingsCard>
          </div>
        }

        {}
        {view === "setup" &&
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <SectionTitle>{t("legacy.beneficiaries")} ({beneficiaries.length}/5)</SectionTitle>

            {}
            {beneficiaries.map((b, i) =>
          <div key={i} style={beneficiaryRowStyle}>
                {}
                <div style={{
              width: 8, height: 8, borderRadius: "50%", flexShrink: 0,
              background: b.status === "confirmed" ? "#34d399" : "#fbbf24",
              marginRight: 10
            }} />
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: "var(--vk-text)" }}>{b.label}</span>
                    <span style={{
                  fontSize: 9, fontWeight: 700, textTransform: "uppercase",
                  padding: "2px 6px", borderRadius: 4, letterSpacing: 0.5,
                  background: b.status === "confirmed" ? "rgba(52,211,153,0.15)" : "rgba(251,191,36,0.15)",
                  color: b.status === "confirmed" ? "#34d399" : "#fbbf24"
                }}>
                      {t(b.status === "confirmed" ? "legacy.statusConfirmed" : "legacy.statusPending")}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 3 }}>
                    {b.address ?
                <><Wallet size={11} stroke="var(--vk-text-muted)" /><span style={monoStyle}>{formatAddress(b.address)}</span></> :
                b.email ?
                <><Mail size={11} stroke="var(--vk-text-muted)" /><span style={monoStyle}>{b.email}</span></> :
                null}
                  </div>
                </div>
                <button type="button" className="btn-icon" onClick={() => handleRemoveBeneficiary(i)}>
                  <UserMinus size={16} stroke="#ef4444" />
                </button>
              </div>
          )}

            {}
            {beneficiaries.length < 5 &&
          <div style={{
            background: "var(--vk-surface)", borderRadius: 14,
            border: "1px solid var(--vk-border)", padding: "14px 16px",
            display: "flex", flexDirection: "column", gap: 8
          }}>
                <input
              type="text"
              className="add-input"
              placeholder={`${t("legacy.beneficiaryLabel")} *`}
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)} />
            
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Mail size={14} stroke="var(--vk-text-muted)" style={{ flexShrink: 0 }} />
                  <input
                type="email"
                className="add-input"
                placeholder={t("legacy.contactEmail")}
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                style={{ flex: 1 }} />
              
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Wallet size={14} stroke="var(--vk-text-muted)" style={{ flexShrink: 0 }} />
                  <input
                type="text"
                className="add-input"
                placeholder={t("legacy.contactAddress")}
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                style={{ flex: 1 }} />
              
                </div>
                <p style={{ fontSize: 10, color: "var(--vk-text-muted)", margin: "2px 0 0", fontStyle: "italic" }}>
                  {t("legacy.contactRequired")}
                </p>
                <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                  <button
                type="button"
                className="settings-btn settings-btn-primary"
                style={{ flex: 1, fontSize: 12 }}
                onClick={handleAddBeneficiary}
                disabled={sendingInvite}>
                
                    {sendingInvite ? <span className="spinner" /> : <UserPlus size={14} />}
                    {" "}{t("legacy.addBeneficiary")}
                  </button>
                  <button type="button" className="settings-btn settings-btn-secondary" style={{ padding: "6px 12px" }} onClick={handleCopyInviteLink} title={t("legacy.inviteLink")}>
                    <Link size={14} />
                  </button>
                  <button type="button" className="settings-btn settings-btn-secondary" style={{ padding: "6px 12px" }} title={t("legacy.qrScan")}>
                    <QrCode size={14} />
                  </button>
                </div>
              </div>
          }

            {}
            {claims && claims.claims.length > 0 &&
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <SectionTitle>{t("legacy.claimsTitle")}</SectionTitle>
              <p style={{ fontSize: 12, color: "var(--vk-text-muted)", margin: 0, lineHeight: 1.5 }}>
                {t("legacy.claimsHint")}
              </p>
              <p style={{
            fontSize: 11, color: "#fbbf24", margin: 0, lineHeight: 1.5,
            border: "1px solid rgba(251,191,36,0.4)", borderRadius: 10, padding: "8px 10px",
            background: "rgba(251,191,36,0.08)"
          }}>
                {t("legacy.linkNotice")}
              </p>
              {claims.claims.map((claim) =>
            <div key={claim.address} style={{ ...beneficiaryRowStyle, gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--vk-text)" }}>{claim.label}</div>
                    <div style={{ ...monoStyle, wordBreak: "break-all" }}>{claim.email ?? claim.claimUrl ?? ""}</div>
                  </div>
                  {claim.claimUrl &&
              <button
                type="button"
                className="settings-btn settings-btn-secondary"
                style={{ padding: "6px 10px", fontSize: 11, flexShrink: 0 }}
                onClick={() => void handleCopyClaimLink(claim)}>
                        {t("legacy.claimLinkCopy")}
                      </button>
              }
                </div>
            )}
            </div>
        }

            {}
            {isPremium &&
        <>
            <SectionTitle>{t("legacy.delay")}</SectionTitle>
            <div style={{
            background: "var(--vk-surface)", borderRadius: 14,
            border: "1px solid var(--vk-border)", padding: "14px 16px"
          }}>
              <p style={{ fontSize: 12, color: "var(--vk-text-muted)", margin: "0 0 10px", lineHeight: 1.5 }}>
                {t("legacy.delayDescription")}
              </p>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <button type="button" style={stepBtnStyle} onClick={() => setDelayDays((d) => Math.max(30, d - 30))}>−</button>
                <span style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: 800, color: "var(--vk-text)" }}>
                  {delayDays} {t("legacy.days")}
                </span>
                <button type="button" style={stepBtnStyle} onClick={() => setDelayDays((d) => Math.min(730, d + 30))}>+</button>
              </div>
            </div>

            {}
            <SectionTitle>{t("legacy.gracePeriod")}</SectionTitle>
            <div style={{
            background: "var(--vk-surface)", borderRadius: 14,
            border: "1px solid var(--vk-border)", padding: "14px 16px"
          }}>
              <p style={{ fontSize: 12, color: "var(--vk-text-muted)", margin: "0 0 10px", lineHeight: 1.5 }}>
                {t("legacy.gracePeriodDescription")}
              </p>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <button type="button" style={stepBtnStyle} onClick={() => setGraceDays((d) => Math.max(3, d - 1))}>−</button>
                <span style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: 800, color: "var(--vk-text)" }}>
                  {graceDays} {t("legacy.days")}
                </span>
                <button type="button" style={stepBtnStyle} onClick={() => setGraceDays((d) => Math.min(30, d + 1))}>+</button>
              </div>
            </div>

            {}
            <button
            type="button"
            disabled={beneficiaries.length === 0 || activating}
            onClick={handleActivate}
            style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              padding: "14px 24px", borderRadius: 12, fontWeight: 800, fontSize: 15,
              color: "#fff", border: "none",
              cursor: beneficiaries.length === 0 ? "not-allowed" : "pointer",
              opacity: beneficiaries.length === 0 ? 0.5 : 1,
              background: "var(--vk-accent)",
              marginTop: 8
            }}>
            
              {activating ? <span className="spinner" /> : <Shield size={18} />}
              {activating ? "..." : t("legacy.activate")}
            </button>
        </>
            }
          </div>
        }
      </div>

      {}
      {rearmConfirmOpen &&
      <ConfirmDialog
        open
        variant="danger"
        title={t("legacy.activate")}
        message={t("legacy.rearmConfirm")}
        confirmLabel={activating ? "..." : t("legacy.activate")}
        onConfirm={() => {
          setRearmConfirmOpen(false);
          void runActivate(true);
        }}
        onCancel={() => setRearmConfirmOpen(false)} />

      }
      {revokeConfirmOpen &&
      <ConfirmDialog
        open={revokeConfirmOpen}
        variant="danger"
        title={t("legacy.revoke")}
        message={t("legacy.revokeConfirm")}
        confirmLabel={revokePending ? "..." : t("legacy.revoke")}
        onConfirm={handleRevoke}
        onCancel={() => setRevokeConfirmOpen(false)} />

      }
    </motion.div>);

}



const actionBtnStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 12,
  padding: "12px 14px",
  background: "var(--vk-surface)",
  border: "1px solid var(--vk-border)",
  borderRadius: 14, cursor: "pointer",
  width: "100%", textAlign: "left"
};

const actionIconStyle: React.CSSProperties = {
  width: 36, height: 36, borderRadius: 10, flexShrink: 0,
  display: "flex", alignItems: "center", justifyContent: "center"
};

const actionLabelStyle: React.CSSProperties = {
  fontSize: 14, fontWeight: 600, color: "var(--vk-text)"
};

const beneficiaryRowStyle: React.CSSProperties = {
  display: "flex", alignItems: "center",
  padding: "12px 14px",
  background: "var(--vk-surface)",
  border: "1px solid var(--vk-border)",
  borderRadius: 14
};

const monoStyle: React.CSSProperties = {
  fontSize: 11, color: "var(--vk-text-muted)",
  fontFamily: "monospace"
};

const stepBtnStyle: React.CSSProperties = {
  width: 36, height: 36, borderRadius: "50%",
  background: "rgba(255,255,255,0.06)",
  border: "none", cursor: "pointer",
  fontSize: 18, fontWeight: 700, color: "var(--vk-accent)",
  display: "flex", alignItems: "center", justifyContent: "center"
};