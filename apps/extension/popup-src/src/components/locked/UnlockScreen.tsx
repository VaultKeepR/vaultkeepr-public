import { useState, useEffect, useRef, useCallback } from "react";
import { ChevronLeft, Fingerprint, Lock, Smartphone, KeyRound } from "lucide-react";
import QRCode from "qrcode";
import { migrateEntries } from "../../lib/entries";
import type { VaultEntry } from "../../types";
import { copyWithAutoClear } from "../../lib/secureClipboard";
import { toast } from "sonner";

import { FragmentedRecoveryForm } from "../FragmentedRecoveryForm";
import { PassageScreen } from "./PassageScreen";
import { useIdentity, initIdentityFromPassword, PASSAGE_ENABLED } from "@vaultkeepr/smart-account";
import {
  generatePairKeypair,
  derivePairSecret,
  decryptFromPair,
  parsePairPayload,
  buildPairUri,
  type PairKeypair,
  type PairPayload } from
"@vaultkeepr/core";
import { useLocale } from "../../context/LocaleContext";
import { usePremium } from "../../hooks/usePremium";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { sendMessage } from "../../lib/chromeMessaging";
import { receiveJoinCode } from "../../lib/keyJoinFlow";
import { markPostSyncPending } from "../PostSyncPrfPrompt";
import { sanitizeSvg } from "../../utils/sanitizeSvg";
import { isPasskeyPrfAvailable } from "../../lib/uiHelpers";
import { buildAllowCredentials, buildPrfGetOptions, buildPrfSalt, getCanonicalExtensionRpId } from "../../lib/prfWebauthn";
import { mapPrfUnlockError, selectPrfUnlockCredentials, summarizePrfCredentials, type PrfCredentialLike } from "../../lib/prfPasskeyState";
import { evaluatePairPrfCoverageFromStorage } from "../../lib/pairPrfCoverage";

interface UnlockScreenProps {
  onBack: () => void;
  setLocked: (locked: boolean) => Promise<void>;
  setEntries: (entries: VaultEntry[]) => Promise<void>;
  hasLocalBackup?: boolean;
}

export function UnlockScreen({
  onBack,
  setLocked,
  setEntries,
  hasLocalBackup
}: UnlockScreenProps) {
  const { t } = useLocale();
  const { address } = useIdentity();
  const { isPremium, getUpgradeUrl, activateKey } = usePremium(address || undefined);

  const [unlockPassword, setUnlockPassword] = useState("");
  const [showJoinForm, setShowJoinForm] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joinStep, setJoinStep] = useState<"code" | "password">("code");
  const [joinPassword, setJoinPassword] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinAttempted, setJoinAttempted] = useState(false);

  const submitJoinCode = async () => {
    setJoinBusy(true);
    setJoinError(null);
    try {
      const outcome = await receiveJoinCode((m) => sendMessage(m), joinCode);
      if (outcome.kind === "joined") {
        // The key is stored, not the vault: the master password loads the entries next.
        setJoinStep("password");
        setJoinError(null);
        setJoinAttempted(false);
      } else {
        setJoinError(t(outcome.textKey));
      }
    } catch {
      setJoinError(t("common.error"));
    } finally {
      setJoinBusy(false);
    }
  };

  // The account key is on this device: success is announced only once entries are loaded and unlocked.
  const submitJoinPassword = async () => {
    setJoinBusy(true);
    setJoinLoading(true);
    setJoinError(null);
    setJoinAttempted(true);
    try {
      const res = await sendMessage<{ ok?: boolean; error?: string }>({
        type: "UNLOCK_FROM_IPFS",
        password: joinPassword
      });
      if (res?.ok) {
        const data = await chrome.storage.session.get(["vaultEntries", "vaultLocked"]);
        const raw = data?.vaultEntries;
        if (Array.isArray(raw) && data?.vaultLocked === false) {
          let passkeyCovered = false;
          try {
            const coverage = await evaluatePairPrfCoverageFromStorage({
              authType: "password",
              masterPassword: joinPassword
            });
            passkeyCovered = coverage.covered;
          } catch {
            passkeyCovered = false;
          }
          await setEntries(migrateEntries(raw as VaultEntry[]));
          if (!passkeyCovered) {
            await markPostSyncPending("reenroll");
          }
          await setLocked(false);
          toast.success(t("keyJoin.joined"));
          if (passkeyCovered) toast.info(t("postImportReenroll.staysActivePasskey"));
          return;
        }
        setJoinError(t("keyJoin.unlockFailed"));
        return;
      }
      setJoinError(res?.error || t("keyJoin.unlockFailed"));
    } catch {
      setJoinError(t("keyJoin.unlockFailed"));
    } finally {
      setJoinBusy(false);
      setJoinLoading(false);
    }
  };

  const [unlockStatus, setUnlockStatus] = useState("");
  const [unlockError, setUnlockError] = useState(false);
  // A wrong password on a device-key account is not a dead end: the user can open with this
  // device's key and let the typed password become the local backup password.
  const [showDeviceKeyEscape, setShowDeviceKeyEscape] = useState(false);

  const [restorePassword, setRestorePassword] = useState("");
  const [restoreStatus, setRestoreStatus] = useState("");
  const [restoreError, setRestoreError] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showFragmentedRecovery, setShowFragmentedRecovery] = useState(false);

  const [signQrUri, setSignQrUri] = useState<string | null>(null);
  const [signQrSvg, setSignQrSvg] = useState<string | null>(null);
  const [unlockQrPreparing, setUnlockQrPreparing] = useState(false);

  const [deviceSyncPreparing, setDeviceSyncPreparing] = useState(false);
  const [deviceSyncUri, setDeviceSyncUri] = useState<string | null>(null);
  const [deviceSyncSvg, setDeviceSyncSvg] = useState<string | null>(null);

  const [prfAvailable, setPrfAvailable] = useState(false);
  const [prfStale, setPrfStale] = useState(false);
  const [prfBusy, setPrfBusy] = useState(false);





  const [hasBackupPassword, setHasBackupPwd] = useState(false);






  const [showAdvanced, setShowAdvanced] = useState(false);

  // One-time passage of a key-less account: shown after a password unlock, before the vault opens.
  const [passageOffer, setPassageOffer] = useState(false);

  const qrOverlayRef = useRef<HTMLDivElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const pairPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pairKeypairRef = useRef<PairKeypair | null>(null);

  const stopPairPolling = useCallback(() => {
    if (pairPollRef.current) {
      clearInterval(pairPollRef.current);
      pairPollRef.current = null;
    }
    pairKeypairRef.current = null;
  }, []);

  const closeQrOverlay = useCallback(() => {
    stopPairPolling();
    setSignQrUri(null);
    setSignQrSvg(null);
    setUnlockQrPreparing(false);
    setUnlockStatus("");
    setDeviceSyncPreparing(false);
    setDeviceSyncUri(null);
    setDeviceSyncSvg(null);
  }, [stopPairPolling]);

  useFocusTrap(
    qrOverlayRef,
    !!(unlockQrPreparing || signQrUri || deviceSyncPreparing || deviceSyncUri),
    closeQrOverlay
  );

  useEffect(() => {
    if (!isPasskeyPrfAvailable()) {
      setPrfAvailable(false);
      setPrfStale(false);
      return;
    }
    chrome.storage.local.get("vaultKeeperPrfCredentials", (data) => {
      const creds = Array.isArray(data?.vaultKeeperPrfCredentials)
        ? (data.vaultKeeperPrfCredentials as PrfCredentialLike[])
        : [];
      const summary = summarizePrfCredentials(creds, getCanonicalExtensionRpId());
      setPrfAvailable(summary.canAttempt);
      setPrfStale(summary.total > 0 && !summary.canAttempt);
    });
  }, []);


  useEffect(() => () => stopPairPolling(), [stopPairPolling]);

  useEffect(() => {
    try {
      const flowParam = new URLSearchParams(window.location.search).get("vk-flow");
      const auto = sessionStorage.getItem("vk-auto-device-sync") || (flowParam === "device-sync" ? "1" : null);
      if (auto === "1") {
        sessionStorage.removeItem("vk-auto-device-sync");
        setTimeout(() => handleDeviceSync(), 400);
      }
      const autoFragmented = sessionStorage.getItem(
        "vk-auto-fragmented-recovery"
      );
      if (autoFragmented === "1") {
        sessionStorage.removeItem("vk-auto-fragmented-recovery");
        setTimeout(() => setShowFragmentedRecovery(true), 200);
      }
    } catch {}

  }, []);

  useEffect(() => {
    if (!signQrUri) {
      setSignQrSvg(null);
      return;
    }
    let cancelled = false;
    QRCode.toString(signQrUri, {
      type: "svg",
      width: 200,
      margin: 2,
      color: { dark: "#000000", light: "#ffffff" }
    }).
    then((svg) => {
      if (!cancelled) setSignQrSvg(svg);
    }).
    catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [signQrUri]);

  useEffect(() => {
    if (!deviceSyncUri) {
      setDeviceSyncSvg(null);
      return;
    }
    let cancelled = false;
    QRCode.toString(deviceSyncUri, {
      type: "svg",
      width: 200,
      margin: 2,
      color: { dark: "#000000", light: "#ffffff" }
    }).
    then((svg) => {
      if (!cancelled) setDeviceSyncSvg(svg);
    }).
    catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [deviceSyncUri]);

  useEffect(() => {
    const handler = async (msg: {
      type?: string;
      ok?: boolean;
      error?: string;
      uri?: string;
    }) => {
      if (msg?.type === "UNLOCK_NEEDS_WALLET_SIGN") {
        setUnlockStatus(t("locked.signInWallet"));
        setUnlockError(false);
      } else if (msg?.type === "UNLOCK_PREPARING_SIGN_QR") {
        setUnlockQrPreparing(true);
        setUnlockStatus(t("locked.preparing"));
        setUnlockError(false);
      } else if (msg?.type === "UNLOCK_QR_URI" && msg?.uri) {
        setUnlockQrPreparing(false);
        setSignQrUri(msg.uri);
        setUnlockStatus("");
        setUnlockError(false);
      } else if (msg?.type === "UNLOCK_DONE") {
        setSignQrUri(null);
        setSignQrSvg(null);
        setUnlockQrPreparing(false);
        if (msg.error) {
          setUnlockStatus(msg.error);
          setUnlockError(true);
        } else if (msg.ok) {
          const data = await chrome.storage.session.get("vaultEntries");
          const raw = data?.vaultEntries;
          if (Array.isArray(raw)) {
            await setEntries(migrateEntries(raw));
            await setLocked(false);
          }
        }
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, [setEntries, setLocked, t]);



  useEffect(() => {
    sendMessage<{hasBackupPassword?: boolean;}>({ type: "GET_BACKUP_PASSWORD_STATUS" }).
    then((res) => setHasBackupPwd(!!res?.hasBackupPassword)).
    catch(() => {});
  }, []);

  const handleBackupUnlock = async (pwd: string): Promise<boolean> => {
    const value = pwd.trim();
    if (!value) return false;
    try {
      const res = await sendMessage<{ok?: boolean;error?: string;recoveredFrom?: string;}>({
        type: "UNLOCK_WITH_BACKUP_PASSWORD",
        password: value
      });
      return res?.ok === true;
    } catch {
      return false;
    }
  };

  // Vault entries of the session unlock go to the app, which leaves the locked view.
  const finishUnlock = async () => {
    const data = await chrome.storage.session.get("vaultEntries");
    const raw = data?.vaultEntries;
    if (Array.isArray(raw) && raw.length > 0) {
      await setEntries(migrateEntries(raw as VaultEntry[]));
      await setLocked(false);
    }
  };

  // True when the passage is enabled and this key-less account can still pass to a key.
  const passageOfferDue = async (): Promise<boolean> => {
    if (!PASSAGE_ENABLED) return false;
    try {
      const res = await sendMessage<{ok?: boolean;state?: string;}>({ type: "PASSAGE_STATE" });
      return res?.ok === true && res.state === "pass_to_key";
    } catch {
      return false;
    }
  };

  // Opens the vault with this device's key even though the typed password does not open the
  // payload. The typed password replaces the local backup password, as the hint says.
  const handleDeviceKeyUnlock = async () => {
    const pwd = unlockPassword.trim();
    if (!pwd) {
      setUnlockStatus(t("locked.enterPassword"));
      setUnlockError(true);
      return;
    }
    setUnlockStatus(t("locked.loadingFromIpfs"));
    setUnlockError(false);
    try {
      const res = await sendMessage<{
        ok?: boolean;
        error?: string;
        backupResealed?: boolean;
      }>({ type: "UNLOCK_FROM_IPFS", password: pwd, allowDeviceKey: true });
      if (res?.ok) {
        if (res.backupResealed) toast.success(t("unlock.backupResealed"));
        setShowDeviceKeyEscape(false);
        await finishUnlock();
        setUnlockError(false);
        setUnlockStatus("");
        return;
      }
      setUnlockStatus(res?.error || t("unlock.wrongPassword"));
      setUnlockError(true);
    } catch {
      setUnlockStatus(t("unlock.wrongPassword"));
      setUnlockError(true);
    }
  };

  const handleUnlock = async () => {
    const pwd = unlockPassword.trim();
    if (!pwd) {
      setUnlockStatus(t("locked.enterPassword"));
      setUnlockError(true);
      return;
    }
    setUnlockStatus(t("locked.loadingFromIpfs"));
    setUnlockError(false);
    setShowDeviceKeyEscape(false);
    sendMessage<{
      ok?: boolean;
      entries?: unknown[];
      error?: string;
      waitingSignature?: boolean;
      needsSignQr?: boolean;
      uri?: string;
    }>({ type: "UNLOCK_FROM_IPFS", password: pwd }).
    then(async (res) => {
      if (res?.ok) {
        if (res.waitingSignature) {
          setUnlockStatus(t("locked.signInWallet"));
        } else {
          const data = await chrome.storage.session.get("vaultEntries");
          const raw = data?.vaultEntries;
          if (Array.isArray(raw) && raw.length > 0) {
            if (await passageOfferDue()) {
              // Key-less account: the passage screen comes before the vault opens.
              setPassageOffer(true);
            } else {
              await setEntries(migrateEntries(raw as VaultEntry[]));
              await setLocked(false);
            }
          }
        }
        setUnlockError(false);
        setShowDeviceKeyEscape(false);
      } else if (res?.needsSignQr && res?.uri) {
        setUnlockQrPreparing(false);
        setSignQrUri(res.uri);
        setUnlockStatus("");
        setUnlockError(false);
      } else if (res?.error) {
        setUnlockQrPreparing(false);
        // A PRF account holds either an unlock password or a backup password, and the user
        // should not have to know which: the same field tries the second path before any
        // error is shown.
        if (hasBackupPassword && await handleBackupUnlock(pwd)) {
          await finishUnlock();
          setUnlockError(false);
          setUnlockStatus("");
          return;
        }
        setUnlockStatus(res.error);
        setUnlockError(true);
        // The background refuses a password the local backup does not open with this exact
        // message. That is the only case where opening with the device key makes sense.
        setShowDeviceKeyEscape(res.error === "Mot de passe incorrect.");
      }
    }).
    catch(() => {});
  };

  const handlePrfUnlock = async () => {
    if (prfBusy) return;
    setPrfBusy(true);
    setUnlockStatus("");
    setUnlockError(false);
    try {
      const prfData = await new Promise<Array<PrfCredentialLike>>((resolve) => {
        chrome.storage.local.get("vaultKeeperPrfCredentials", (data) => {
          resolve(Array.isArray(data?.vaultKeeperPrfCredentials) ? data.vaultKeeperPrfCredentials : []);
        });
      });
      if (!prfData.length) {
        setUnlockError(true);
        setUnlockStatus(t("passkey.noEnrollment"));
        return;
      }
      const rpId = getCanonicalExtensionRpId();
      const summary = summarizePrfCredentials(prfData, rpId);
      const toAttempt = selectPrfUnlockCredentials(prfData, rpId);
      if (toAttempt.length === 0 || !summary.canAttempt) {
        setPrfAvailable(false);
        setPrfStale(true);
        setUnlockError(true);
        setUnlockStatus(t("passkey.staleOnDevice"));
        setTimeout(() => passwordInputRef.current?.focus(), 0);
        return;
      }

      const prfSalt = buildPrfSalt();
      const assertion = (await navigator.credentials.get(
        buildPrfGetOptions({
          allowCredentials: buildAllowCredentials(toAttempt),
          prfSalt
        })
      )) as PublicKeyCredential | null;
      if (!mountedRef.current) return;
      if (!assertion) {
        setUnlockStatus("");
        return;
      }
      const prfResults = assertion.getClientExtensionResults()?.prf;
      let prfKey: string | undefined;
      if (prfResults?.results?.first) {
        prfKey = Array.from(new Uint8Array(prfResults.results.first as ArrayBuffer))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
      }
      if (!prfKey) {
        setUnlockError(true);
        setUnlockStatus(t("unlock.passkeyNotSupported"));
        return;
      }

      // Bind the request to the credential the user actually approved: the background
      // opens only the envelope sealed for this passkey.
      const result = (await sendMessage({
        type: "PASSKEY_PRF_UNLOCK",
        prfKey,
        credentialId: assertion.id
      })) as { ok: boolean; error?: string; entries?: VaultEntry[] };
      if (!mountedRef.current) return;
      if (result?.ok && result.entries) {
        await setEntries(migrateEntries(result.entries));
        await setLocked(false);
      } else if (result?.ok && Array.isArray(result.entries)) {
        await setEntries([]);
        await setLocked(false);
      } else {
        setUnlockError(true);
        setUnlockStatus(result?.error || t("passkey.unlockFailed"));
      }
    } catch (e: unknown) {
      if (!mountedRef.current) return;
      const mapped = mapPrfUnlockError(e);
      if (mapped.kind === "ambiguous") {
        // Picker cancellation/timeout and "no matching key" share NotAllowedError.
        // Keep the passkey action available for a retry and never mark it unavailable.
        setUnlockError(false);
        setUnlockStatus(t(mapped.statusKey));
        return;
      }
      setUnlockError(true);
      setUnlockStatus(mapped.message || t("passkey.biometricFailed"));
    } finally {
      setPrfBusy(false);
    }
  };

  const PAIR_API_BASE = "https://app.vaultkeepr.xyz";

  const importPairedVault = async (payload: PairPayload) => {
    try {
      const rawEntries = Array.isArray(payload.vault) ?
      payload.vault :
      (payload.vault as any)?.entries ?? [];
      if (rawEntries.length > 0) {
        await setEntries(migrateEntries(rawEntries as VaultEntry[]));
      }

      if (payload.secretKey && typeof chrome !== "undefined" && chrome.storage?.local) {
        await sendMessage({ type: "STORE_SECRET_KEY", secretKey: payload.secretKey });
      }

      if (payload.masterPassword) {
        try {
          const persist = await chrome.storage.local.get("vaultKeeperPersistSession");
          if (persist?.vaultKeeperPersistSession !== "false") {
            await chrome.storage.session.set({
              vaultKeeperCachedPassword: payload.masterPassword
            });
          }
        } catch (e) {
          console.error("[LockView-QRSync] direct session password cache failed:", e);
        }
        try {
          await initIdentityFromPassword(payload.masterPassword, payload.secretKey || undefined);
          try {
            await sendMessage({
              type: "PAIR_SYNC_CACHED_PASSWORD",
              password: payload.masterPassword,
              walletAddress: payload.walletAddress,
              secretKey: payload.secretKey ?? null
            } as any);
          } catch (bgErr) {
            console.error("[LockView-QRSync] background notify failed:", bgErr);
          }
        } catch (e) {
          console.error("[LockView-QRSync] Identity re-derivation failed:", e);
        }
      }

      if (payload.licenseKey) {
        try {
          await activateKey(payload.licenseKey);
        } catch (e) {
          console.error("[LockView-QRSync] License activation error:", e);
        }
      }

      let passkeyCovered = false;
      if (payload.masterPassword) {
        try {
          const coverage = await evaluatePairPrfCoverageFromStorage({
            authType: payload.authType,
            masterPassword: payload.masterPassword
          });
          passkeyCovered = coverage.covered;
        } catch {
          passkeyCovered = false;
        }
      }

      closeQrOverlay();
      toast.success(t("pair.success"));
      if (!passkeyCovered) {
        await markPostSyncPending("reenroll");
      }
      await setLocked(false);
      if (passkeyCovered) {
        toast.info(t("postImportReenroll.staysActivePasskey"));
      }
    } catch (e: any) {
      console.error("[LockView-QRSync] Import error:", e);
      setUnlockStatus(t("common.error"));
      setUnlockError(true);
      closeQrOverlay();
    }
  };

  const handleDeviceSync = async () => {
    if (deviceSyncPreparing || deviceSyncUri) return;
    stopPairPolling();
    setDeviceSyncPreparing(true);
    setUnlockStatus("");
    setUnlockError(false);

    try {
      const keypair = generatePairKeypair();
      pairKeypairRef.current = keypair;

      const res = await fetch(`${PAIR_API_BASE}/api/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicKeyHex: keypair.publicKeyHex, deviceName: "Chrome Extension" })
      });
      if (!res.ok) throw new Error(`Pair session failed (${res.status})`);
      const { sessionId } = await res.json() as { sessionId: string; expiresAt: number };

      setDeviceSyncUri(buildPairUri(sessionId, keypair.publicKeyHex));
      setDeviceSyncPreparing(false);

      pairPollRef.current = setInterval(async () => {
        try {
          const st = await fetch(`${PAIR_API_BASE}/api/pair/${sessionId}/status`);
          if (st.status === 404 || st.status === 410) {
            closeQrOverlay();
            return;
          }
          if (!st.ok) return;
          const result = await st.json() as {
            completed: boolean;
            sourcePublicKeyHex?: string;
            encryptedPayload?: string;
          };
          if (result.completed && result.sourcePublicKeyHex && result.encryptedPayload) {
            const kp = pairKeypairRef.current;
            if (!kp) return;
            stopPairPolling();
            const sharedSecret = derivePairSecret(kp.privateKey, result.sourcePublicKeyHex);
            const payload = parsePairPayload(decryptFromPair(result.encryptedPayload, sharedSecret));
            await importPairedVault(payload);
          }
        } catch {
          /* transient network error — keep polling until session expiry */
        }
      }, 1500);
    } catch (e: unknown) {
      console.error("[LockView-QRSync] device sync start error:", e);
      stopPairPolling();
      setDeviceSyncPreparing(false);
      setUnlockStatus(t("common.error"));
      setUnlockError(true);
    }
  };

  const handleRestoreFromBackup = async () => {
    const pwd = restorePassword.trim();
    if (!pwd) {
      setRestoreStatus(t("locked.enterPassword"));
      setRestoreError(true);
      return;
    }
    setRestoreStatus(t("locked.restoring"));
    setRestoreError(false);
    try {
      const res = await sendMessage<{
        ok?: boolean;
        entries?: unknown[];
        error?: string;
      }>({ type: "RESTORE_FROM_BACKUP", password: pwd });
      if (res?.ok && Array.isArray(res.entries)) {
        let passkeyCovered = false;
        try {
          const coverage = await evaluatePairPrfCoverageFromStorage({
            authType: "password",
            masterPassword: pwd
          });
          passkeyCovered = coverage.covered;
        } catch {
          passkeyCovered = false;
        }
        await setEntries(migrateEntries(res.entries as VaultEntry[]));
        if (!passkeyCovered) {
          await markPostSyncPending("reenroll");
        }
        await setLocked(false);
        setRestorePassword("");
        setRestoreStatus("");
        setShowRestoreModal(false);
        if (passkeyCovered) toast.info(t("postImportReenroll.staysActivePasskey"));
      } else {
        setRestoreStatus(res?.error || t("common.error"));
        setRestoreError(true);
      }
    } catch (e) {
      setRestoreStatus((e as Error)?.message || t("common.error"));
      setRestoreError(true);
    }
  };


  if (showFragmentedRecovery) {
    return (
      <div className="lv-screen">
        <button
          type="button"
          className="lv-back-btn"
          onClick={() => setShowFragmentedRecovery(false)}>
          
          <ChevronLeft size={16} strokeWidth={2.5} />
          {t("common.back")}
        </button>
        <div className="locked-section">
          <span className="locked-section-title">
            {t("fragmented.recoveryTitle")}
          </span>
          <FragmentedRecoveryForm
            onRecovered={async (entries) => {
              await setEntries(migrateEntries(entries));
              await markPostSyncPending("reenroll");
              await setLocked(false);
              setShowFragmentedRecovery(false);
            }}
            onBack={() => setShowFragmentedRecovery(false)} />
          
        </div>
      </div>);

  }

  if (passageOffer) {
    return (
      <PassageScreen
        onContinue={async () => {
          await finishUnlock();
          setPassageOffer(false);
        }} />);

  }

  return (
    <div className="lv-screen">
      <button type="button" className="lv-back-btn" onClick={onBack}>
        <ChevronLeft size={16} strokeWidth={2.5} />
        {t("common.back")}
      </button>

      <div className="lv-screen-header lv-screen-header--unlock">
        <div className="lv-screen-header-icon" aria-hidden>
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--vk-accent)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round">
            
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        </div>
        <div>
          <h2 className="lv-screen-title" style={{ margin: 0 }}>
            {t("onboarding.welcomeBack")}
          </h2>
          <p className="lv-screen-subtitle" style={{ margin: "2px 0 0" }}>
            {t("onboarding.welcomeBackDesc")}
          </p>
        </div>
      </div>

      {}
      {prfAvailable &&
      <>
          <button
          type="button"
          className="lv-method-card lv-method-card--recommended"
          disabled={prfBusy}
          onClick={handlePrfUnlock}>
          
            <div className="lv-method-badge">Passkey</div>
            <div className="lv-method-top">
              <div className="lv-method-icon lv-method-icon--accent">
                <Fingerprint size={24} strokeWidth={1.6} />
              </div>
              <div className="lv-method-text">
                <span className="lv-method-title">
                  {prfBusy ?
                t("sync.inProgress") :
                t("unlock.biometricUnlock")}
                </span>
                <span className="lv-method-desc">
                  {t("passkey.unlockMethods")}
                </span>
              </div>
            </div>
          </button>
          <div className="lv-separator">
            <div className="lv-separator-line" />
            <span className="lv-separator-text">
              {t("onboarding.methodsDivider")}
            </span>
            <div className="lv-separator-line" />
          </div>
        </>
      }

            {prfStale && !prfAvailable &&
      <div
        className="lv-method-card lv-method-card--ghost"
        role="status"
        aria-live="polite"
        style={{ borderColor: "var(--vk-accent)" }}>
        <div className="lv-method-top">
          <div className="lv-method-icon lv-method-icon--accent">
            <KeyRound size={20} strokeWidth={1.8} />
          </div>
          <div className="lv-method-text">
            <span className="lv-method-title">{t("passkey.label")}</span>
            <span className="lv-method-desc">{t("passkey.staleOnDevice")}</span>
          </div>
        </div>
      </div>
      }

            <div className="lv-method-card lv-method-card--ghost">
        <button type="button" className="lv-method-toggle-header" onClick={() => setShowJoinForm((v) => !v)}>
          <div className="lv-method-icon lv-method-icon--blue">
            <Smartphone size={20} strokeWidth={1.8} />
          </div>
          <div className="lv-method-text">
            <span className="lv-method-title">{t("keyJoin.joinTitle")}</span>
            <span className="lv-method-desc">{t("keyJoin.joinIntro")}</span>
          </div>
        </button>
        {showJoinForm && (
          <div style={{ padding: "12px 16px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
            {joinStep === "code" ? (
              <>
                <input
                  className="add-input"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="characters"
                  aria-label={t("keyJoin.joinTitle")}
                />
                <button type="button" className="btn-fill" disabled={joinBusy || !joinCode.trim()} onClick={submitJoinCode}>
                  {t("keyJoin.joinButton")}
                </button>
              </>
            ) : (
              <>
                <span style={{ fontSize: 12 }} role="status" aria-live="polite">
                  {joinLoading ? t("keyJoin.loadingVault") : t("keyJoin.passwordPrompt")}
                </span>
                <input
                  className="add-input"
                  type="password"
                  placeholder={t("common.masterPassword")}
                  value={joinPassword}
                  onChange={(e) => setJoinPassword(e.target.value)}
                  autoComplete="current-password"
                  aria-label={t("common.masterPassword")}
                  disabled={joinLoading}
                />
                <button type="button" className="btn-fill" disabled={joinBusy || !joinPassword} onClick={submitJoinPassword}>
                  {joinLoading ? t("keyJoin.loadingVault") : t("keyJoin.joinButton")}
                </button>
                {joinAttempted && joinError && !joinLoading && (
                  <button type="button" className="btn-fill" disabled={joinBusy || !joinPassword} onClick={submitJoinPassword}>
                    {t("keyJoin.retry")}
                  </button>
                )}
              </>
            )}
            {joinError && (
              <span style={{ fontSize: 12, color: "var(--vk-accent)" }} role="alert">
                {joinError}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="lv-separator">
        <div className="lv-separator-line" />
        <span className="lv-separator-text">
          {t("onboarding.methodsDivider")}
        </span>
        <div className="lv-separator-line" />
      </div>
      {}
      <div className="lv-unlock-row">
        <input
          ref={passwordInputRef}
          type="password"
          placeholder={t("common.password")}
          className="add-input"
          value={unlockPassword}
          onChange={(e) => {
            setUnlockPassword(e.target.value);
            setShowDeviceKeyEscape(false);
          }}
          autoComplete="current-password"
          onKeyDown={(e) => {
            if (e.key === "Enter") handleUnlock();
          }} />
        
        <button
          type="button"
          className="btn-fill lv-unlock-btn"
          onClick={handleUnlock}>
          
          <Lock size={15} strokeWidth={2.5} />
          {t("locked.unlockButton")}
        </button>
      </div>

      {}
      {unlockStatus && !unlockQrPreparing && !signQrUri &&
      <p
        className={unlockError ? "locked-status-error" : "locked-status"}
        role="status"
        aria-live="polite"
        style={{ textAlign: "center" }}>
        
          {unlockStatus}
        </p>
      }

      {showDeviceKeyEscape && !unlockQrPreparing && !signQrUri &&
      <div className="lv-device-key-escape">
        <span className="lv-device-key-hint">{t("unlock.deviceKeyHint")}</span>
        <button
          type="button"
          className="lv-link-btn"
          onClick={handleDeviceKeyUnlock}>
          {t("unlock.openWithDeviceKey")}
        </button>
      </div>
      }

      {}
      <button
        type="button"
        className="lv-advanced-toggle"
        onClick={() => setShowAdvanced((v) => !v)}
        aria-expanded={showAdvanced}>
        
        {showAdvanced ?
        t("onboarding.hideAdvanced") :
        t("onboarding.advancedOptions")}
        <span
          className={
          "lv-advanced-toggle-caret" + (
          showAdvanced ? " lv-advanced-toggle-caret--open" : "")
          }
          aria-hidden />
        
      </button>

      {showAdvanced &&
      <div className="lv-secondary-links">
          <button
          type="button"
          className="lv-link-btn"
          onClick={handleDeviceSync}>
          
            <Smartphone size={13} strokeWidth={2} />
            {t("sync.scannerExtBtn")}
          </button>
          {hasLocalBackup &&
        <button
          type="button"
          className="lv-link-btn"
          onClick={() => setShowRestoreModal(true)}>
          
              {t("locked.localBackupAvailable")}
            </button>
        }
          <button
          type="button"
          className="lv-link-btn"
          onClick={() => {
            if (isPremium) setShowFragmentedRecovery(true);else
            window.open(getUpgradeUrl(), "_blank");
          }}>
          
            <Lock size={12} strokeWidth={2} />
            {t("fragmented.recoverLink")}
          </button>
          {hasBackupPassword &&
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--vk-text-muted)" }}>
          
              <KeyRound size={12} strokeWidth={2} />
              {t("backupPassword.recover") || "Mot de passe de secours"}
            </span>
        }
        </div>
      }

      {}

      {(unlockQrPreparing || signQrUri) &&
      <div
        ref={qrOverlayRef}
        className="lv-overlay"
        role="dialog"
        aria-modal="true"
        aria-label={t("locked.unlock")}>
        
          <div className="lv-overlay-card">
            <h3 className="lv-overlay-title">{t("locked.unlock")}</h3>
            {unlockQrPreparing &&
          <span className="lv-overlay-body">{t("locked.preparing")}</span>
          }
            {signQrUri &&
          <>
                <p className="lv-overlay-body">{t("locked.scanWithWallet")}</p>
                {signQrSvg &&
            <div
              dangerouslySetInnerHTML={{ __html: sanitizeSvg(signQrSvg) }}
              style={{
                display: "inline-block",
                background: "#fff",
                padding: 12,
                borderRadius: 12
              }} />

            }
                <button
              type="button"
              className="lv-link-btn"
              onClick={() => signQrUri && copyWithAutoClear(signQrUri)}>
              
                  {t("locked.copyUri")}
                </button>
              </>
          }
            <button
            type="button"
            className="btn-launch"
            style={{ marginTop: 8 }}
            onClick={closeQrOverlay}>
            
              {t("common.cancel")}
            </button>
          </div>
        </div>
      }

      {}
      {(deviceSyncPreparing || deviceSyncUri) &&
      <div
        ref={qrOverlayRef}
        className="lv-overlay"
        role="dialog"
        aria-modal="true">
        
          <div className="lv-overlay-card">
            <h3 className="lv-overlay-title">
              {t("sync.scannerExtOverlayTitle")}
            </h3>
            {deviceSyncPreparing &&
          <span className="lv-overlay-body">{t("locked.preparing")}</span>
          }
            {deviceSyncUri &&
          <>
                <p className="lv-overlay-body">
                  {t("sync.scannerExtOverlayDesc")}
                </p>
                {deviceSyncSvg &&
            <div
              dangerouslySetInnerHTML={{
                __html: sanitizeSvg(deviceSyncSvg)
              }}
              style={{
                display: "inline-block",
                background: "#fff",
                padding: 12,
                borderRadius: 12
              }} />

            }
                <p className="lv-overlay-body">
                  {t("sync.scannerExtOverlayQrHint")}
                </p>
                <button
              type="button"
              className="lv-link-btn"
              onClick={async () => {
                if (!deviceSyncUri) return;
                try {
                  await copyWithAutoClear(deviceSyncUri);
                } catch (e) {
                  console.error("[LockView-QRSync] copy failed:", e);
                  toast.error(t("pair.copyFailed"));
                }
              }}>
              
                  {t("locked.copyUri")}
                </button>
                <button
              type="button"
              className="lv-link-btn"
              data-testid="device-sync-open-tab"
              onClick={() => {
                try {
                  void chrome.tabs.create({
                    url: chrome.runtime.getURL("popup.html?vk-flow=device-sync")
                  });
                } catch (e) {
                  console.error("[LockView-QRSync] open tab failed:", e);
                  toast.error(t("common.error"));
                  return;
                }
                closeQrOverlay();
              }}>
                {t("pair.continueInTab")}
                </button>
              </>
          }
            <button
            type="button"
            className="btn-launch"
            style={{ marginTop: 8 }}
            onClick={closeQrOverlay}>
            
              {t("common.cancel")}
            </button>
          </div>
        </div>
      }

      {}
      {showRestoreModal &&
      <div
        className="locked-modal-overlay"
        onClick={() => setShowRestoreModal(false)}>
        
          <div className="locked-modal" onClick={(e) => e.stopPropagation()}>
            <div className="locked-modal-header">
              <span>{t("locked.restoreLocalBackup")}</span>
              <button
              type="button"
              className="btn-close"
              onClick={() => setShowRestoreModal(false)}>
              
                x
              </button>
            </div>
            <div className="locked-modal-body">
              <input
              type="password"
              placeholder={t("common.password")}
              className="add-input"
              value={restorePassword}
              onChange={(e) => setRestorePassword(e.target.value)}
              autoComplete="current-password"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRestoreFromBackup();
              }} />
            
              <button
              type="button"
              className="btn-fill"
              onClick={handleRestoreFromBackup}>
              
                {t("locked.restore")}
              </button>
              {restoreStatus &&
            <p
              className={
              restoreError ? "locked-status-error" : "locked-status"
              }
              role="status"
              aria-live="polite">
              
                  {restoreStatus}
                </p>
            }
            </div>
          </div>
        </div>
      }
    </div>);

}