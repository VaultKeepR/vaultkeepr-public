import { useState, useEffect, useRef, useCallback } from "react";
import { ConfirmDialog } from "./ConfirmDialog";
import { useConfirmDialog } from "../hooks/useConfirmDialog";
import { createPortal } from "react-dom";
import {
  ChevronLeft, Crown, Lock, ExternalLink,
  Download, Shield, Globe, User, Cloud,
  RefreshCw, Trash2, Timer, ClipboardCopy, Languages, Mail,
  AlertTriangle, Copy, Fingerprint, KeyRound, Settings, QrCode,
  X, ShieldCheck, Loader2 } from
"lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useVault } from "../context/VaultContext";
import { usePremium, PREMIUM_API_URL } from "../hooks/usePremium";
import { getOrCreateDeviceId, clearPremium } from "../lib/premium";
import { removeDevice, getDeviceLimitForTier } from "@vaultkeepr/premium";
import { initIdentityFromPassword } from "@vaultkeepr/smart-account";
import { MIN_BACKUP_PASSWORD_LENGTH } from "@vaultkeepr/core";
import { useLocale } from "../context/LocaleContext";
import { useTheme } from "../context/ThemeContext";
import { useDemoMode } from "../context/DemoContext";

import { AliasPanel } from "./AliasPanel";
import { FragmentedSetupPanel } from "./FragmentedSetupPanel";
import { sendMessage } from "../lib/chromeMessaging";
import { createJoinCode } from "../lib/keyJoinFlow";
import { setPanicMode as setPanicModeSetting } from "../lib/panicMode";
import { clearGeneratedHistory } from "../lib/generatedPasswordHistory";
import { isPasskeyPrfAvailable } from "../lib/uiHelpers";
import { getPersonalNode, setPersonalNode, parsePersonalNodeConfig, testPersonalNode, type PersonalNodeConfig } from "../lib/personalNode";
import { useIpfsSave } from "../hooks/useIpfsSave";
import { toast } from "sonner";
import { Toggle, Badge, SettingsCard, SettingsRow, SectionTitle } from "./SettingsUI";
import { DeleteAllDataModal } from "./DeleteAllDataModal";
import { WalletSignOverlay } from "./WalletSignOverlay";
import { PairQrCode } from "./PairQrCode";
import { PairSendQrCode } from "./PairSendQrCode";
import { LegacyPanel } from "./LegacyPanel";
import { PqSelfTestPanel } from "./PqSelfTestPanel";
import { PqMigrationPanel } from "./PqMigrationPanel";
import { enrollPrfPasskey } from "../lib/enrollPrf";
import { buildPrfCreateOptions, buildPrfDiagnosticLine, buildPrfGetOptions, buildPrfSalt, getCanonicalExtensionRpId, toCredentialDescriptor } from "../lib/prfWebauthn";
import { classifyPrfCredential, credentialHealthLabelKey, type PrfCredentialLike } from "../lib/prfPasskeyState";
import { evaluatePairPrfCoverageFromStorage } from "../lib/pairPrfCoverage";

declare const __DEV__: boolean | undefined;

type UnlockDelegationUi =
{status: "none";} |
{status: "expired";} |
{status: "otherWallet";expiresAtMs: number;} |
{status: "active";expiresAtMs: number;};

function pairPrfNoticeText(kind: "covered" | "reEnroll", t: (k: string) => string, locale: string): string {
  const key = kind === "covered" ? "pairImportPrf.covered" : "pairImportPrf.reEnroll";
  const v = t(key);
  if (v && v !== key) return v;
  if (kind === "covered") {
    return locale === "fr" ? "Empreinte active pour ce coffre" : "Fingerprint unlock active for this vault";
  }
  return locale === "fr" ? "Ré-activez votre empreinte pour ce coffre" : "Re-enable your fingerprint for this vault";
}

const SESSION_OPTIONS = [
{ value: "close", labelKey: "settings.sessionDurationClose" },
{ value: "60", labelKey: "settings.sessionDuration1h" },
{ value: "1440", labelKey: "settings.sessionDuration24h" },
{ value: "10080", labelKey: "settings.sessionDuration7d" },
{ value: "43200", labelKey: "settings.sessionDuration30d" }];


const DELEGATION_OPTIONS = [
{ value: 24, labelKey: "settings.unlockDelegation24h" },
{ value: 168, labelKey: "settings.unlockDelegation7d" },
{ value: 336, labelKey: "settings.unlockDelegation14d" },
{ value: 720, labelKey: "settings.unlockDelegation30d" }];


export function SettingsView() {
  const [joinCodeShown, setJoinCodeShown] = useState<string | null>(null);
  const [joinCodeBusy, setJoinCodeBusy] = useState(false);
  const { t, locale, setLocale } = useLocale();
  const { theme, setTheme } = useTheme();
  const { isDemoMode, setIsDemoMode, isDeveloper } = useDemoMode();
  const [sessionTtl, setSessionTtl] = useState("1440");
  const [unlockDelegationHours, setUnlockDelegationHours] = useState(168);
  const [unlockDelegationUi, setUnlockDelegationUi] = useState<UnlockDelegationUi | null>(null);
  const [premiumKeyInput, setPremiumKeyInput] = useState("");
  const [premiumKeyError, setPremiumKeyError] = useState("");
  const [syncIpfsBusy, setSyncIpfsBusy] = useState(false);
  const [lastUploadCid, setLastUploadCid] = useState<string | null>(null);
  const [lastUploadStatus, setLastUploadStatus] = useState<{state?: "saved" | "pending" | "failed";ok?: boolean;cid?: string | null;error?: string | null;} | null>(null);
  const [fragmentedSetupOpen, setFragmentedSetupOpen] = useState(false);
  const [legacyPanelOpen, setLegacyPanelOpen] = useState(false);

  const [clipboardClearOn, setClipboardClearOn] = useState(true);
  const [panicMode, setPanicMode] = useState(false);



  const [persistSession, setPersistSession] = useState(true);

  const [syncFrequency, setSyncFrequency] = useState("5");

  const [tosAnalysisOn, setTosAnalysisOn] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [showPairQr, setShowPairQr] = useState(false);
  const [showPairSendQr, setShowPairSendQr] = useState(false);
  const [currentView, setCurrentView] = useState<"menu" | "security" | "privacy" | "account" | "sync" | "general" | "premium" | "device-sync">("menu");
  const [hasPasskeyPrf, setHasPasskeyPrf] = useState(false);
  const [isPrfOnlyVault, setIsPrfOnlyVault] = useState(false);
  const [hasBackupPassword, setHasBackupPassword] = useState(false);
  const [backupPwdOpen, setBackupPwdOpen] = useState(false);
  const [backupPwd, setBackupPwd] = useState("");
  const [backupPwdConfirm, setBackupPwdConfirm] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [pairPrfNotice, setPairPrfNotice] = useState<{ covered: boolean } | null>(null);
  const [pairPrfEnrollBusy, setPairPrfEnrollBusy] = useState(false);
  const [pairPrfEnrollError, setPairPrfEnrollError] = useState("");


  useEffect(() => {
    void sendMessage({ type: "GET_LAST_UPLOAD_STATUS" }).
    then((r) => {
      const status = r as {state?: "saved" | "pending" | "failed";ok?: boolean;cid?: string | null;error?: string | null;} | undefined;
      if (!status) return;
      setLastUploadStatus(status);
      if (status.cid) setLastUploadCid(status.cid);
    }).
    catch(() => undefined);
  }, []);

  useEffect(() => {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get(["vaultKeeperPrfCredentials", "vaultKeeperVaultMode"], (data) => {
        const creds = data?.vaultKeeperPrfCredentials;
        setHasPasskeyPrf(Array.isArray(creds) && creds.length > 0);
        setIsPrfOnlyVault(data?.vaultKeeperVaultMode === "prf-only");
      });
    }
  }, []);


  useEffect(() => {
    sendMessage<{hasBackupPassword?: boolean;}>({ type: "GET_BACKUP_PASSWORD_STATUS" }).
    then((res) => setHasBackupPassword(!!res?.hasBackupPassword)).
    catch(() => {});
  }, []);


  useEffect(() => {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get("vk_sync_frequency", (r) => {
        const v = r?.vk_sync_frequency;
        if (typeof v === "string" && v) setSyncFrequency(v);
      });
    }
  }, []);


  useEffect(() => {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get("vk_tos_analysis_enabled", (r) => {
        setTosAnalysisOn(r?.vk_tos_analysis_enabled === true);
      });
    }
  }, []);

  const [tosModelProgress, setTosModelProgress] = useState<{
    stage?: string;
    received?: number;
    total?: number;
    done?: boolean;
    error?: string;
  } | null>(null);

  useEffect(() => {
    const key = "vk_tos_model_progress";
    if (typeof chrome === "undefined" || !chrome.storage?.local) return;
    chrome.storage.local.get(key, (r) => {
      setTosModelProgress(r?.[key] || null);
    });
    const storageListener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === "local" && changes[key]) {
        setTosModelProgress(changes[key].newValue || null);
      }
    };
    chrome.storage.onChanged.addListener(storageListener);
    const messageListener = (msg: any) => {
      if (msg?.type === "SLM_PROGRESS" && msg.progress) {
        setTosModelProgress({
          stage: String(msg.progress),
          received: typeof msg.received === "number" ? msg.received : undefined,
          total: typeof msg.total === "number" ? msg.total : undefined,
          done: msg.progress === "done",
          error: msg.progress === "error" ? "download-failed" : undefined
        });
      }
    };
    chrome.runtime.onMessage.addListener(messageListener);
    return () => {
      chrome.storage.onChanged.removeListener(storageListener);
      chrome.runtime.onMessage.removeListener(messageListener);
    };
  }, []);




  const handleTosAnalysisToggle = (v: boolean) => {
    setTosAnalysisOn(v);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vk_tos_analysis_enabled: v });
    }
    if (v && typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: "ENSURE_TOS_MODEL" }).catch(() => {});
    }
  };



  const handleSyncFrequency = (v: string) => {
    setSyncFrequency(v);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vk_sync_frequency: v });
    }
    sendMessage({ type: "RESTART_AUTO_SYNC_ALARM" }).catch(() => {});
  };


  useEffect(() => {
    if (typeof chrome !== "undefined" && chrome.storage?.session) {
      chrome.storage.session.get("vaultKeeperDeletePending", (r: Record<string, unknown>) => {
        if (r.vaultKeeperDeletePending) setDeleteAllOpen(true);
      });
    }
  }, []);


  useEffect(() => {
    const handler = () => setCurrentView("premium");
    window.addEventListener("open-premium", handler);
    return () => window.removeEventListener("open-premium", handler);
  }, []);

  const {
    lockVault, exportVault, exportVaultEncrypted, exportVaultPgp,
    importVaultFile, deduplicateVault, syncFromIpfs, setSettingsOpen, entries, setEntries, address
  } = useVault();
  const {
    isPremium, premiumUntil, premiumUserId,
    licenseKey, devices, licenseTier, activateKey, getUpgradeUrl, refresh
  } = usePremium(address || undefined);
  const {
    ipfsSaveOpen, setIpfsSaveOpen, ipfsSavePassword, setIpfsSavePassword,
    ipfsSaving, ipfsSaveInputRef, openIpfsSave, doIpfsSave,
    signOverlay, closeSignOverlay
  } = useIpfsSave();

  const [currentDeviceId, setCurrentDeviceId] = useState("");
  useEffect(() => {
    getOrCreateDeviceId(address || undefined).then(setCurrentDeviceId);
  }, [address]);

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome?.storage?.local) return;
    chrome.storage.local.get(
      ["vaultKeeperSessionTtl", "vaultKeeperUnlockDelegationHours", "vaultKeeperClipboardClear", "vaultKeeperPersistSession", "vaultKeeperPanicMode"],
      (r: Record<string, string | undefined>) => {
        if (r.vaultKeeperSessionTtl) setSessionTtl(r.vaultKeeperSessionTtl);
        const h = r.vaultKeeperUnlockDelegationHours;
        const n = h != null ? parseInt(h, 10) : NaN;
        if (Number.isFinite(n) && [24, 168, 336, 720].includes(n)) setUnlockDelegationHours(n);
        if (r.vaultKeeperClipboardClear === "false") setClipboardClearOn(false);
        if (r.vaultKeeperPanicMode === "true") setPanicMode(true);
        if (r.vaultKeeperPersistSession === "false") setPersistSession(false);
      }
    );
  }, []);

  const refreshUnlockDelegationUi = useCallback(() => {
    sendMessage<UnlockDelegationUi>({ type: "GET_UNLOCK_DELEGATION_STATUS" }).
    then((r) => {
      if (r && typeof r === "object" && "status" in r) setUnlockDelegationUi(r);else
      setUnlockDelegationUi({ status: "none" });
    }).
    catch(() => setUnlockDelegationUi({ status: "none" }));
  }, []);

  useEffect(() => {
    refreshUnlockDelegationUi();
    if (typeof chrome === "undefined" || !chrome?.storage?.onChanged) return;
    const onStorage = (changes: {[k: string]: chrome.storage.StorageChange;}, area: string) => {
      if (area === "local" && "vaultKeeperUnlockDelegation" in changes) refreshUnlockDelegationUi();
    };
    chrome.storage.onChanged.addListener(onStorage);
    return () => chrome.storage.onChanged.removeListener(onStorage);
  }, [refreshUnlockDelegationUi]);

  const handleSessionTtl = (v: string) => {
    setSessionTtl(v);
    if (typeof chrome !== "undefined" && chrome?.storage?.local) chrome.storage.local.set({ vaultKeeperSessionTtl: v });
  };

  const handleUnlockDelegationHours = (hours: number) => {
    setUnlockDelegationHours(hours);
    sendMessage({ type: "RENEW_UNLOCK_DELEGATION", hours } as any).then(() => {
      refreshUnlockDelegationUi();
    });
  };

  const handleSyncIpfs = async () => {
    setSyncIpfsBusy(true);
    try {await syncFromIpfs();} finally {setSyncIpfsBusy(false);}
  };

  // « Nœud IPFS perso » : empty = managed cloud (default). Free, not premium-gated.
  const [personalNodeCfg, setPersonalNodeCfg] = useState<PersonalNodeConfig | null>(null);
  const [personalNodeActive, setPersonalNodeActive] = useState(false);
  const [personalNodeTest, setPersonalNodeTest] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [personalNodePasteInvalid, setPersonalNodePasteInvalid] = useState(false);

  useEffect(() => {
    getPersonalNode().then((cfg) => {
      setPersonalNodeCfg(cfg || { rpcUrl: "", token: "", gatewayUrl: "", ipnsName: "" });
      setPersonalNodeActive(!!cfg);
    });
  }, []);

  const handlePersonalNodeSave = async () => {
    const cfg = personalNodeCfg;
    if (!cfg || !cfg.rpcUrl.trim() || !cfg.token.trim()) {
      // Empty = managed cloud: the mode switch is the field being filled or not.
      await setPersonalNode(null);
      setPersonalNodeActive(false);
      toast.success(t("settings.personalNodeSaved"));
      return;
    }
    // Non-localhost RPC origins need an optional host permission for the popup/SW fetch.
    try {
      const u = new URL(cfg.rpcUrl);
      const isLocal = u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]";
      if (!isLocal && typeof chrome !== "undefined" && chrome?.permissions?.request) {
        await chrome.permissions.request({ origins: [`${u.protocol}//${u.hostname}/*`] });
      }
    } catch { /* permissions API unavailable (tests): save anyway */ }
    await setPersonalNode(cfg);
    setPersonalNodeActive(true);
    toast.success(t("settings.personalNodeSaved"));
  };

  const handlePersonalNodePaste = async () => {
    setPersonalNodePasteInvalid(false);
    try {
      const text = await navigator.clipboard.readText();
      const cfg = parsePersonalNodeConfig(text);
      if (!cfg) { setPersonalNodePasteInvalid(true); return; }
      setPersonalNodeCfg({ ...cfg, gatewayUrl: cfg.gatewayUrl || personalNodeCfg?.gatewayUrl || "", ipnsName: personalNodeCfg?.ipnsName || "" });
    } catch {
      setPersonalNodePasteInvalid(true);
    }
  };

  const handlePersonalNodeTest = async () => {
    if (!personalNodeCfg?.rpcUrl || !personalNodeCfg?.token) return;
    setPersonalNodeTest("testing");
    setPersonalNodeTest((await testPersonalNode(personalNodeCfg)) ? "ok" : "fail");
  };

  const handlePersonalNodeClear = async () => {
    await setPersonalNode(null);
    setPersonalNodeCfg({ rpcUrl: "", token: "", gatewayUrl: "", ipnsName: "" });
    setPersonalNodeActive(false);
    setPersonalNodeTest("idle");
    toast.success(t("settings.personalNodeSaved"));
  };

  const handleImport = () => fileInputRef.current?.click();
  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) importVaultFile(file);
  };

  const handlePairPrfEnroll = async () => {
    setPairPrfEnrollBusy(true);
    setPairPrfEnrollError("");
    try {
      const res = await enrollPrfPasskey();
      if (res.ok) {
        setPairPrfNotice({ covered: true });
      } else {
        setPairPrfEnrollError(res.error || t("passkey.enrollmentFailed"));
      }
    } catch (e) {
      const err = e as Error;
      setPairPrfEnrollError(err?.message || t("passkey.enrollmentFailed"));
    } finally {
      setPairPrfEnrollBusy(false);
    }
  };

  const dismissPairPrfNotice = () => {
    setPairPrfNotice(null);
    setPairPrfEnrollError("");
    setSettingsOpen(false);
  };

  const handleActivatePremium = async () => {
    setPremiumKeyError("");
    const result = await activateKey(premiumKeyInput);
    if (result.ok) setPremiumKeyInput("");else
    setPremiumKeyError(result.error || "Erreur");
  };

  const formatPremiumUntil = (iso: string | null) => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US", { day: "numeric", month: "long", year: "numeric" });
    } catch {return iso;}
  };

  const handleClipboardToggle = (v: boolean) => {
    setClipboardClearOn(v);
    if (typeof chrome !== "undefined" && chrome?.storage?.local) chrome.storage.local.set({ vaultKeeperClipboardClear: String(v) });
  };

  const handlePanicToggle = async (v: boolean) => {
    setPanicMode(v);
    await setPanicModeSetting(v);
    // Purge generated-password history in both directions; leaving panic
    // mode also locks the vault first (nothing stays accessible under the
    // relaxed settings without re-auth).
    await clearGeneratedHistory();
    if (!v) lockVault();
  };

  const handlePersistSessionToggle = (v: boolean) => {
    setPersistSession(v);
    if (typeof chrome !== "undefined" && chrome?.storage?.local) {
      chrome.storage.local.set({ vaultKeeperPersistSession: String(v) });
    }


    if (!v && typeof chrome !== "undefined" && chrome?.storage?.session) {
      chrome.storage.session.remove("vaultKeeperCachedPassword");
    }
    sendMessage({ type: "SET_PERSIST_SESSION", enabled: v }).catch(() => {});
  };

  return (
    <motion.div
      className="settings-view"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
      
      {}
      <header className="settings-header">
        <button type="button" className="btn-icon" onClick={() => currentView === "menu" ? setSettingsOpen(false) : setCurrentView("menu")} title={t("common.back")} aria-label={t("common.back")}>
          <ChevronLeft size={20} strokeWidth={2.5} />
        </button>
        <h2 className="settings-title">
          {currentView === "menu" && t("settings.title")}
          {currentView === "security" && t("locked.security")}
          {currentView === "privacy" && t("settings.privacy")}
          {currentView === "account" && t("locked.tabAccount")}
          {currentView === "sync" && t("locked.tabSync")}
          {currentView === "premium" && t("header.premium")}
          {currentView === "general" && t("locked.tabGeneral")}
          {currentView === "device-sync" && (t("sync.scannerConnectedDevices") || "Device Sync")}
        </h2>
      </header>

      {}
      {pairPrfNotice &&
      <div
        role="status"
        aria-live="polite"
        data-testid="pair-prf-notice"
        style={{
          margin: "10px 16px 0",
          padding: "10px 12px",
          borderRadius: 12,
          display: "flex",
          alignItems: "flex-start",
          gap: 10,
          background: pairPrfNotice.covered ? "rgba(16,185,129,0.1)" : "rgba(245,158,11,0.12)",
          border: `1px solid ${pairPrfNotice.covered ? "rgba(16,185,129,0.3)" : "rgba(245,158,11,0.35)"}`
        }}>
        
        {pairPrfNotice.covered ?
        <ShieldCheck size={16} style={{ color: "#34d399", flexShrink: 0, marginTop: 1 }} /> :
        <Fingerprint size={16} style={{ color: "#f59e0b", flexShrink: 0, marginTop: 1 }} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--vk-text, #fff)" }}>
            {pairPrfNoticeText(pairPrfNotice.covered ? "covered" : "reEnroll", t, locale)}
          </div>
          {!pairPrfNotice.covered &&
          <>
            {pairPrfEnrollError &&
            <div style={{ fontSize: 11, color: "#ef4444", marginTop: 4 }}>{pairPrfEnrollError}</div>}
            <button
            type="button"
            className="settings-btn settings-btn-secondary"
            onClick={handlePairPrfEnroll}
            disabled={pairPrfEnrollBusy}
            style={{ marginTop: 8, display: "inline-flex", alignItems: "center", gap: 6 }}>
              
              {pairPrfEnrollBusy ?
              <Loader2 size={13} style={{ animation: "spin 2s linear infinite" }} /> :
              <Fingerprint size={13} />}
              {t("postSyncPrf.enable")}
            </button>
          </>}
        </div>
        <button
        type="button"
        className="btn-icon"
        onClick={dismissPairPrfNotice}
        title={t("common.close")}
        aria-label={t("common.close")}
        style={{ flexShrink: 0 }}>
          
          <X size={14} />
        </button>
      </div>}

      {}
      <div className="settings-v2-scroll">

        {currentView === "menu" &&
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {}
            <SettingsCard className="menu-group" style={{ padding: 0 }}>
              <SettingsRow icon={<Settings size={18} stroke="var(--vk-accent)" />} iconBg="var(--vk-accent-soft)" label={t("locked.tabGeneral")} onClick={() => setCurrentView("general")} action={<ChevronLeft size={16} stroke="var(--vk-text-muted)" style={{ transform: "rotate(180deg)" }} />} />
              <SettingsRow icon={<User size={18} stroke="var(--vk-accent)" />} iconBg="var(--vk-accent-soft)" label={t("locked.tabAccount")} onClick={() => setCurrentView("account")} action={<ChevronLeft size={16} stroke="var(--vk-text-muted)" style={{ transform: "rotate(180deg)" }} />} />
              <SettingsRow icon={<Shield size={18} stroke="var(--vk-accent)" />} iconBg="var(--vk-accent-soft)" label={t("locked.security")} onClick={() => setCurrentView("security")} action={<ChevronLeft size={16} stroke="var(--vk-text-muted)" style={{ transform: "rotate(180deg)" }} />} />
              <SettingsRow icon={<Shield size={18} stroke="var(--vk-accent)" />} iconBg="var(--vk-accent-soft)" label={t("settings.privacy")} onClick={() => setCurrentView("privacy")} action={<ChevronLeft size={16} stroke="var(--vk-text-muted)" style={{ transform: "rotate(180deg)" }} />} />
              <SettingsRow icon={<Shield size={18} stroke="var(--vk-accent)" />} iconBg="var(--vk-accent-soft)" label={t("legacy.title")} onClick={() => setLegacyPanelOpen(true)} action={<ChevronLeft size={16} stroke="var(--vk-text-muted)" style={{ transform: "rotate(180deg)" }} />} />
              <SettingsRow icon={<Cloud size={18} stroke="var(--vk-accent)" />} iconBg="var(--vk-accent-soft)" label={t("locked.tabSync")} onClick={() => setCurrentView("sync")} action={<ChevronLeft size={16} stroke="var(--vk-text-muted)" style={{ transform: "rotate(180deg)" }} />} />
              <SettingsRow icon={<QrCode size={18} stroke="var(--vk-accent)" />} iconBg="var(--vk-accent-soft)" label={t("sync.scannerConnectedDevices") || "Device Sync"} onClick={() => setCurrentView("device-sync")} action={<ChevronLeft size={16} stroke="var(--vk-text-muted)" style={{ transform: "rotate(180deg)" }} />} last />
            </SettingsCard>

            {}
            <SettingsCard className="menu-group" style={{ padding: 0, marginTop: 4 }}>
              <SettingsRow
              icon={<Crown size={18} stroke="var(--vk-accent)" />}
              iconBg="var(--vk-accent-soft, rgba(239,68,68,0.12))"
              label={t("header.premium")}
              onClick={() => setCurrentView("premium")}
              action={
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {isPremium && <Badge variant="green">{t("locked.active")}</Badge>}
                    <ChevronLeft size={16} stroke="var(--vk-text-muted)" style={{ transform: "rotate(180deg)" }} />
                  </div>
              }
              last />
            
            </SettingsCard>
            
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
              <button type="button" className="settings-btn settings-btn-secondary" onClick={() => lockVault()}>
                <Lock size={16} />
                {t("header.lockVault")}
              </button>
            </div>

            {typeof __DEV__ === "boolean" && __DEV__ && (
              <>
                <PqSelfTestPanel />
                <PqMigrationPanel />
              </>
            )}
            
            <div style={{ textAlign: "center", marginTop: 24, paddingBottom: 24 }}>
              <div style={{ fontSize: 12, color: "var(--vk-text-muted)", fontWeight: 600 }}>VaultKeepR</div>
              <div style={{ fontSize: 11, color: "var(--vk-text-muted)", marginTop: 4 }}>{t("locked.version")} {typeof chrome !== "undefined" && chrome.runtime?.getManifest ? chrome.runtime.getManifest().version : "1.6.5"}</div>
              <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 16, marginTop: 6 }}>
              <a
              href="https://vaultkeepr.xyz/changelog"
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontSize: 11, color: "var(--vk-accent)", display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none" }}>
              
                {t("landing.footerChangelog")}
                <ExternalLink size={10} />
              </a>
              <a
              href="mailto:support@vaultkeepr.xyz"
              style={{ fontSize: 11, color: "var(--vk-accent)", display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none" }}>
              
                {t("settings.contactSupport")}
                <Mail size={10} />
              </a>
              </div>
            </div>
          </div>
        }

        {currentView === "sync" &&
        <>

            {}
            <SectionTitle>{t("keyJoin.createTitle")}</SectionTitle>
            <SettingsCard>
              <SettingsRow
                icon={<RefreshCw size={18} stroke="var(--vk-text-muted)" />}
                iconBg="rgba(255,255,255,0.05)"
                label={t("keyJoin.createTitle")}
                description={t("keyJoin.createIntro")}
                action={
                  <button
                    type="button"
                    className="settings-btn settings-btn-primary"
                    style={{ padding: "6px 12px", fontSize: 12 }}
                    disabled={joinCodeBusy}
                    onClick={async () => {
                      setJoinCodeBusy(true);
                      try {
                        const outcome = await createJoinCode((m) => sendMessage(m));
                        if (outcome.kind === "code") setJoinCodeShown(outcome.code);
                        else toast.error(t(outcome.textKey));
                      } finally {
                        setJoinCodeBusy(false);
                      }
                    }}>
                    {joinCodeBusy ? <span className="spinner" /> : null}
                    {t("keyJoin.createButton")}
                  </button>
                }
              />
              {joinCodeShown && (
                <div style={{ padding: "0 16px 16px", fontFamily: "monospace", fontSize: 18, letterSpacing: 2, color: "var(--vk-text)", userSelect: "all" }}>
                  {joinCodeShown}
                </div>
              )}
            </SettingsCard>
            <SectionTitle>{t("locked.tabSync")}</SectionTitle>
            <SettingsCard>
              {}
          <SettingsRow
              icon={<RefreshCw size={18} stroke="var(--vk-text-muted)" />}
              iconBg="rgba(255,255,255,0.05)"
              label="IPFS Backup"
              description={t("locked.syncIpfsHint")}
              action={
              <div style={{ display: "flex", gap: 6 }}>
                {!ipfsSaveOpen &&
                <button type="button" className="settings-btn settings-btn-primary" style={{ padding: "6px 12px", fontSize: 12 }} onClick={openIpfsSave}>
                    {t("common.save")}
                  </button>
                }
                <button type="button" className="settings-btn settings-btn-secondary" style={{ padding: "6px 12px", fontSize: 12 }} onClick={handleSyncIpfs} disabled={syncIpfsBusy}>
                  {syncIpfsBusy ? <span className="spinner" /> : null}
                  {syncIpfsBusy ? t("locked.syncIpfsBusy") : t("common.sync")}
                </button>
              </div>
              } />
            
          {ipfsSaveOpen &&
            <div style={{ padding: "0 18px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
              <input
                ref={ipfsSaveInputRef}
                type="password"
                className="add-input"
                placeholder={t("header.saveToIpfsPlaceholder")}
                value={ipfsSavePassword}
                onChange={(e) => setIpfsSavePassword(e.target.value)}
                onKeyDown={(e) => {if (e.key === "Enter") doIpfsSave();}} />
              
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="settings-btn settings-btn-primary" onClick={() => doIpfsSave()} disabled={ipfsSaving} style={{ flex: 1 }}>
                  {ipfsSaving ? <span className="spinner" /> : <RefreshCw size={14} />}
                  {ipfsSaving ? t("header.saving") : t("common.save")}
                </button>
                <button type="button" className="settings-btn settings-btn-secondary" onClick={() => setIpfsSaveOpen(false)}>
                  {t("common.cancel")}
                </button>
              </div>
            </div>
            }

          {}

          {}
          <div style={{ padding: "12px 18px 4px" }}>
            <div className="detail-field-label" style={{ marginBottom: 6, fontSize: 11 }}>{t("settings.personalNodeTitle")}</div>
            <div style={{ fontSize: 12, color: "var(--vk-text-muted)", lineHeight: 1.35, marginBottom: 8 }}>{t("settings.personalNodeHint")}</div>
            <button type="button" className="settings-btn settings-btn-secondary" style={{ padding: "6px 14px", fontSize: 12 }} onClick={handlePersonalNodePaste}>
              {t("settings.personalNodePaste")}
            </button>
          </div>
          {personalNodePasteInvalid &&
            <div style={{ padding: "0 18px 10px", fontSize: 11, color: "#f87171" }}>{t("settings.personalNodePasteInvalid")}</div>
          }
          {personalNodeActive &&
            <div style={{ padding: "0 18px 10px", fontSize: 11, color: "var(--vk-accent)" }}>
              {t("settings.personalNodeActive")}
            </div>
          }
          <div style={{ padding: "10px 18px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
            <div>
              <div className="detail-field-label" style={{ marginBottom: 6, fontSize: 11 }}>{t("settings.personalNodeRpcLabel")}</div>
              <input
                type="url"
                className="add-input"
                placeholder="http://127.0.0.1:5001"
                value={personalNodeCfg?.rpcUrl ?? ""}
                onChange={(e) => setPersonalNodeCfg((c) => ({ ...(c || { rpcUrl: "", token: "", gatewayUrl: "", ipnsName: "" }), rpcUrl: e.target.value }))}
                style={{ width: "100%" }} />
            </div>
            <div>
              <div className="detail-field-label" style={{ marginBottom: 6, fontSize: 11 }}>{t("settings.personalNodeTokenLabel")}</div>
              <input
                type="password"
                className="add-input"
                value={personalNodeCfg?.token ?? ""}
                onChange={(e) => setPersonalNodeCfg((c) => ({ ...(c || { rpcUrl: "", token: "", gatewayUrl: "", ipnsName: "" }), token: e.target.value }))}
                style={{ width: "100%" }} />
            </div>
            <div>
              <div className="detail-field-label" style={{ marginBottom: 6, fontSize: 11 }}>Gateway URL</div>
              <input
                type="url"
                className="add-input"
                placeholder="http://127.0.0.1:8080"
                value={personalNodeCfg?.gatewayUrl ?? ""}
                onChange={(e) => setPersonalNodeCfg((c) => ({ ...(c || { rpcUrl: "", token: "", gatewayUrl: "", ipnsName: "" }), gatewayUrl: e.target.value }))}
                style={{ width: "100%" }} />
            </div>
            <div>
              <div className="detail-field-label" style={{ marginBottom: 6, fontSize: 11 }}>{t("settings.personalNodeIpnsLabel")}</div>
              <input
                className="add-input"
                placeholder={t("settings.personalNodeIpnsPending")}
                value={personalNodeCfg?.ipnsName ?? ""}
                onChange={(e) => setPersonalNodeCfg((c) => ({ ...(c || { rpcUrl: "", token: "", gatewayUrl: "", ipnsName: "" }), ipnsName: e.target.value }))}
                style={{ width: "100%" }} />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="settings-btn settings-btn-secondary" style={{ flex: 1 }} onClick={handlePersonalNodeTest} disabled={personalNodeTest === "testing"}>
                {personalNodeTest === "testing" ? <span className="spinner" /> : null}
                {t("settings.personalNodeTest")}
              </button>
              <button type="button" className="settings-btn settings-btn-primary" style={{ flex: 1 }} onClick={handlePersonalNodeSave}>
                {t("settings.personalNodeSaved")}
              </button>
              {personalNodeActive &&
                <button type="button" className="settings-btn settings-btn-secondary" style={{ flex: 1 }} onClick={handlePersonalNodeClear}>
                  {t("settings.personalNodeClear")}
                </button>
              }
            </div>
            {personalNodeTest === "ok" &&
              <div style={{ fontSize: 11, color: "#34d399" }}>{t("settings.personalNodeTestOk")}</div>
            }
            {personalNodeTest === "fail" &&
              <div style={{ fontSize: 11, color: "#f87171" }}>{t("settings.personalNodeTestFail")}</div>
            }
          </div>

          {}
          <SettingsRow
              icon={<Shield size={18} stroke="var(--vk-accent)" />}
              iconBg="var(--vk-accent-soft)"
              label={t("fragmented.title")}
              description={isPremium ? t("locked.passwordHealthDesc") : t("alias.premiumRequired")}
              action={
              isPremium ?
              (isPrfOnlyVault && !hasBackupPassword ?
                <button type="button" className="settings-btn settings-btn-secondary" style={{ padding: "6px 14px", fontSize: 12 }} onClick={() => setBackupPwdOpen(true)}>{t("backupPassword.set")}</button> :
                <button type="button" className="settings-btn settings-btn-secondary" style={{ padding: "6px 14px", fontSize: 12 }} onClick={() => setFragmentedSetupOpen(true)}>{t("common.configure")}</button>) :
              <Badge variant="accent"><Crown size={10} /> Premium</Badge>
              }
              last />
          {isPremium && isPrfOnlyVault && !hasBackupPassword ?
          <div style={{ padding: "0 16px 8px", fontSize: 12, color: "var(--vk-text-muted)", display: "flex", gap: 6, alignItems: "flex-start" }}>
            <AlertTriangle size={14} stroke="#fbbf24" style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{t("backupPassword.shamirRequired")}</span>
          </div> : null}

          </SettingsCard>

          {}
          <SectionTitle>{t("locked.tabExportImport")}</SectionTitle>

          {}
          <SettingsCard>
            <div style={{ padding: "14px 18px 16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: "rgba(52,211,153,0.12)",
                  display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
                }}>
                  <Download size={16} stroke="#34d399" />
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--vk-text)" }}>{t("header.export")}</div>
                  <div style={{ fontSize: 11, color: "var(--vk-text-muted)", marginTop: 1 }}>{entries.length} {t("listScreen.entries")}</div>
                </div>
              </div>

              {}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="settings-export-pill"
                  onClick={exportVault}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 500,
                    background: "rgba(52,211,153,0.08)", border: "1px solid rgba(52,211,153,0.2)",
                    color: "#34d399", cursor: "pointer",
                    transition: "all 0.2s ease"
                  }}
                  onMouseEnter={(e) => {e.currentTarget.style.background = "rgba(52,211,153,0.15)";e.currentTarget.style.borderColor = "rgba(52,211,153,0.4)";}}
                  onMouseLeave={(e) => {e.currentTarget.style.background = "rgba(52,211,153,0.08)";e.currentTarget.style.borderColor = "rgba(52,211,153,0.2)";}}>
                  
                  <Download size={12} /> JSON
                </button>

                <button
                  type="button"
                  className="settings-export-pill"
                  onClick={exportVaultEncrypted}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 500,
                    background: "var(--vk-accent-soft)", border: "1px solid rgba(229,87,87,0.25)",
                    color: "var(--vk-accent)", cursor: "pointer",
                    transition: "all 0.2s ease"
                  }}
                  onMouseEnter={(e) => {e.currentTarget.style.background = "rgba(229,87,87,0.18)";e.currentTarget.style.borderColor = "rgba(229,87,87,0.45)";}}
                  onMouseLeave={(e) => {e.currentTarget.style.background = "var(--vk-accent-soft)";e.currentTarget.style.borderColor = "rgba(229,87,87,0.25)";}}>
                  
                  <Lock size={12} /> {t("header.exportEncrypted")}
                </button>

                <button
                  type="button"
                  className="settings-export-pill"
                  onClick={exportVaultPgp}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 500,
                    background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.2)",
                    color: "#f59e0b", cursor: "pointer",
                    transition: "all 0.2s ease"
                  }}
                  onMouseEnter={(e) => {e.currentTarget.style.background = "rgba(245,158,11,0.15)";e.currentTarget.style.borderColor = "rgba(245,158,11,0.4)";}}
                  onMouseLeave={(e) => {e.currentTarget.style.background = "rgba(245,158,11,0.08)";e.currentTarget.style.borderColor = "rgba(245,158,11,0.2)";}}>
                  
                  <KeyRound size={12} /> Encrypted (.asc)
                </button>
              </div>
            </div>
          </SettingsCard>

          {}
          <SettingsCard>
            <div style={{ padding: "14px 18px 16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: "rgba(251,191,36,0.12)",
                  display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
                }}>
                  <Download size={16} stroke="#fbbf24" style={{ transform: "rotate(180deg)" }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--vk-text)" }}>{t("header.import")}</div>
                  <div style={{ fontSize: 11, color: "var(--vk-text-muted)", marginTop: 1, lineHeight: 1.35 }}>
                    Bitwarden, ProtonPass, 1Password, LastPass, Chrome, Dashlane, CSV, encrypted export
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleImport}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 500,
                    background: "rgba(251,191,36,0.08)", border: "1px solid rgba(251,191,36,0.2)",
                    color: "#fbbf24", cursor: "pointer", flexShrink: 0,
                    transition: "all 0.2s ease"
                  }}
                  onMouseEnter={(e) => {e.currentTarget.style.background = "rgba(251,191,36,0.15)";e.currentTarget.style.borderColor = "rgba(251,191,36,0.4)";}}
                  onMouseLeave={(e) => {e.currentTarget.style.background = "rgba(251,191,36,0.08)";e.currentTarget.style.borderColor = "rgba(251,191,36,0.2)";}}>
                  
                  <Download size={12} style={{ transform: "rotate(180deg)" }} /> {t("header.import")}
                </button>
              </div>
            </div>
            <input ref={fileInputRef} type="file" accept=".json,.csv,.1pif,.asc,.gpg,.pgp" style={{ display: "none" }} onChange={onFileChange} />
          </SettingsCard>

          {}

          </>
        }

        {currentView === "security" &&
        <>
            {}
        <SectionTitle>{t("locked.security")}</SectionTitle>
        <SettingsCard>
          {}
          <SettingsRow
              icon={<Lock size={18} stroke="#fbbf24" />}
              iconBg="rgba(251,191,36,0.12)"
              label={t("header.lockVault")}
              description={t("settings.sessionDuration")}
              action={
              <select
                className="add-input"
                value={sessionTtl}
                onChange={(e) => handleSessionTtl(e.target.value)}
                style={{ padding: "6px 10px", width: "auto", background: "var(--vk-input-bg)", fontSize: 12, borderRadius: 8 }}>
                
                {SESSION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{t(o.labelKey)}</option>)}
              </select>
              } />
            

          {}
          <SettingsRow
              icon={<Timer size={18} stroke={unlockDelegationUi?.status === "active" ? "#34d399" : "#fbbf24"} />}
              iconBg={unlockDelegationUi?.status === "active" ? "rgba(52,211,153,0.12)" : "rgba(251,191,36,0.12)"}
              label={t("settings.unlockDelegationDuration")}
              description={
              unlockDelegationUi?.status === "active" ?
              `${t("settings.unlockDelegationStatusUntil")} ${new Date(unlockDelegationUi.expiresAtMs).toLocaleString(locale === "fr" ? "fr-FR" : "en-US", { dateStyle: "medium", timeStyle: "short" })}` :
              t("settings.unlockDelegationDescription")
              }
              action={
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {unlockDelegationUi?.status === "active" && <Badge variant="green">{t("locked.active")}</Badge>}
                <select
                  className="add-input"
                  value={unlockDelegationHours}
                  onChange={(e) => handleUnlockDelegationHours(parseInt(e.target.value, 10))}
                  style={{ padding: "6px 10px", width: "auto", background: "var(--vk-input-bg)", fontSize: 12, borderRadius: 8 }}>
                  
                  {DELEGATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{t(o.labelKey)}</option>)}
                </select>
              </div>
              }
              last />
            
        </SettingsCard>

        {}
        {isPasskeyPrfAvailable() &&
          <>
        <SectionTitle>{t("passkey.providerActive")}</SectionTitle>
        <SettingsCard>
          <SettingsRow
                icon={<Fingerprint size={18} stroke="#60a5fa" />}
                iconBg="rgba(96,165,250,0.12)"
                label={t("passkey.providerActive")}
                description={t("passkey.providerDescription")}
                action={<Badge variant="green">{t("locked.on")}</Badge>} />
              
          <PasskeyEnrollmentRow />
        </SettingsCard>

        {}
        <SettingsCard>
          <SettingsRow
                icon={<KeyRound size={18} stroke="#fbbf24" />}
                iconBg="rgba(251,191,36,0.12)"
                label={t("backupPassword.title") || "Mot de passe de secours"}
                description={t("backupPassword.description") || "Récupérez votre coffre si Touch ID / Face ID est perdu"}
                action={
                hasBackupPassword ?
                <Badge variant="green">{t("locked.on") || "Actif"}</Badge> :
                <Badge variant="yellow">{t("backupPassword.recommended") || "Recommandé"}</Badge>
                } />
              
          {hasPasskeyPrf && !hasBackupPassword &&
              <div style={{ padding: "0 16px 8px", fontSize: 12, color: "var(--vk-text-muted)", display: "flex", gap: 6, alignItems: "flex-start" }}>
              <AlertTriangle size={14} stroke="#fbbf24" style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{t("backupPassword.warning") || "Sans mot de passe de secours, la perte de votre authentificateur (Touch ID / Face ID) rendra votre coffre irrécupérable."}</span>
            </div>
              }
          {!backupPwdOpen ?
              <button
                type="button"
                onClick={() => setBackupPwdOpen(true)}
                style={{ width: "100%", padding: "10px 16px", background: "none", border: "none", borderTop: "1px solid var(--vk-border)", color: "var(--vk-accent)", fontSize: 13, fontWeight: 600, cursor: "pointer", textAlign: "left" }}>
                
              {hasBackupPassword ? t("backupPassword.change") || "Changer le mot de passe de secours" : t("backupPassword.set") || "Définir un mot de passe de secours"}
            </button> :

              <div style={{ padding: "12px 16px", borderTop: "1px solid var(--vk-border)", display: "flex", flexDirection: "column", gap: 8 }}>
              <input
                  type="password"
                  placeholder={t("locked.enterPassword") || "Mot de passe"}
                  value={backupPwd}
                  onChange={(e) => setBackupPwd(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--vk-border)", background: "var(--vk-surface)", color: "var(--vk-text)", fontSize: 13 }} />
                
              <input
                  type="password"
                  placeholder={t("locked.confirmPassword") || "Confirmer"}
                  value={backupPwdConfirm}
                  onChange={(e) => setBackupPwdConfirm(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--vk-border)", background: "var(--vk-surface)", color: "var(--vk-text)", fontSize: 13 }} />
                
              <div style={{ display: "flex", gap: 8 }}>
                <button
                    type="button"
                    disabled={backupBusy || backupPwd.length < MIN_BACKUP_PASSWORD_LENGTH || backupPwd !== backupPwdConfirm}
                    onClick={async () => {
                      setBackupBusy(true);
                      try {
                        const res = await sendMessage<{ok?: boolean;error?: string;}>({ type: "SET_BACKUP_PASSWORD", password: backupPwd });
                        if (res?.ok) {
                          setHasBackupPassword(true);
                          setBackupPwdOpen(false);
                          setBackupPwd("");
                          setBackupPwdConfirm("");
                          toast.success(t("backupPassword.setSuccess") || "Mot de passe de secours configuré");
                        } else {
                          toast.error(res?.error || "Erreur");
                        }
                      } catch (e) {
                        toast.error((e as Error)?.message || "Erreur");
                      } finally {
                        setBackupBusy(false);
                      }
                    }}
                    style={{ flex: 1, padding: "8px", borderRadius: 8, border: "none", background: "var(--vk-accent)", color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", opacity: backupBusy || backupPwd.length < MIN_BACKUP_PASSWORD_LENGTH || backupPwd !== backupPwdConfirm ? 0.5 : 1 }}>
                    
                  {backupBusy ? "…" : t("common.save") || "Enregistrer"}
                </button>
                <button
                    type="button"
                    onClick={() => {setBackupPwdOpen(false);setBackupPwd("");setBackupPwdConfirm("");}}
                    style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--vk-border)", background: "none", color: "var(--vk-text-muted)", fontSize: 13, cursor: "pointer" }}>
                    
                  {t("common.cancel") || "Annuler"}
                </button>
              </div>
              {hasBackupPassword &&
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await sendMessage<{ok?: boolean;}>({ type: "REMOVE_BACKUP_PASSWORD" });
                      if (res?.ok) {
                        setHasBackupPassword(false);
                        toast.success(t("backupPassword.removed") || "Mot de passe de secours supprimé");
                      }
                    } catch (e) {
                      toast.error((e as Error)?.message || "Erreur");
                    }
                  }}
                  style={{ padding: "4px", border: "none", background: "none", color: "var(--vk-text-muted)", fontSize: 12, cursor: "pointer", textAlign: "left", textDecoration: "underline" }}>
                  
                  {t("backupPassword.remove") || "Supprimer le mot de passe de secours"}
                </button>
                }
            </div>
              }
        </SettingsCard>
        </>
          }

          </>
        }
        {currentView === "premium" &&
        <>
            {}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "32px 0 20px", gap: 6 }}>
              <Crown size={48} stroke="var(--vk-accent)" strokeWidth={1.5} />
              <h3 style={{ fontSize: 22, fontWeight: 800, color: "var(--vk-text)", margin: "8px 0 0" }}>VaultKeepR Premium</h3>
              <p style={{ fontSize: 14, color: "var(--vk-text-muted)", margin: 0 }}>2FA included</p>
            </div>

            {isPremium && premiumUntil ?
          <>
                {}
                <div style={{ background: "var(--vk-surface)", borderRadius: 14, border: "1px solid var(--vk-border)", padding: "16px 20px", marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--vk-text-muted)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 12 }}>
                    {t("premium.status") || "Subscription"}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 14, color: "var(--vk-text)" }}>{t("header.activeUntil") || "Premium active until"}</span>
                    <span style={{ fontSize: 15, fontWeight: 700, color: "var(--vk-accent)" }}>
                      {new Date(premiumUntil).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US", { day: "numeric", month: "long", year: "numeric" })}
                    </span>
                  </div>
                </div>

                {}
                <div style={{ background: "var(--vk-surface)", borderRadius: 14, border: "1px solid var(--vk-border)", padding: "16px 20px", marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                    <Globe size={14} stroke="var(--vk-text-muted)" />
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--vk-text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                      {t("settings.connectedDevices").replace("{count}", String(devices.length)).replace("{max}", String(getDeviceLimitForTier(licenseTier ?? undefined)))}
                    </span>
                  </div>
                  {devices.length > 0 ? devices.map((dev: any, idx: number) =>
              <div key={dev.deviceId} style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                paddingTop: idx > 0 ? 12 : 0, marginTop: idx > 0 ? 12 : 0,
                borderTop: idx > 0 ? "1px solid var(--vk-border)" : "none"
              }}>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--vk-text)" }}>
                          {dev.label || (dev.platform === "extension" ? "Browser Extension" : dev.platform === "ios" ? "iPhone/iPad" : "Android Device")}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--vk-text-muted)", marginTop: 3 }}>
                          {t("settings.deviceLastSeen")} {new Date(dev.lastSeenAt).toLocaleDateString()}
                        </div>
                      </div>
                      {dev.deviceId !== currentDeviceId &&
                <button type="button" className="btn-icon" style={{ padding: 6 }}
                onClick={() => {
                  if (!licenseKey) return;
                  toast(t("locked.revokeConfirm"), {
                    action: { label: t("locked.revoke"), onClick: async () => {try {await removeDevice(PREMIUM_API_URL, licenseKey, dev.deviceId);refresh();} catch (e) {console.error(e);}} }
                  });
                }}>
                          <Trash2 size={16} stroke="var(--vk-accent)" />
                        </button>
                }
                    </div>
              ) : !licenseKey ?
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <p style={{ fontSize: 12, color: "var(--vk-text-muted)", margin: 0, lineHeight: 1.5 }}>
                        {t("settingsPage.activateKeyHint")}
                      </p>
                      <div style={{ display: "flex", gap: 8 }}>
                        <input type="text" className="add-input" placeholder="VK-XXXX-XXXX-XXXX-HHHH"
                  value={premiumKeyInput}
                  onChange={(e) => {setPremiumKeyInput(e.target.value.toUpperCase());setPremiumKeyError("");}}
                  style={{ flex: 1, fontFamily: "monospace", textTransform: "uppercase", fontSize: 12 }} />
                        <button type="button" className="settings-btn settings-btn-primary" style={{ width: "auto", padding: "6px 12px", fontSize: 11 }}
                  onClick={handleActivatePremium} disabled={!premiumKeyInput.trim()}>
                          {t("header.activateKey")}
                        </button>
                      </div>
                      {premiumKeyError && <span style={{ fontSize: 11, color: "var(--vk-destructive)" }}>{premiumKeyError}</span>}
                    </div> :

              <div style={{ fontSize: 13, color: "var(--vk-text-muted)" }}>—</div>
              }
                </div>

                {}
                {licenseKey &&
            <div style={{
              background: "var(--vk-surface)", borderRadius: 14,
              border: "1px solid var(--vk-accent)", padding: "16px 20px", marginBottom: 16
            }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                      <Shield size={16} stroke="var(--vk-accent)" />
                      <span style={{ fontSize: 11, fontWeight: 700, color: "var(--vk-text)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                        {t("premium.yourLicenseKey") || "Your License Key"}
                      </span>
                    </div>
                    <p style={{ fontSize: 12, color: "var(--vk-text-muted)", margin: "0 0 14px", lineHeight: 1.5 }}>
                      {t("settingsPage.activateKeyHint")}
                    </p>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <code style={{
                  flex: 1, fontSize: 13, fontFamily: "monospace", fontWeight: 700,
                  color: "var(--vk-accent)", letterSpacing: "0.5px",
                  background: "var(--vk-input-bg)", padding: "10px 14px", borderRadius: 10,
                  border: "1px solid var(--vk-border)", wordBreak: "break-all"
                }}>
                        {licenseKey}
                      </code>
                      <button type="button" style={{
                  background: "var(--vk-accent)", color: "#fff", border: "none", borderRadius: 10,
                  padding: "10px 18px", fontSize: 13, fontWeight: 700, cursor: "pointer", flexShrink: 0
                }} onClick={() => {navigator.clipboard.writeText(licenseKey);toast.success(t("common.copied"));}}>
                        {t("common.copy")}
                      </button>
                    </div>
                  </div>
            }

                {}
                {!licenseKey && premiumUserId &&
            <div style={{ background: "var(--vk-surface)", borderRadius: 14, border: "1px dashed rgba(52,211,153,0.3)", padding: "16px 20px", marginBottom: 16 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Shield size={16} stroke="#34d399" />
                      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--vk-text)" }}>Web3 Premium</span>
                    </div>
                    <div style={{ fontSize: 11, color: "var(--vk-text-muted)", fontFamily: "monospace", marginTop: 6 }}>
                      {premiumUserId.slice(0, 6)}...{premiumUserId.slice(-4)}
                    </div>
                  </div>
            }

                {}
                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  <a href={getUpgradeUrl()} target="_blank" rel="noopener noreferrer" className="settings-btn settings-btn-ghost" style={{ flex: 1, fontSize: 11, textAlign: "center" }}>
                    {t("locked.manageSubscription")}
                  </a>
                  <button type="button" className="settings-btn settings-btn-ghost text-destructive" style={{ flex: 1, fontSize: 11 }}
              onClick={() => toast(t("locked.unlinkConfirm"), { action: { label: t("locked.revoke"), onClick: () => clearPremium().then(() => window.location.reload()) } })}>
                    {t("locked.unlinkDevice")}
                  </button>
                </div>
              </> :

          <>
                {}
                <SectionTitle>{t("header.activateKey")}</SectionTitle>
                <SettingsCard>
                  <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input type="text" className="add-input" placeholder="VK-XXXX-XXXX-XXXX-HHHH"
                  value={premiumKeyInput}
                  onChange={(e) => {setPremiumKeyInput(e.target.value.toUpperCase());setPremiumKeyError("");}}
                  style={{ flex: 1, fontFamily: "monospace", textTransform: "uppercase", fontSize: 13 }} />
                      <button type="button" className="settings-btn settings-btn-primary" style={{ width: "auto", fontWeight: 700 }}
                  onClick={handleActivatePremium} disabled={!premiumKeyInput.trim()}>
                        {t("header.activateKey")}
                      </button>
                    </div>
                    {premiumKeyError && <span style={{ fontSize: 11, color: "var(--vk-destructive)" }}>{premiumKeyError}</span>}
                  </div>
                </SettingsCard>

                {}
                <div style={{ padding: "12px 0" }}>
                  <a href={getUpgradeUrl()} target="_blank" rel="noopener noreferrer"
              style={{
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                padding: "14px 24px", borderRadius: 12, fontWeight: 700, fontSize: 15,
                color: "#fff", textDecoration: "none",
                background: "var(--vk-accent)"
              }}>
                    <Crown size={18} /> {t("settingsPage.buyLicense")}
                  </a>
                </div>
                <div style={{ textAlign: "center" }}>
                  <a href="https://app.vaultkeepr.xyz/settings" target="_blank" rel="noopener noreferrer"
              style={{ fontSize: 11, color: "var(--vk-text-muted)", display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none" }}>
                    <ExternalLink size={10} /> {t("settingsPage.migrateButton")}
                  </a>
                </div>
              </>
          }
          </>
        }

        {currentView === "privacy" &&
        <>
            <SectionTitle>{t("settings.privacy")}</SectionTitle>
            <SettingsCard>
              {}
              <SettingsRow
              icon={<Shield size={18} stroke="var(--vk-text-muted)" />}
              iconBg="rgba(168,85,247,0.12)"
              label={t("settings.tosAnalysis")}
              description={t("settings.tosAnalysisDesc")}
              action={<Toggle on={tosAnalysisOn} onChange={handleTosAnalysisToggle} />} />

              {tosAnalysisOn && tosModelProgress?.stage === "done" &&
              <div style={{ margin: "0 16px 10px 52px", fontSize: 12, color: "#22c55e" }}>
                {t("settings.tosModelReady")}
              </div>}

              {tosAnalysisOn && tosModelProgress && tosModelProgress.stage && tosModelProgress.stage.startsWith("downloading") &&
              (() => {
                const received = tosModelProgress.received || 0;
                const total = tosModelProgress.total || 0;
                const pct = total > 0 ? Math.min(100, Math.round((100 * received) / total)) : 0;
                return (
                  <div style={{ margin: "0 16px 10px 52px" }}>
                    <div style={{ fontSize: 12, color: "#a1a1aa", marginBottom: 6 }}>
                      {t("settings.tosModelDownloading")} {pct}% ({Math.round(received / 1048576)} / {Math.round(total / 1048576)} MB)
                    </div>
                    <div style={{ height: 6, borderRadius: 3, background: "var(--vk-accent-soft)", overflow: "hidden" }}>
                      <div style={{ height: 6, width: `${pct}%`, background: "var(--vk-accent)", borderRadius: 3, transition: "width 0.3s ease" }} />
                    </div>
                  </div>
                );
              })()}

              {tosAnalysisOn && tosModelProgress?.error &&
              <div style={{ margin: "0 16px 10px 52px", fontSize: 12, color: "#f87171" }}>
                {t("settings.tosModelError")}
              </div>}

              {}
              <SettingsRow
              icon={<RefreshCw size={18} stroke="#f59e0b" />}
              iconBg="rgba(245,158,11,0.12)"
              label={t("settings.syncFrequency")}
              description={t("settings.syncFrequencyDesc")}
              action={
              <select
                className="add-input"
                value={syncFrequency}
                onChange={(e) => handleSyncFrequency(e.target.value)}
                style={{ padding: "6px 10px", width: "auto", background: "var(--vk-input-bg)", fontSize: 12, borderRadius: 8 }}>
                
                    <option value="off">{t("settings.syncFrequencyOff")}</option>
                    <option value="1">{t("settings.syncFrequency1m")}</option>
                    <option value="5">{t("settings.syncFrequency5m")}</option>
                    <option value="15">{t("settings.syncFrequency15m")}</option>
                    <option value="manual">{t("settings.syncFrequencyManual")}</option>
                  </select>
              } />
            

              {}
              <SettingsRow
              icon={<ClipboardCopy size={18} stroke="var(--vk-text-muted)" />}
              iconBg="rgba(255,255,255,0.05)"
              label={t("locked.clipboardTimeout")}
              description={t("locked.clipboardTimeoutDesc")}
              action={<Toggle on={clipboardClearOn} onChange={handleClipboardToggle} />} />
            

              {}
              <SettingsRow
              icon={<Shield size={18} stroke="#f87171" />}
              iconBg="rgba(248,113,113,0.12)"
              label={t("settings.panicMode")}
              description={t("settings.panicModeDesc")}
              action={<Toggle on={panicMode} onChange={(v) => { void handlePanicToggle(v); }} />} />
            

              {}
              <SettingsRow
              icon={<RefreshCw size={18} stroke="#34d399" />}
              iconBg="rgba(52,211,153,0.12)"
              label={t("settings.persistSession")}
              description={t("settings.persistSessionDesc")}
              action={<Toggle on={persistSession} onChange={handlePersistSessionToggle} />}
              last />
            
            </SettingsCard>
          </>
        }

        {currentView === "general" &&
        <>
        {}
        <SectionTitle>{t("locked.tabGeneral")}</SectionTitle>
        <SettingsCard>
          {}
          <SettingsRow
              icon={<Languages size={18} stroke="#818cf8" />}
              iconBg="rgba(255,255,255,0.05)"
              label={t("settings.language")}
              action={
              <select
                className="add-input"
                value={locale}
                onChange={(e) => setLocale(e.target.value as "en" | "fr")}
                style={{ padding: "6px 10px", width: "auto", background: "var(--vk-input-bg)", fontSize: 12, borderRadius: 8 }}>
                
                <option value="en">English</option>
                <option value="fr">Français</option>
              </select>
              } />
            
          {}
          <SettingsRow
              icon={<Shield size={18} stroke="#818cf8" />}
              iconBg="rgba(255,255,255,0.05)"
              label={t("settings.theme")}
              action={
              <select
                className="add-input"
                value={theme}
                onChange={(e) => setTheme(e.target.value as "dark" | "light" | "system")}
                style={{ padding: "6px 10px", width: "auto", background: "var(--vk-input-bg)", fontSize: 12, borderRadius: 8 }}>
                
                <option value="dark">{t("settings.themeDark")}</option>
                <option value="light">{t("settings.themeLight")}</option>
                <option value="system">{t("settings.themeSystem")}</option>
              </select>
              } />
            
          {isDeveloper &&
            <SettingsRow
              icon={<Shield size={18} stroke="var(--vk-accent)" />}
              iconBg="var(--vk-accent-soft)"
              label="Screenshot Mode"
              description="Mask sensitive data for screenshots"
              action={<Toggle on={isDemoMode} onChange={setIsDemoMode} />}
              last />

            }
        </SettingsCard>

          {}
          <SectionTitle>
            <span style={{ color: "#ef4444" }}>{t("settings.dangerZone")}</span>
          </SectionTitle>
          <SettingsCard className="danger-zone-card">
            <SettingsRow
              icon={<Copy size={18} stroke="#fbbf24" />}
              iconBg="rgba(251,191,36,0.12)"
              label={t("settings.deduplicateVault")}
              description={t("settings.deduplicateDescription")}
              action={
              <button
                type="button"
                className="settings-btn settings-btn-secondary"
                style={{ padding: "6px 14px", fontSize: 12 }}
                onClick={() => {
                  toast(t("settings.deduplicateConfirm"), {
                    action: {
                      label: "OK",
                      onClick: () => deduplicateVault()
                    }
                  });
                }}>
                
                  {t("settings.deduplicateVault")}
                </button>
              } />
            
            <SettingsRow
              icon={<Copy size={18} stroke="var(--vk-text-muted)" />}
              iconBg="rgba(255,255,255,0.05)"
              label={t("header.backupStatusLabel")}
              description={
                lastUploadStatus ?
                (lastUploadStatus.state || (lastUploadStatus.ok ? "saved" : "failed")) === "saved" ?
                t("header.backupSaved") :
                (lastUploadStatus.state || (lastUploadStatus.ok ? "saved" : "failed")) === "pending" ?
                t("header.backupPending") :
                `${t("header.backupFailed")}${lastUploadStatus.error ? " : " + lastUploadStatus.error : ""}` :
                t("header.backupPending")
              } />

            <SettingsRow
              icon={<ExternalLink size={18} stroke="var(--vk-text-muted)" />}
              iconBg="rgba(255,255,255,0.05)"
              label={t("walletConnect.lastVaultCid")}
              description={lastUploadCid ?? t("walletConnect.noVaultCid")}
              action={lastUploadCid ? (
                <button
                  type="button"
                  className="settings-btn settings-btn-secondary"
                  style={{ padding: "6px 14px", fontSize: 12 }}
                  onClick={() => {
                    void navigator.clipboard.writeText(lastUploadCid);
                    toast.success(t("settings.licenseKeyCopied"));
                  }}>
                  
                  <ClipboardCopy size={14} />
                </button>
              ) : undefined} />
            
            <SettingsRow
              icon={<Globe size={18} stroke="var(--vk-text-muted)" />}
              iconBg="rgba(255,255,255,0.05)"
              label={t("settings.unpinIpfs")}
              description={t("settings.unpinIpfsDescription")}
              action={
              <button
                type="button"
                className="settings-btn settings-btn-secondary"
                style={{ padding: "6px 14px", fontSize: 12, color: "#f97316" }}
                onClick={() => {
                  toast(t("settings.unpinIpfsConfirm"), {
                    action: {
                      label: "OK",
                      onClick: async () => {
                        if (typeof chrome !== "undefined" && chrome.storage?.local) {
                          await chrome.storage.local.remove("vaultKeeperStorachaSync");
                          toast.success("IPFS CID unpinned");
                        }
                      }
                    }
                  });
                }}>
                
                  {t("settings.unpinIpfs")}
                </button>
              } />
            
            <SettingsRow
              icon={<AlertTriangle size={18} stroke="#ef4444" />}
              iconBg="rgba(239,68,68,0.12)"
              label={t("settings.resetVault")}
              description={t("settings.resetVaultDescription")}
              action={
              <button
                type="button"
                className="settings-btn"
                style={{
                  padding: "6px 14px",
                  fontSize: 12,
                  background: "rgba(239,68,68,0.15)",
                  color: "#ef4444",
                  border: "1px solid rgba(239,68,68,0.3)"
                }}
                onClick={() => {
                  toast(t("settings.resetVaultConfirm"), {
                    action: {
                      label: t("locked.revoke"),
                      onClick: async () => {
                        if (typeof chrome !== "undefined" && chrome.storage) {
                          await chrome.storage.session.clear();
                          await chrome.storage.local.remove([
                          "vaultKeeperExtensionBackup",
                          "vaultKeeperStorachaSync",
                          "vaultKeeperUnlockDelegation",
                          "vaultKeeperAutosaveDelegation",
                          "vaultKeeperCustomFolders"]
                          );
                          window.location.reload();
                        }
                      }
                    }
                  });
                }}>
                
                  {t("settings.resetVault")}
                </button>
              } />
            
            <SettingsRow
              icon={<Trash2 size={18} stroke="#dc2626" />}
              iconBg="rgba(220,38,38,0.12)"
              label={t("settings.deleteAllData")}
              description={t("settings.deleteAllDataDescription")}
              action={
              <button
                type="button"
                className="settings-btn"
                style={{
                  padding: "6px 14px",
                  fontSize: 12,
                  background: "rgba(220,38,38,0.2)",
                  color: "#dc2626",
                  border: "1px solid rgba(220,38,38,0.4)",
                  fontWeight: 600
                }}
                onClick={() => setDeleteAllOpen(true)}>
                
                  {t("settings.deleteAllData")}
                </button>
              }
              last />
            
          </SettingsCard>
          <DeleteAllDataModal open={deleteAllOpen} onClose={() => setDeleteAllOpen(false)} />

          </>
        }

        {currentView === "account" &&
        <>
            {isPasskeyPrfAvailable() && !hasPasskeyPrf && <button
            onClick={async () => {
              try {
                if (!window.PublicKeyCredential) {
                  toast.error("Passkeys non supportés par ce navigateur.");
                  return;
                }

                const challenge = new Uint8Array(32);
                crypto.getRandomValues(challenge);
                const userId = new Uint8Array(16);
                crypto.getRandomValues(userId);

                toast.loading("Vérification biométrique...", { id: "passkey-create" });

                const credential = await navigator.credentials.create({
                  publicKey: {
                    challenge,
                    rp: { name: "VaultKeepR" },
                    user: {
                      id: userId,
                      name: "poc-user@vaultkeepr.xyz",
                      displayName: "Utilisateur Web3"
                    },
                    pubKeyCredParams: [
                    { type: "public-key", alg: -7 },
                    { type: "public-key", alg: -257 }],

                    authenticatorSelection: {
                      residentKey: "preferred",
                      userVerification: "preferred"
                    }
                  }
                });

                if (credential) {


                  toast.success("Passkey créé avec succès", { id: "passkey-create" });
                }
              } catch (err: any) {
                console.error("[Passkey Error]", err);
                toast.error(err.message || "Erreur lors de la création du Passkey", { id: "passkey-create" });
              }
            }}
            style={{
              width: '100%', marginBottom: 24, padding: 16, borderRadius: 12, border: '1px solid rgba(16,185,129,0.3)',
              background: 'rgba(16,185,129,0.05)', display: 'flex', alignItems: 'flex-start', gap: 16,
              textAlign: 'left', cursor: 'pointer', transition: 'all 0.2s'
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(16,185,129,0.1)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(16,185,129,0.05)'}>
            
              <div style={{ padding: 12, borderRadius: 12, background: 'rgba(16,185,129,0.2)', flexShrink: 0 }}>
                <Shield size={24} color="#34d399" />
              </div>
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: '#34d399', margin: '0 0 6px 0' }}>{t("settings.goPasswordlessTitle")}</h3>
                <p style={{ fontSize: 13, color: '#9ca3af', margin: 0, lineHeight: 1.4 }}>
                  {t("settings.goPasswordlessDesc")}
                </p>
              </div>
            </button>}

        <SectionTitle>{t("header.premium")}</SectionTitle>
        <SettingsCard>
          <SettingsRow
              icon={<Crown size={18} stroke="var(--vk-accent)" />}
              iconBg="rgba(239,68,68,0.12)"
              label="Premium"
              description={
              isPremium ?
              <span style={{ color: "var(--vk-success)" }}>{t("header.activeUntil")} {premiumUntil ? new Date(premiumUntil).toLocaleDateString() : ""}</span> :
              t("sync.subscribe")
              }
              action={
              <button
                type="button"
                className="settings-btn settings-btn-ghost"
                style={{ padding: "6px 12px", fontSize: 12, color: "var(--vk-accent)" }}
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.open("https://vaultkeepr.xyz/premium", "_blank");
                  }
                }}>
                
                {t("common.view")}
              </button>
              }
              last={!isPremium} />
            

          {isPremium ?
            <div style={{ padding: "14px 18px", borderTop: "1px solid var(--vk-border)" }}>
              {}
              <div style={{ background: "var(--vk-input-bg)", borderRadius: 12, padding: 12, border: "1px solid var(--vk-border)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--vk-text-muted)" }}>Current License</span>
                  <Badge variant="green">{formatPremiumUntil(premiumUntil)}</Badge>
                </div>
                
                {licenseKey ?
                <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--vk-input-bg)", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--vk-border)" }}>
                    <KeyRound size={14} className="text-accent" />
                    <code style={{ fontSize: 12, flex: 1, fontFamily: "monospace", letterSpacing: "0.5px" }}>
                      {licenseKey.slice(0, 7)}••••••••{licenseKey.slice(-4)}
                    </code>
                    <button
                    type="button"
                    className="btn-icon"
                    style={{ padding: 4 }}
                    onClick={() => {
                      navigator.clipboard.writeText(licenseKey);
                      toast.success(t("locked.revokeSuccess"));
                    }}>
                    
                      <Copy size={14} />
                    </button>
                  </div> :
                premiumUserId ?
                <div style={{ padding: "8px 4px" }}>
                    <div style={{ fontSize: 13, color: "var(--vk-text-muted)", marginBottom: 10 }}>
                      {t("locked.loggedWith")} <span style={{ color: "var(--vk-text)", fontWeight: 600 }}>{premiumUserId.slice(0, 6)}...{premiumUserId.slice(-4)}</span>
                    </div>
                    <div style={{ background: "rgba(52,211,153,0.05)", padding: 10, borderRadius: 10, border: "1px dashed rgba(52,211,153,0.2)" }}>
                      <p style={{ fontSize: 11, color: "var(--vk-text-muted)", margin: 0, lineHeight: 1.4 }}>
                        {t("settingsPage.premiumLegacyHint")}
                      </p>
                      <a
                      href="https://app.vaultkeepr.xyz/settings"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="settings-btn settings-btn-primary"
                      style={{ marginTop: 10, fontSize: 11, padding: "6px 12px" }}>
                      
                        <ExternalLink size={12} /> {t("settingsPage.manageOnWeb")}
                      </a>
                    </div>
                  </div> :
                null}
              </div>

              {}
              {devices.length > 0 &&
              <div style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--vk-text-muted)", marginBottom: 8, paddingLeft: 4 }}>
                    {t("locked.connectedDevices").replace("{count}", String(devices.length))}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {devices.map((dev: any) =>
                  <div key={dev.deviceId} style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--vk-input-bg)", padding: "8px 12px", borderRadius: 10, border: "1px solid var(--vk-border)" }}>
                        {dev.platform === "ios" ? <Shield size={16} /> : dev.platform === "extension" ? <Globe size={16} /> : <ExternalLink size={16} />}
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 12, fontWeight: 600 }}>{dev.label || (dev.platform === "extension" ? "Browser Extension" : dev.platform)}</div>
                          <div style={{ fontSize: 10, color: "var(--vk-text-muted)" }}>{t("settings.deviceLastSeen")} {new Date(dev.lastSeenAt).toLocaleDateString()}</div>
                        </div>
                        {dev.deviceId === currentDeviceId ?
                    <Badge variant="accent" style={{ fontSize: 9 }}>{t("locked.thisDevice")}</Badge> :

                    <button
                      type="button"
                      className="btn-icon text-destructive"
                      onClick={() => {
                        if (!licenseKey) return;
                        toast(t("locked.revokeConfirm"), {
                          description: dev.label || dev.platform,
                          action: {
                            label: t("locked.revoke"),
                            onClick: async () => {
                              try {
                                await removeDevice(PREMIUM_API_URL, licenseKey, dev.deviceId);
                                refresh();
                              } catch (e) {
                                console.error(e);
                              }
                            }
                          }
                        });
                      }}>
                      
                            <Trash2 size={14} />
                          </button>
                    }
                      </div>
                  )}
                  </div>
                </div>
              }
              
              <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
                <a href={getUpgradeUrl()} target="_blank" rel="noopener noreferrer" className="settings-btn settings-btn-ghost" style={{ flex: 1, fontSize: 12 }}>
                  {t("locked.manageSubscription")}
                </a>
                <button type="button" className="settings-btn settings-btn-ghost text-destructive" style={{ flex: 1, fontSize: 12 }} onClick={() => {
                  toast(t("locked.unlinkConfirm"), {
                    action: {
                      label: t("locked.revoke"),
                      onClick: () => {
                        clearPremium().then(() => window.location.reload());
                      }
                    }
                  });
                }}>
                  {t("locked.unlinkDevice")}
                </button>
              </div>
            </div> :

            <div style={{ padding: "0 18px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 12, color: "var(--vk-text-muted)", lineHeight: 1.5 }}>
                {t("settingsPage.activateKeyHint")}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="text"
                  className="add-input"
                  placeholder="VK-XXXX-XXXX-XXXX-HHHH"
                  value={premiumKeyInput}
                  onChange={(e) => {setPremiumKeyInput(e.target.value.toUpperCase());setPremiumKeyError("");}}
                  style={{ flex: 1, fontFamily: "monospace", textTransform: "uppercase" }} />
                
                <button type="button" className="settings-btn settings-btn-primary" style={{ width: "auto" }} onClick={handleActivatePremium} disabled={!premiumKeyInput.trim()}>
                  {t("header.activateKey")}
                </button>
              </div>
              {premiumKeyError && <span style={{ fontSize: 11, color: "var(--vk-destructive)" }}>{premiumKeyError}</span>}
              
              <div style={{ background: "rgba(52,211,153,0.05)", padding: 12, borderRadius: 10, border: "1px dashed rgba(52,211,153,0.2)" }}>
                <p style={{ fontSize: 11, color: "var(--vk-text-muted)", margin: 0, lineHeight: 1.5 }}>
                  {t("settingsPage.migrateHint")}
                </p>
                <a
                  href="https://app.vaultkeepr.xyz/settings"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="settings-btn settings-btn-primary"
                  style={{ marginTop: 10, fontSize: 11, padding: "8px 14px", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  
                  <ExternalLink size={12} /> {t("settingsPage.migrateButton")}
                </a>
              </div>

              <a href={getUpgradeUrl()} target="_blank" rel="noopener noreferrer" className="settings-btn settings-btn-secondary" style={{ textAlign: "center" }}>
                <ExternalLink size={14} />
                {t("settingsPage.buyLicense")}
              </a>
            </div>
            }
        </SettingsCard>

            {}
        <SectionTitle>{t("alias.title")}</SectionTitle>
        <SettingsCard>
          <AliasPanel />
        </SettingsCard>

          </>
        }

        {currentView === "device-sync" &&
        <>
            <SectionTitle>{t("pair.title") || "Device Sync"}</SectionTitle>
            <SettingsCard>
              <SettingsRow
              icon={<QrCode size={18} stroke="#10b981" />}
              iconBg="rgba(16,185,129,0.12)"
              label={t("pair.receive") || "Recevoir"}
              description={t("pair.scanInstructions") || "Scannez le QR depuis VaultKeepR sur votre téléphone (Settings > Device Sync)"}
              action={
              <button type="button" className="settings-btn settings-btn-primary" style={{ padding: "6px 14px", fontSize: 12 }} onClick={() => setShowPairQr(true)}>
                    <QrCode size={14} /> {t("pair.receive") || "Recevoir"}
                  </button>
              } />
            
              <SettingsRow
              icon={<QrCode size={18} stroke="#34d399" />}
              iconBg="rgba(52,211,153,0.12)"
              label={t("pair.send") || "Envoyer vers mobile"}
              description={t("pair.sendScanInstructions") || "Scannez ce QR depuis VaultKeepR sur votre téléphone pour recevoir le vault"}
              action={
              <button type="button" className="settings-btn" style={{ padding: "6px 14px", fontSize: 12, background: "rgba(52,211,153,0.12)", border: "1px solid rgba(52,211,153,0.25)", color: "#34d399" }} onClick={() => setShowPairSendQr(true)}>
                    {t("pair.send") || "Envoyer"}
                  </button>
              }
              last />
            
            </SettingsCard>
          </>
        }


      </div>

      {}
      <AnimatePresence>
        {fragmentedSetupOpen &&
        <motion.div
          className="generator-panel-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => e.target === e.currentTarget && setFragmentedSetupOpen(false)}>
          
            <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}>
            
              <FragmentedSetupPanel entries={entries} onClose={() => setFragmentedSetupOpen(false)} onDone={() => setFragmentedSetupOpen(false)} />
            </motion.div>
          </motion.div>
        }
      </AnimatePresence>

      {}
      <AnimatePresence>
        {legacyPanelOpen &&
        <motion.div
          className="generator-panel-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => e.target === e.currentTarget && setLegacyPanelOpen(false)}>
          
            <motion.div
            className="generator-panel"
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}>
            
              <LegacyPanel onClose={() => setLegacyPanelOpen(false)} />
            </motion.div>
          </motion.div>
        }
      </AnimatePresence>

      {}
      {createPortal(
        <WalletSignOverlay signOverlay={signOverlay} onClose={closeSignOverlay} />,
        document.body
      )}

      {}
      {showPairQr && createPortal(
        <PairQrCode
          onClose={() => setShowPairQr(false)}
          onVaultReceived={async (payload) => {
            setShowPairQr(false);
            try {

              const rawEntries = Array.isArray(payload.vault) ?
              payload.vault :
              (payload.vault as any)?.entries ?? [];
              if (rawEntries.length > 0) {
                await setEntries(rawEntries);
              }





              if (payload.secretKey && typeof chrome !== "undefined" && chrome.storage?.local) {
                await sendMessage({ type: "STORE_SECRET_KEY", secretKey: payload.secretKey });
              }


              if (payload.walletAddress && typeof chrome !== "undefined" && chrome.storage?.local) {


              }








              if (payload.masterPassword) {
                try {
                  const sk = payload.secretKey || undefined;
                  const { address: derivedAddr } = await initIdentityFromPassword(payload.masterPassword, sk);
                  void derivedAddr;





                  try {
                    await sendMessage({
                      type: "PAIR_SYNC_CACHED_PASSWORD",
                      password: payload.masterPassword,
                      walletAddress: payload.walletAddress,
                      secretKey: payload.secretKey ?? null
                    } as any);
                  } catch (bgErr) {
                    console.warn("[PairQR] background notify failed:", bgErr);
                  }
                } catch (e) {
                  console.error("[PairQR] Identity re-derivation failed:", e);
                }
              }


              if (payload.licenseKey && activateKey) {
                try {
                  await activateKey(payload.licenseKey);
                } catch (e) {
                  console.error("[PairQR] License activation error:", e);
                }
              }

              toast.success(t("pair.success") || "Vault importe avec succes !");

              if (payload.masterPassword) {
                try {
                  const coverage = await evaluatePairPrfCoverageFromStorage({
                    authType: payload.authType,
                    masterPassword: payload.masterPassword
                  });
                  if (coverage.covered) {
                    toast.info(pairPrfNoticeText("covered", t, locale));
                    setSettingsOpen(false);
                  } else {
                    setPairPrfEnrollError("");
                    setPairPrfNotice({ covered: false });
                  }
                } catch (covErr) {
                  console.warn("[PairQR] PRF coverage check failed:", covErr);
                  setPairPrfEnrollError("");
                  setPairPrfNotice({ covered: false });
                }
              } else {
                setSettingsOpen(false);
              }
            } catch (e: any) {
              console.error("[PairQR] Import error:", e);
              toast.error(e?.message || "Import failed");
            }
          }} />,

        document.body
      )}

      {}
      {showPairSendQr && createPortal(
        <PairSendQrCode
          onClose={() => setShowPairSendQr(false)} />,

        document.body
      )}

    </motion.div>);

}



function PasskeyEnrollmentRow() {
  const { t } = useLocale();
  const confirmDialog = useConfirmDialog();
  const [prfCreds, setPrfCreds] = useState<Array<PrfCredentialLike & {
    credentialId: string;
    deviceName?: string;
    createdAt?: string;
  }>>([]);
  const [enrollBusy, setEnrollBusy] = useState(false);
  const [enrollError, setEnrollError] = useState("");
  const canonicalRpId = getCanonicalExtensionRpId();

  const loadCreds = useCallback(() => {
    chrome.storage.local.get("vaultKeeperPrfCredentials", (data) => {
      const creds = data?.vaultKeeperPrfCredentials;
      setPrfCreds(Array.isArray(creds) ? creds : []);
    });
  }, []);

  useEffect(() => {loadCreds();}, [loadCreds]);

  const doEnroll = async (replaceCredentialIds: string[]) => {
    setEnrollBusy(true);
    setEnrollError("");
    try {
      if (!window.PublicKeyCredential) {
        setEnrollError(t("passkey.notSupported"));
        return;
      }


      const prfSalt = buildPrfSalt();



      const storedDev = await chrome.storage.local.get("vk-device-id");
      let enrollDeviceId: string = storedDev["vk-device-id"] as string || "";
      if (!enrollDeviceId) {
        enrollDeviceId = "vk-" + Array.from(crypto.getRandomValues(new Uint8Array(4))).
        map((b: number) => b.toString(16).padStart(2, '0')).join('');
        await chrome.storage.local.set({ "vk-device-id": enrollDeviceId });
      }
      const enrollUserIdBytes = new TextEncoder().encode(enrollDeviceId.padEnd(16, '0').slice(0, 16));
      const credential = (await navigator.credentials.create(
        buildPrfCreateOptions({
          userId: enrollUserIdBytes,
          userName: enrollDeviceId,
          prfSalt
        })
      )) as PublicKeyCredential | null;

      if (!credential) {
        setEnrollError(t("passkey.enrollmentCancelled"));
        return;
      }



      const enrollPrf = credential.getClientExtensionResults()?.prf;
      if (enrollPrf?.enabled === false) {
        setEnrollError(t("passkey.notSupported"));
        return;
      }

      const rawId = new Uint8Array(credential.rawId);
      let b64 = "";
      for (let i = 0; i < rawId.length; i++) b64 += String.fromCharCode(rawId[i]);
      const credentialId = btoa(b64).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");

      const saltHex = Array.from(prfSalt).map((b) => b.toString(16).padStart(2, "0")).join("");

      // This credential's PRF output is what seals the cached vault password for it.
      // Chrome usually returns it only on get().
      const readEnrollPrfKey = (cred: PublicKeyCredential | null): string | undefined => {
        const first = cred?.getClientExtensionResults()?.prf?.results?.first;
        if (!first) return undefined;
        return Array.from(new Uint8Array(first as ArrayBuffer)).
        map((b) => b.toString(16).padStart(2, "0")).
        join("");
      };
      let prfKey = readEnrollPrfKey(credential);
      if (!prfKey) {
        const assertion = (await navigator.credentials.get(
          buildPrfGetOptions({
            allowCredentials: [toCredentialDescriptor(credential.rawId)],
            prfSalt
          })
        )) as PublicKeyCredential | null;
        prfKey = readEnrollPrfKey(assertion);
      }
      if (!prfKey) {
        setEnrollError(t("passkey.notSupported"));
        return;
      }

      const ua = navigator.userAgent.toLowerCase();
      let deviceName = t("passkey.securityKey");
      if (ua.includes("mac")) deviceName = t("passkey.touchId");else
      if (ua.includes("iphone") || ua.includes("ipad")) deviceName = t("passkey.faceId");else
      if (ua.includes("android")) deviceName = t("passkey.fingerprint");else
      if (ua.includes("win")) deviceName = t("passkey.windowsHello");

      const result = (await sendMessage({
        type: "PASSKEY_PRF_ENROLL",
        credentialId,
        prfKey,
        prfSalt: saltHex,
        authenticatorType: "platform",
        deviceName,
        ...(replaceCredentialIds.length > 0 ? { replaceCredentialIds } : {})
      })) as {ok: boolean;error?: string;};

      if (result?.ok) {
        toast.success(t("passkey.providerActive"));
        loadCreds();
      } else {
        setEnrollError(result?.error || t("passkey.enrollmentFailed"));
      }
    } catch (e: unknown) {
      const err = e as Error;
      if (err?.name === "NotAllowedError") {
        setEnrollError(t("passkey.cancelledByUser"));
      } else {
        setEnrollError(err?.message || t("passkey.enrollmentFailed"));
      }
    } finally {
      setEnrollBusy(false);
    }
  };

  const handleEnroll = () => {
    if (enrollBusy) return;
    if (prfCreds.length > 0) {
      const ids = prfCreds.map((c) => c.credentialId).filter(Boolean);
      confirmDialog.ask({
        title: t("passkey.replaceConfirmTitle"),
        message: t("passkey.replaceConfirmBody"),
        variant: "danger",
        confirmLabel: t("passkey.replaceConfirmAction"),
        onConfirm: () => { void doEnroll(ids); }
      });
      return;
    }
    void doEnroll([]);
  };

  const handleDelete = async (credentialId: string) => {
    const result = (await sendMessage({
      type: "PASSKEY_PRF_DELETE",
      credentialId
    })) as {ok: boolean;};
    if (result?.ok) loadCreds();
  };

  return (
    <>
      {prfCreds.map((cred, i) => {
        const health = classifyPrfCredential(cred, canonicalRpId);
        const statusKey = credentialHealthLabelKey(health);
        const statusColor =
          health === "usable" ? "#34d399" :
          health === "unverified" ? "#fbbf24" : "#ef4444";
        return (
        <SettingsRow
        key={cred.credentialId}
        icon={<KeyRound size={18} stroke="#60a5fa" />}
        iconBg="rgba(96,165,250,0.12)"
        label={cred.deviceName || t("passkey.folder")}
        description={
          <span>
            {new Date(cred.createdAt || Date.now()).toLocaleDateString()}
            {" · "}
            <span style={{ color: statusColor }}>{t(statusKey)}</span>
          </span>
        }
        action={
        <button
          type="button"
          className="btn-icon"
          onClick={() => {
            const credId = cred.credentialId;
            confirmDialog.ask({
              title: t("common.delete"),
              message: t("passkey.deleteConfirm"),
              variant: "danger",
              confirmLabel: t("common.delete"),
              onConfirm: () => {void handleDelete(credId);}
            });
          }}
          title={t("detailPane.delete")}
          style={{ color: "#ef4444" }}>
          
              <Trash2 size={14} />
            </button>
        }
        last={i === prfCreds.length - 1 && !enrollError} />
        );
      })}

      <div style={{ padding: "10px 16px" }}>
        <button
          type="button"
          className="btn-fill"
          onClick={handleEnroll}
          disabled={enrollBusy}
          style={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            background: "var(--vk-surface)",
            border: "1px solid var(--vk-border)"
          }}>
          
          <Fingerprint size={16} />
          {enrollBusy ?
            t("sync.inProgress") :
            prfCreds.length > 0 ? t("passkey.reEnrollPasskey") : t("passkey.addPasskey")}
        </button>
        {enrollError &&
        <p style={{ margin: "6px 0 0", fontSize: 12, color: "#ef4444" }}>{enrollError}</p>
        }
        <div data-testid="prf-diagnostic" style={{ marginTop: 8, fontSize: 10, color: "var(--vk-text-muted)", fontFamily: "monospace", wordBreak: "break-all" }}>
          {t("passkey.diagnosticLabel")}:{" "}
          {buildPrfDiagnosticLine({ credentialId: prfCreds[0]?.credentialId })}
        </div>
      </div>
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.req?.title || ""}
        message={confirmDialog.req?.message || ""}
        variant={confirmDialog.req?.variant || "danger"}
        confirmLabel={confirmDialog.req?.confirmLabel}
        cancelLabel={confirmDialog.req?.cancelLabel}
        onConfirm={() => {
          confirmDialog.req?.onConfirm();
          confirmDialog.close();
        }}
        onCancel={confirmDialog.close} />
      
    </>);

}