import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Switch,
  Linking } from
"react-native";
import { ExternalLink } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useVault } from "../context/VaultContext";
import { usePremium } from "../context/PremiumContext";
import { IconChevronLeft, IconLock } from "../components/Icons";
import { ExportSection } from "../components/ExportSection";
import { useWallet } from "../context/WalletContext";
import {
  loadFromIpfs,
  encryptVaultPayload,
  saveToIpfs,
  SIGN_MESSAGE_PREFIX,
  storageKeyCid,
  type DeriveKeyFn } from
"../sync/ipfsSync";
import { fetchVaultCidAuthenticated, publishVaultCid, getCidSignMessage, signCidUpdate } from "../sync/cidPointer";
import { PointerWriteRefusedError } from "../sync/passageWriteGuard";
import { fetchFromStorage } from "@vaultkeepr/ipfs";
import {
  getStoredUnlockDelegation,
  setStoredUnlockDelegation,
  clearStoredUnlockDelegation,
  getDeviceId,
  getUnlockDelegationHours } from
"../sync/unlockDelegation";
import {
  setCachedVaultSignature,
  getCachedVaultSignature,
  clearCachedVaultSignature,
  setManualSaveInProgress } from
"../sync/vaultSignatureCache";

import { useArgon2 } from "../sync/Argon2WebView";
import { createJoinCodeIos, joinKdfFromWebView } from "../sync/keyJoin";
import { syncVaultBeforeCode } from "../sync/joinSync";
import { identityFromKey } from "../sync/keyIdentity";
import { remoteOpensWith } from "../sync/remoteGuard";
import { joinSyncPorts } from "../sync/joinSyncPorts";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import { useAutosave } from "../context/AutosaveContext";
import { useLocale } from "../context/LocaleContext";
import { openBiometricSettings, resolvePostImportBiometricNotice } from "../lib/postImportBiometric";
import { C, R, shadows, useThemedStyles } from "../theme";
import { copyWithAutoClear } from "../lib/secureClipboard";
import type { DeriveKeyPasswordFn } from "../storage/vaultStorage";
import * as vaultStorage from "../storage/vaultStorage";
import { adoptRecoveryEnvelopeFromImport } from "../lib/encryptedBackup";
import * as syncStorage from "../storage/syncStorage";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { logger } from "@vaultkeepr/logger";
import {
  createEmptyVault,
  importBitwardenJson,
  importCsv,
  importFromPgp,
  importProtonPassJson,
  import1PasswordPif,
  isOnePasswordPif,
  decryptPgpContent,
  isEncryptedExport,
  isProtonPassExport,
  importEncryptedVault,
  isVaultKeeperEnvelope,
  getChecksumAddress,
  type Vault,
  type VaultEntry } from
"@vaultkeepr/core";

function toErrorMsg(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (
  e &&
  typeof e === "object" &&
  "message" in e &&
  typeof (e as {message: unknown;}).message === "string")
  {
    return (e as {message: string;}).message;
  }
  if (typeof e === "string") return e;
  if (e && typeof e === "object") return JSON.stringify(e);
  return String(e);
}






async function signWithPassword(message: string, _pwd: string): Promise<string> {
  // The vault is signed with the identity derived from the account's secret key, and only with it: never the
  // connected wallet, never a password-derived identity. No readable key means no signature.
  const { getStoredSecretKey } = await import("../storage/secretKeyStorage");
  const identity = await identityFromKey(await getStoredSecretKey());
  return identity.signMessage({ message });
}

function VaultCidSection({
  cid,
  t



}: {cid: string | null;t: (key: string) => string;}) {
  const c = (cid || "").trim();
  const styles = useThemedStyles(() => SyncMainStyles());
  return (
    <View
      style={{
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.border
      }}>
      
      <Text
        style={[
        styles.hint,
        {
          fontSize: 11,
          fontWeight: "600",
          marginBottom: 8,
          color: C.textMuted,
          textTransform: "uppercase"
        }]
        }>
        
        {t("walletConnect.lastVaultCid")}
      </Text>
      {c ?
      <>
          <Text
          selectable
          style={[
          styles.hint,
          {
            fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
            fontSize: 11,
            marginBottom: 10,
            color: C.text
          }]
          }>
          
            {c}
          </Text>
          <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 16
          }}>
          
            <TouchableOpacity
            onPress={() =>
            Linking.openURL(
              `https://ipfs.io/ipfs/${encodeURIComponent(c)}`
            )
            }
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
            
              <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6
              }}>
              
                <ExternalLink
                size={14}
                color={C.accent}
                strokeWidth={2.25} />
              
                <Text style={{ color: C.accent, fontSize: 14, fontWeight: "500" }}>
                  {t("walletConnect.viewOnIpfs")}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
            onPress={() => copyWithAutoClear(c)}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
            
              <Text style={{ color: C.textMuted, fontSize: 14 }}>
                {t("common.copy")}
              </Text>
            </TouchableOpacity>
          </View>
        </> :

      <Text style={[styles.hint, { marginBottom: 0 }]}>
          {t("walletConnect.noVaultCid")}
        </Text>
      }
    </View>);

}

function parseImportToVault(text: string, translate: (k: string) => string): Vault {
  const trimmedText = text.trim();
  if (isOnePasswordPif(trimmedText)) return import1PasswordPif(trimmedText);
  if (!trimmedText.startsWith("{")) {
    const fromCsv = importCsv(trimmedText);
    if (fromCsv.entries.length > 0) return fromCsv;
    throw new Error(translate("walletConnect.formatUnknown"));
  }
  const data = JSON.parse(trimmedText) as {
    entries?: VaultEntry[];
    items?: unknown[];
    vaults?: unknown;
  };
  if (Array.isArray(data.entries) && data.entries.length > 0) {
    const base = createEmptyVault();
    const entries: VaultEntry[] = data.entries.map((e) => ({
      ...e,
      id:
      e.id ||
      `import-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      url: e.url ?? "",
      username: e.username ?? "",
      password: e.password ?? ""
    }));
    return { ...base, entries };
  }
  if (isProtonPassExport(text)) return importProtonPassJson(text);
  if (
  data.items?.[0] &&
  typeof (data.items[0] as {login?: unknown;}).login !== "undefined")
  {
    return importBitwardenJson(text);
  }
  throw new Error(translate("walletConnect.formatUnknown"));
}

type SyncScreenProps = {embedded?: boolean;};

export default function SyncScreen({ embedded }: SyncScreenProps) {
  const s = useThemedStyles(() => SyncStyles());
  const styles = useThemedStyles(() => SyncMainStyles());
  const {
    vault,
    setVault,
    setViewState,
    masterPassword,
    unlockWithVault,
    biometricEnabled,
    getMasterPasswordForSync,
    requestSyncFromApi,
    setRequestSyncFromApi
  } = useVault();
  useSecureScreen();
  const { isPremium } = usePremium();
  const { t } = useLocale();
  const {
    address,
    setAddress,
    signMessage
  } = useWallet();



  const { computeArgon2 } = useArgon2();
  const {
    enabled: autosaveEnabled,
    setEnabled: setAutosaveEnabled,
    status: autosaveStatus,
    setStatus: setAutosaveStatus,
    errorMessage: autosaveErrorMessage,
    backupStatus: autosaveBackupStatus
  } = useAutosave();


  const deriveKeyViaWebView: DeriveKeyFn = useCallback(
    async (password, signatureHex, salt) => {
      const sigHex = signatureHex.replace(/^0x/, "");
      const sigBytes = new Uint8Array(sigHex.length / 2);
      for (let i = 0; i < sigHex.length; i += 2) {
        sigBytes[i / 2] = parseInt(sigHex.slice(i, i + 2), 16);
      }
      const pwBytes = new TextEncoder().encode(password);
      const combined = new Uint8Array(pwBytes.length + sigBytes.length);
      combined.set(pwBytes);
      combined.set(sigBytes, pwBytes.length);
      return computeArgon2(combined, salt, {
        t: 3,
        m: 65536,
        p: 4,
        dkLen: 32
      });
    },
    [computeArgon2]
  );

  const deriveKeyPwdViaWebView: DeriveKeyPasswordFn = useCallback(
    async (password, salt) => {
      const pwBytes = new TextEncoder().encode(password);
      return computeArgon2(pwBytes, salt, {
        t: 3,
        m: 65536,
        p: 4,
        dkLen: 32
      });
    },
    [computeArgon2]
  );

  const [storedCid, setStoredCid] = useState<string | null>(null);
  const [syncPassword, setSyncPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<
    "signing" | "deriving" | "uploading" | "publishing" | "loading" | null>(
    null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [hasDeviceKey, setHasDeviceKey] = useState(false);
  const [joinCodeBusy, setJoinCodeBusy] = useState(false);
  const [joinCodeShown, setJoinCodeShown] = useState<string | null>(null);
  const [joinCodeError, setJoinCodeError] = useState<string | null>(null);
  useEffect(() => {
    getStoredSecretKey().then((k) => setHasDeviceKey(!!k)).catch(() => setHasDeviceKey(false));
  }, []);
  const [pendingImportVault, setPendingImportVault] = useState<Vault | null>(
    null
  );
  const [importPassword, setImportPassword] = useState("");
  const [pasteJson, setPasteJson] = useState("");
  const [pendingEncryptedJson, setPendingEncryptedJson] = useState<
    string | null>(
    null);
  const [encryptedImportPassword, setEncryptedImportPassword] = useState("");
  const [pendingPgpDecryptedContent, setPendingPgpDecryptedContent] =
  useState<string | null>(null);
  const [pgpVaultKeeperPassword, setPgpVaultKeeperPassword] = useState("");
  const [pgpPassphrase, setPgpPassphrase] = useState("");
  const [showImportSection, setShowImportSection] = useState(false);

  const resolvePassword = useCallback(async (): Promise<string | null> => {
    if (vault) {
      if (masterPassword) return masterPassword;
      const bioPwd = await getMasterPasswordForSync();
      if (bioPwd) return bioPwd;
      return syncPassword.trim() || null;
    }
    return syncPassword.trim() || null;
  }, [vault, masterPassword, syncPassword, getMasterPasswordForSync]);
  const isLocked = !vault;
  const cidToUse = storedCid;

  useEffect(() => {
    if (requestSyncFromApi && address) {
      setRequestSyncFromApi(false);
      handleSyncFromApi();
    }
  }, [requestSyncFromApi, address]);

  useEffect(() => {
    if (address) {
      syncStorage.getStoredCid(address).then(async (localCid) => {
        if (localCid) {
          setStoredCid(localCid);
        } else {
          const remoteCid = await fetchVaultCidAuthenticated(address);
          if (remoteCid) {
            setStoredCid(remoteCid);
            await syncStorage.setStoredCid(address, remoteCid);
          }
        }
      });
    } else {
      setStoredCid(null);
    }
  }, [address]);



  const handleSyncFromApi = async () => {
    if (!address) {
      setSyncError(t("syncAlerts.enterPassword"));
      return;
    }
    const pwd = vault ? await resolvePassword() : syncPassword.trim();
    if (!pwd) {
      setSyncError(
        vault ? t("syncAlerts.faceIdRequired") : t("syncAlerts.enterPassword")
      );
      return;
    }
    setLoading(true);
    setSyncError(null);


    const signFreshForApi = async (): Promise<{signature: string;msg: string;}> => {
      setLoadingStep("signing");
      const addrChecksum = getChecksumAddress(address);
      const msg = `${SIGN_MESSAGE_PREFIX}${addrChecksum}`;
      const sig = await Promise.race([
      signWithPassword(msg, pwd),
      new Promise<never>((_, rej) =>
      setTimeout(
        () => rej(new Error(t("syncAlerts.signatureTimeout"))),
        45_000
      )
      )]
      );
      setCachedVaultSignature(address, sig);
      const deviceId = await getDeviceId();
      const hours = await getUnlockDelegationHours();
      const expiryTimestamp =
      Math.floor(Date.now() / 1000) + hours * 3600;
      await setStoredUnlockDelegation(address, {
        signature: sig,
        deviceId,
        expiryTimestamp
      });
      return { signature: sig, msg };
    };

    try {

      const delegation = await getStoredUnlockDelegation(address);
      let signature: string;
      let signMessage_msg: string | undefined;
      let usedCachedSig = false;

      if (delegation) {
        signature = delegation.signature;
        usedCachedSig = true;
      } else {
        const fresh = await signFreshForApi();
        signature = fresh.signature;
        signMessage_msg = fresh.msg;
      }


      setLoadingStep("loading");
      let cid = await fetchVaultCidAuthenticated(address);
      if (!cid) {
        setSyncError(t("syncAlerts.noRemoteVault"));
        return;
      }
      const raw = await fetchFromStorage(cid);
      const remotePayload = JSON.parse(raw) as {updatedAt?: number;};
      const remoteUpdatedAt = remotePayload?.updatedAt ?? 0;
      const lastKnown = await syncStorage.getStoredLastUpdatedAt(address);
      if (remoteUpdatedAt > 0 && remoteUpdatedAt <= lastKnown) {
        setSyncError(t("syncAlerts.remoteOlder"));
        setLoading(false);
        return;
      }
      setStoredCid(cid);
      await syncStorage.setStoredCid(address, cid);


      let v: Vault;
      try {
        v = await loadFromIpfs(cid, pwd, signature, undefined, deriveKeyViaWebView);
      } catch (firstErr) {
        const firstMsg = toErrorMsg(firstErr);
        const isDecryptErr =
        firstMsg.includes("Déchiffrement impossible") ||
        firstMsg.includes("invalid key") ||
        firstMsg.includes("mot de passe ou signature") ||
        firstMsg.includes("decrypt");

        if (isDecryptErr && usedCachedSig) {
          logger.debug("[SyncScreen] decrypt failed with cached sig, retrying with fresh signature...");
          await clearStoredUnlockDelegation(address);
          clearCachedVaultSignature();
          const fresh = await signFreshForApi();
          signature = fresh.signature;
          v = await loadFromIpfs(cid, pwd, signature, undefined, deriveKeyViaWebView);
        } else {
          throw firstErr;
        }
      }

      if (isLocked) {
        await unlockWithVault(v, pwd, deriveKeyPwdViaWebView);
        setSyncPassword("");
      } else {
        setVault(v);
        vaultStorage.clearKeyCache();
        await vaultStorage.saveVault(v, pwd, deriveKeyPwdViaWebView);
        const { exportCredentialsToAutofill } = await import(
          "../storage/autofillStorage"
        );
        await exportCredentialsToAutofill(v).catch(() => {});
      }
      await syncStorage.setStoredLastUpdatedAt(
        address,
        remoteUpdatedAt || Date.now()
      );
      setViewState("list");
      Alert.alert(t("common.success"), t("syncAlerts.syncSuccess"));
    } catch (e) {
      const errMsg = toErrorMsg(e);
      setSyncError(errMsg);
      const isSessionDead =
      errMsg.includes("No matching key") ||
      errMsg.includes("session topic") ||
      errMsg.includes("without any listeners") ||
      errMsg.includes("Signature non") ||
      errMsg.includes("Signature not") ||
      errMsg.includes("Record was recently deleted") ||
      errMsg.includes("isValidRequest");
      const isDecryptFailure =
      errMsg.includes("Déchiffrement impossible") ||
      errMsg.includes("invalid key") ||
      errMsg.includes("mot de passe ou signature") ||
      errMsg.includes("decrypt");
      if (isDecryptFailure && address) {
        await clearStoredUnlockDelegation(address);
        clearCachedVaultSignature();
      }
      Alert.alert(t("common.error"), errMsg);
    } finally {
      setLoading(false);
      setLoadingStep(null);
    }
  };

  const handleLoadFromIpfs = async () => {
    if (!address) {
      setSyncError(t("syncAlerts.enterPassword"));
      return;
    }
    const pwd = vault ? await resolvePassword() : syncPassword.trim();
    if (!pwd) {
      setSyncError(
        vault ? t("syncAlerts.faceIdRequired") : t("syncAlerts.enterPassword")
      );
      return;
    }
    const cid = cidToUse;
    if (!cid) {
      setSyncError(t("syncAlerts.noRecord"));
      return;
    }
    setLoading(true);
    setSyncError(null);
    const globalTimeout = new Promise<never>((_, rej) =>
    setTimeout(() => rej(new Error(t("syncAlerts.timeout"))), 130_000)
    );


    const signFresh = async (): Promise<string> => {
      setLoadingStep("signing");
      const addrChecksum = getChecksumAddress(address);
      const msg = `${SIGN_MESSAGE_PREFIX}${addrChecksum}`;
      const sig = await Promise.race([
      signWithPassword(msg, pwd),
      new Promise<never>((_, rej) =>
      setTimeout(
        () => rej(new Error(t("syncAlerts.signatureTimeout"))),
        45_000
      )
      )]
      );
      setCachedVaultSignature(address, sig);
      const deviceId = await getDeviceId();
      const hours = await getUnlockDelegationHours();
      const expiryTimestamp =
      Math.floor(Date.now() / 1000) + hours * 3600;
      await setStoredUnlockDelegation(address, {
        signature: sig,
        deviceId,
        expiryTimestamp
      });
      return sig;
    };


    const tryDecrypt = async (sig: string) => {
      setLoadingStep("loading");
      return Promise.race([
      loadFromIpfs(cid, pwd, sig, undefined, deriveKeyViaWebView),
      new Promise<never>((_, rej) =>
      setTimeout(
        () => rej(new Error(t("syncAlerts.timeout"))),
        120_000
      )
      )]
      );
    };

    try {
      const delegation = await getStoredUnlockDelegation(address);
      let signature: string;
      let usedCachedSig = false;

      if (delegation) {
        signature = delegation.signature;
        usedCachedSig = true;
      } else {
        signature = await signFresh();
      }

      let v: Vault;
      try {
        v = await Promise.race([globalTimeout, tryDecrypt(signature)]);
      } catch (firstErr) {
        const firstMsg = toErrorMsg(firstErr);
        const isDecryptErr =
        firstMsg.includes("Déchiffrement impossible") ||
        firstMsg.includes("invalid key") ||
        firstMsg.includes("mot de passe ou signature") ||
        firstMsg.includes("decrypt");

        if (isDecryptErr && usedCachedSig) {

          logger.debug("[SyncScreen] decrypt failed with cached sig, retrying with fresh signature...");
          await clearStoredUnlockDelegation(address);
          clearCachedVaultSignature();
          signature = await signFresh();
          v = await Promise.race([globalTimeout, tryDecrypt(signature)]);
        } else {
          throw firstErr;
        }
      }

      await AsyncStorage.setItem(storageKeyCid(address), cid);
      setStoredCid(cid);
      logger.debug("[SyncScreen] CID saved, setting vault in state... isLocked:", isLocked);
      if (isLocked) {
        await unlockWithVault(v, pwd, deriveKeyPwdViaWebView);
        setSyncPassword("");
      } else {
        setVault(v);
      }
      logger.debug("[SyncScreen] Vault set in state! Navigating to list.");

      setViewState("list");
      Alert.alert(t("common.success"), t("syncAlerts.vaultLoaded"));



      if (!isLocked) {
        setTimeout(async () => {
          try {
            logger.debug("[SyncScreen] Starting background I/O: clearKeyCache...");
            vaultStorage.clearKeyCache();
            logger.debug("[SyncScreen] Starting background I/O: saveVault...");
            await vaultStorage.saveVault(v, pwd, deriveKeyPwdViaWebView);
            logger.debug("[SyncScreen] Starting background I/O: export auto-fill...");
            const { exportCredentialsToAutofill } = await import(
              "../storage/autofillStorage"
            );
            await exportCredentialsToAutofill(v).catch((err) => {
              logger.debug("[SyncScreen] exportCredentialsToAutofill error:", err);
            });
            logger.debug("[SyncScreen] Background I/O complete!");
          } catch (saveErr) {
            logger.warn("[SyncScreen] Background save failed:", saveErr);
          }
        }, 500);
      }
    } catch (e) {
      logger.error("[SyncScreen] Fatal error in handleLoadFromIpfs:", e);
      const errMsg = toErrorMsg(e);
      setSyncError(errMsg);
      const isSessionDead =
      errMsg.includes("No matching key") ||
      errMsg.includes("session topic") ||
      errMsg.includes("without any listeners") ||
      errMsg.includes("Signature non") ||
      errMsg.includes("Signature not") ||
      errMsg.includes("Record was recently deleted") ||
      errMsg.includes("isValidRequest");
      const isDecryptFailure =
      errMsg.includes("Déchiffrement impossible") ||
      errMsg.includes("invalid key") ||
      errMsg.includes("mot de passe ou signature") ||
      errMsg.includes("decrypt");
      if (isDecryptFailure && address) {
        await clearStoredUnlockDelegation(address);
        clearCachedVaultSignature();
      }
      Alert.alert(t("common.error"), errMsg);
    } finally {
      setLoading(false);
      setLoadingStep(null);
    }
  };

  const joinSyncErrorText = (error: string): string => {
    if (error === "remote_newer") return t("syncAlerts.remoteNewer");
    if (error === "wrong_password") return t("settings.syncIpfsErrDecrypt");
    return t("common.error");
  };

  const handleCreateJoinCode = async () => {
    if (!vault || !address || joinCodeBusy) return;
    setJoinCodeBusy(true);
    setJoinCodeError(null);
    setJoinCodeShown(null);
    try {
      const pwd = await resolvePassword();
      if (!pwd) {
        setJoinCodeError(`${t("common.error")} [no-password]`); // TEMPORARY DIAGNOSTIC: remove once fixed
        return;
      }
      let signature = getCachedVaultSignature(address);
      if (!signature) {
        signature = await signWithPassword(`${SIGN_MESSAGE_PREFIX}${getChecksumAddress(address)}`, pwd);
        setCachedVaultSignature(address, signature);
      }
      const sig: string = signature;
      const secretKey = await getStoredSecretKey();
      if (!secretKey) {
        setJoinCodeError(`${t("common.error")} [no-key]`); // TEMPORARY DIAGNOSTIC: remove once fixed

        return;
      }
      const result = await createJoinCodeIos({
        secretKey,
        kdf: joinKdfFromWebView(computeArgon2),
        syncBeforeCode: async () => {
          const r = await syncVaultBeforeCode(address, joinSyncPorts({
            vault,
            password: pwd,
            signature: sig,
            deriveKeyFn: deriveKeyViaWebView,
          }));
          return r.ok ? {ok: true} : {ok: false, error: r.error};
        },
      });
      if (result.ok) setJoinCodeShown(result.code);
      else setJoinCodeError(`${joinSyncErrorText(result.syncError ?? result.error)} [${result.syncError ?? result.error}]`); // TEMPORARY DIAGNOSTIC
    } catch (e) {
      // TEMPORARY DIAGNOSTIC: error name and a short message only (never a key or a code)
      const detail = e instanceof Error ? `${e.name}: ${e.message.slice(0, 80)}` : String(e).slice(0, 80);
      setJoinCodeError(`${t("common.error")} [${detail}]`);
    } finally {
      setJoinCodeBusy(false);
    }
  };

  const handleSaveToIpfs = async () => {
    if (!vault || !address) {
      setSyncError(t("syncAlerts.vaultUnlockedWalletRequired"));
      return;
    }
    const pwd = await resolvePassword();
    if (!pwd) {
      setSyncError(t("syncAlerts.faceIdOrPassword"));
      return;
    }
    setLoading(true);
    setSyncError(null);
    setManualSaveInProgress(true);
    try {
      let signature = getCachedVaultSignature(address);
      if (!signature) {
        setLoadingStep("signing");
        const addrChecksum = getChecksumAddress(address);
        const msg = `${SIGN_MESSAGE_PREFIX}${addrChecksum}`;
        signature = await Promise.race([
        signWithPassword(msg, pwd),
        new Promise<never>((_, rej) =>
        setTimeout(
          () => rej(new Error(t("syncAlerts.signatureTimeout"))),
          45_000
        )
        )]
        );
        setCachedVaultSignature(address, signature);
      }
      setLoadingStep("uploading");
      const remoteCid = await fetchVaultCidAuthenticated(address);
      if (remoteCid) {
        try {
          const raw = await fetchFromStorage(remoteCid);
          const remote = JSON.parse(raw) as {updatedAt?: number;};
          const remoteUpdatedAt = remote?.updatedAt ?? 0;
          const lastKnown = await syncStorage.getStoredLastUpdatedAt(address);
          if (remoteUpdatedAt > 0 && remoteUpdatedAt > lastKnown) {
            setSyncError(t("syncAlerts.remoteNewer"));
            setLoading(false);
            setLoadingStep(null);
            setManualSaveInProgress(false);
            return;
          }
        } catch (_) {}
      }
      // The password must open the current remote version before anything is overwritten.
      if (remoteCid && !(await remoteOpensWith(loadFromIpfs, remoteCid, pwd, signature, deriveKeyViaWebView))) {
        setSyncError(t("settings.syncIpfsErrDecrypt"));
        setLoading(false);
        setLoadingStep(null);
        setManualSaveInProgress(false);
        return;
      }
      const result = await saveToIpfs(
        vault,
        pwd,
        signature,
        address,
        (msg) => {
          return Promise.race([
          signWithPassword(msg, pwd),
          new Promise<never>((_, rej) =>
          setTimeout(
            () =>
            rej(new Error(t("syncAlerts.signatureTimeout") || "Signature timeout")),
            60_000
          )
          )]
          );
        },
        deriveKeyViaWebView
      );
      const cid = result.cid;
      if (!(await publishVaultCid(address, cid, await signCidUpdate(cid)))) {
        setSyncError(t("settings.syncIpfsErrGeneric"));
        setLoading(false);
        setLoadingStep(null);
        setManualSaveInProgress(false);
        return;
      }
      await syncStorage.setStoredCid(address, cid);
      await syncStorage.setStoredLastUpdatedAt(address, Date.now());
      setStoredCid(cid);
      setAutosaveStatus("synced");
      Alert.alert(t("common.success"), t("syncAlerts.saveSuccessWebapp"));
    } catch (e) {
      const errMsg = e instanceof PointerWriteRefusedError ? t("keyPassage.readOnly") : toErrorMsg(e);
      setSyncError(errMsg);
      const isSessionDead =
      errMsg.includes("No matching key") ||
      errMsg.includes("session topic") ||
      errMsg.includes("without any listeners") ||
      errMsg.includes("Signature non") ||
      errMsg.includes("Signature not") ||
      errMsg.includes("Record was recently deleted") ||
      errMsg.includes("isValidRequest");
      Alert.alert(t("common.error"), errMsg);
    } finally {
      setManualSaveInProgress(false);
      setLoading(false);
      setLoadingStep(null);
    }
  };



  const handleImportFromPaste = async () => {
    setSyncError(null);
    const content = pasteJson.trim();
    if (!content) {
      setSyncError(t("syncAlerts.pasteJson"));
      return;
    }
    if (content.startsWith("-----BEGIN PGP ") || isVaultKeeperEnvelope(content)) {
      const passphrase = pgpPassphrase.trim();
      if (!passphrase) {
        setSyncError(t("syncAlerts.enterPgpPassphrase"));
        return;
      }
      try {
        let pgpResult;
        try {
          pgpResult = await importFromPgp(content, passphrase);
        } catch (e) {
          if (
          e instanceof Error &&
          e.message.includes(t("import.encryptedExportDetected")))
          {
            const plaintext = await decryptPgpContent(content, passphrase);
            setPendingPgpDecryptedContent(plaintext);
            setPgpVaultKeeperPassword("");
            setPasteJson("");
            setPgpPassphrase("");
            return;
          }
          throw e;
        }


        if (pgpResult.secretKey) {
          // Same question as an encrypted export: this key rejoins the sync of the original vault.
          const rejoin = await confirmRejoinSync();
          if (rejoin) await adoptRestoredKey(pgpResult.secretKey);
        }
        setPendingImportVault(pgpResult.vault);
        setImportPassword("");
        setPasteJson("");
        setPgpPassphrase("");
      } catch (e) {
        setSyncError(toErrorMsg(e));
      }
      return;
    }
    if (isEncryptedExport(content)) {
      setPendingEncryptedJson(content);
      setEncryptedImportPassword("");
      setPasteJson("");
      return;
    }
    try {
      const imported = parseImportToVault(content, t);
      setPendingImportVault(imported);
      setImportPassword("");
      setPasteJson("");
    } catch (e) {
      setSyncError(toErrorMsg(e));
    }
  };

  /**
   * A restored file carries the key of the vault it came from. Joining with that key puts this device
   * back on the original sync, so the user confirms it first, with the warning about a phone that is
   * lost but still unlockable. The sync baseline of the restored address is then zeroed: the next
   * upload reads the remote strictly and merges before publishing (see remoteGuard.remoteNeedsPull),
   * so an old file can never overwrite a vault that moved on after it was exported.
   */
  const adoptRestoredKey = async (secretKey: string): Promise<string> => {
    const owner = await identityFromKey(secretKey);
    const address = owner.address.toLowerCase();
    const { setStoredSecretKey } = await import("../storage/secretKeyStorage");
    await setStoredSecretKey(secretKey);
    await syncStorage.setStoredCid(address, null);
    await syncStorage.setStoredLastUpdatedAt(address, 0);
    return address;
  };

  /**
   * Explicit confirmation before rejoining the original sync, in the current language. Resolves true
   * only when the user picks the rejoin button. Personal node mode adds its own line: the same node
   * has to be reconnected, otherwise the vault comes back without sync.
   */
  const confirmRejoinSync = async (): Promise<boolean> => {
    const { getPersonalNode } = await import("../storage/personalNode");
    const personalNode = await getPersonalNode();
    const body = [t("syncAlerts.rejoinSyncBody"), t("syncAlerts.rejoinSyncWarning")]
      .concat(personalNode ? [t("syncAlerts.rejoinSyncPersonalNode")] : [])
      .join("\n\n");
    return new Promise<boolean>((resolve) => {
      let answered = false;
      Alert.alert(t("syncAlerts.rejoinSyncTitle"), body, [
        {
          text: t("syncAlerts.rejoinSyncKeepLocal"),
          style: "cancel",
          onPress: () => {
            if (!answered) {
              answered = true;
              resolve(false);
            }
          },
        },
        {
          text: t("syncAlerts.rejoinSyncConfirm"),
          onPress: () => {
            if (!answered) {
              answered = true;
              resolve(true);
            }
          },
        },
      ], { cancelable: false });
    });
  };

  const announcePostImportBiometric = useCallback(async () => {
    const notice = await resolvePostImportBiometricNotice(t);
    if (!notice) return;
    if (notice.kind === "setup") {
      Alert.alert(t("postImportReenroll.titleBiometric"), notice.message, [
        { text: t("postImportReenroll.action"), onPress: () => { void openBiometricSettings(); } },
        { text: "OK" }
      ]);
    } else {
      Alert.alert(t("common.success"), notice.message);
    }
  }, [t]);

  const handleOpenEncryptedImport = async () => {
    if (!pendingEncryptedJson) return;
    const pwd = encryptedImportPassword.trim();
    if (!pwd) {
      setSyncError(t("syncAlerts.enterMasterPassword"));
      return;
    }
    const syncErr = null;
    setSyncError(null);
    try {
      const result = await importEncryptedVault(pendingEncryptedJson, pwd);


      // The key of the file is what puts this device back on the original sync: ask before adopting it.
      if (result.secretKey) {
        const rejoin = await confirmRejoinSync();
        if (rejoin) await adoptRestoredKey(result.secretKey);
      }
      // A backup file can open with the backup password instead of the vault password. The vault then
      // has to be sealed with the password that really protects it, never with the one typed here.
      await unlockWithVault(result.vault, result.recoveredPassword ?? pwd, deriveKeyPwdViaWebView, { offerBiometric: true });
      await adoptRecoveryEnvelopeFromImport(pendingEncryptedJson);
      await announcePostImportBiometric();
      setPendingEncryptedJson(null);
      setEncryptedImportPassword("");
      setViewState("list");
    } catch (e) {
      setSyncError(toErrorMsg(e));
    }
  };

  const handleOpenPgpVaultKeeperImport = async () => {
    if (!pendingPgpDecryptedContent) return;
    const pwd = pgpVaultKeeperPassword.trim();
    if (!pwd) {
      setSyncError(t("syncAlerts.enterMasterPassword"));
      return;
    }
    setSyncError(null);
    try {
      const result = await importEncryptedVault(pendingPgpDecryptedContent, pwd);


      // Same question as an encrypted export: this key rejoins the sync of the original vault.
      if (result.secretKey) {
        const rejoin = await confirmRejoinSync();
        if (rejoin) await adoptRestoredKey(result.secretKey);
      }
      // A backup file can open with the backup password instead of the vault password. The vault then
      // has to be sealed with the password that really protects it, never with the one typed here.
      await unlockWithVault(result.vault, result.recoveredPassword ?? pwd, deriveKeyPwdViaWebView, { offerBiometric: true });
      await announcePostImportBiometric();
      setPendingPgpDecryptedContent(null);
      setPgpVaultKeeperPassword("");
      setViewState("list");
    } catch (e) {
      setSyncError(toErrorMsg(e));
    }
  };

  const handleOpenImportedVault = async () => {
    if (!pendingImportVault) return;
    const pwd = importPassword.trim();
    if (!pwd) {
      setSyncError(t("syncAlerts.chooseMasterPassword"));
      return;
    }
    setSyncError(null);
    try {
      await unlockWithVault(pendingImportVault, pwd, deriveKeyPwdViaWebView, { offerBiometric: true });
      await announcePostImportBiometric();
      setPendingImportVault(null);
      setImportPassword("");
      setViewState("list");
    } catch (e) {
      setSyncError(toErrorMsg(e));
    }
  };

  const navigation = useNavigation();
  const goBack = () => navigation.goBack();

  const scrollContent =
  <KeyboardAvoidingView
    style={styles.container}
    behavior={Platform.OS === "ios" ? "padding" : "height"}>
    
      <ScrollView
      style={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={styles.scrollContent}>
      
        {}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("settings.tabAccount")}</Text>
          {address ?
        <View style={s.row}>
              <Text style={[styles.hint, { flex: 1, color: C.text }]}>
                {address.slice(0, 8)}{"…"}{address.slice(-6)}
              </Text>
            </View> :

        <Text style={[styles.hint, { fontStyle: "italic" }]}>
              {t("syncAlerts.enterPassword") || "Entrez votre mot de passe pour dériver votre adresse"}
            </Text>
        }
          {address ? <VaultCidSection cid={storedCid} t={t} /> : null}
        </View>

        {}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("sync.syncSection")}</Text>

          {vault && address &&
        <>
              <View style={[s.row, { paddingVertical: 8 }]}>
                <Text
              style={[
              styles.hint,
              { flex: 1, fontSize: 14, color: C.text, fontWeight: "500" }]
              }>
              
                  {t("sync.autosave")}
                </Text>
                <Switch
              value={autosaveEnabled}
              onValueChange={(v) => setAutosaveEnabled(v)}
              trackColor={{ false: "rgba(255,255,255,0.1)", true: C.accent }}
              thumbColor="#fff" />
            
              </View>
              {autosaveEnabled &&
          <View style={{ marginTop: 8 }}>
                  {autosaveBackupStatus && (
            <Text
              style={[
                styles.hint,
                { color: autosaveBackupStatus === "failed" ? C.destructive : autosaveBackupStatus === "saved" ? "#4ade80" : C.accent }
              ]}>
              {autosaveBackupStatus === "saved"
                ? t("sync.savedBanner")
                : autosaveBackupStatus === "failed"
                  ? t("sync.backupFailed")
                  : t("sync.backupPending")}
            </Text>
          )}
                  {autosaveStatus === "syncing" &&
            <Text style={[styles.hint, { color: C.accent }]}>{t("sync.syncing")}</Text>
            }
                  {autosaveStatus === "error" &&
            <Text style={styles.error}>
                       {autosaveErrorMessage ?
              `${t("sync.syncError")} : ${autosaveErrorMessage}` :
              t("sync.syncError")}
                     </Text>
            }
                </View>
          }
            </>
        }

          {}
          {isLocked ?
        <>
              {pendingPgpDecryptedContent ?
          <>
                  <Text style={styles.hint}>
                    {t("syncAlerts.encryptedExportDetected")}
                  </Text>
                  <TextInput
              style={styles.input}
              placeholder={t("common.masterPassword")}
              placeholderTextColor={C.textMuted}
              value={pgpVaultKeeperPassword}
              onChangeText={setPgpVaultKeeperPassword}
              secureTextEntry
              autoCapitalize="none" />
            
                  <TouchableOpacity
              style={styles.button}
              onPress={handleOpenPgpVaultKeeperImport}>
              
                    <Text style={styles.buttonText}>
                      {t("sync.decryptAndOpen")}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
              style={[
              styles.button,
              styles.buttonSecondary,
              { marginTop: 6 }]
              }
              onPress={() => {
                setPendingPgpDecryptedContent(null);
                setPgpVaultKeeperPassword("");
              }}>
              
                    <Text
                style={[
                styles.buttonText,
                { color: C.textMuted }]
                }>
                
                      {t("common.cancel")}
                    </Text>
                  </TouchableOpacity>
                </> :
          pendingEncryptedJson ?
          <>
                  <Text style={styles.hint}>
                    {t("syncAlerts.encryptedExportDetected")}
                  </Text>
                  <TextInput
              style={styles.input}
              placeholder={t("common.masterPassword")}
              placeholderTextColor={C.textMuted}
              value={encryptedImportPassword}
              onChangeText={setEncryptedImportPassword}
              secureTextEntry
              autoCapitalize="none" />
            
                  <TouchableOpacity
              style={styles.button}
              onPress={handleOpenEncryptedImport}>
              
                    <Text style={styles.buttonText}>
                      {t("sync.decryptAndOpen")}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
              style={[
              styles.button,
              styles.buttonSecondary,
              { marginTop: 6 }]
              }
              onPress={() => {
                setPendingEncryptedJson(null);
                setEncryptedImportPassword("");
              }}>
              
                    <Text
                style={[
                styles.buttonText,
                { color: C.textMuted }]
                }>
                
                      {t("common.cancel")}
                    </Text>
                  </TouchableOpacity>
                </> :
          pendingImportVault ?
          <>
                  <Text style={styles.hint}>
                    {t("syncAlerts.entriesCountChoosePassword").replace(
                "{count}",
                String(pendingImportVault.entries.length)
              )}
                  </Text>
                  <TextInput
              style={styles.input}
              placeholder={t("common.masterPassword")}
              placeholderTextColor={C.textMuted}
              value={importPassword}
              onChangeText={setImportPassword}
              secureTextEntry
              autoCapitalize="none" />
            
                  <TouchableOpacity
              style={styles.button}
              onPress={handleOpenImportedVault}>
              
                    <Text style={styles.buttonText}>
                      {t("sync.openVault")}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
              style={[
              styles.button,
              styles.buttonSecondary,
              { marginTop: 6 }]
              }
              onPress={() => {
                setPendingImportVault(null);
                setImportPassword("");
              }}>
              
                    <Text
                style={[
                styles.buttonText,
                { color: C.textMuted }]
                }>
                
                      {t("common.cancel")}
                    </Text>
                  </TouchableOpacity>
                </> :

          <>
                  <TextInput
              style={styles.input}
              placeholder={t("common.masterPassword")}
              placeholderTextColor={C.textMuted}
              value={syncPassword}
              onChangeText={setSyncPassword}
              secureTextEntry
              autoCapitalize="none"
              editable={!loading} />
            
                  <TouchableOpacity
              style={[
              styles.button,
              styles.buttonSecondary,
              { marginBottom: 8 }]
              }
              onPress={handleSyncFromApi}
              disabled={loading}>
              
                    {loading ?
              <ActivityIndicator color={C.accent} /> :

              <Text
                style={[
                styles.buttonText,
                { color: C.textMuted }]
                }>
                
                        {t("sync.synchronize")}
                      </Text>
              }
                  </TouchableOpacity>
                  <TouchableOpacity
              style={styles.button}
              onPress={handleLoadFromIpfs}
              disabled={loading}>
              
                    {loading ?
              <ActivityIndicator color="#fff" /> :

              <Text style={styles.buttonText}>
                        {t("sync.loadFromIpfs")}
                      </Text>
              }
                  </TouchableOpacity>
                  {loading &&
            <Text
              style={[
              styles.hint,
              { marginTop: 8, color: C.text, textAlign: "center" }]
              }>
              
                      {loadingStep === "signing" ?
              t("sync.waitingSignature") :
              t("sync.downloading")}
                    </Text>
            }

                  <View style={[s.row, { marginTop: 24, justifyContent: "center" }]}>
                    <TouchableOpacity
                onPress={() =>
                setShowImportSection((v) => !v)
                }>
                
                      <Text style={s.link}>
                        {showImportSection ?
                  t("sync.hideImport") :
                  t("sync.importJson")}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {showImportSection &&
            <View style={{ marginTop: 20 }}>
                      <Text
                style={[
                styles.sectionTitle,
                { color: C.text, marginBottom: 8 }]
                }>
                
                        {t("productGuide.importBlockTitle")}
                      </Text>
                      <Text
                style={[
                styles.hint,
                {
                  fontSize: 12,
                  lineHeight: 18,
                  marginBottom: 8
                }]
                }>
                
                        {t("productGuide.importBlockBody")}
                      </Text>
                      <TextInput
                style={[
                styles.input,
                {
                  minHeight: 100,
                  textAlignVertical: "top",
                  paddingTop: 12
                }]
                }
                placeholder={t("sync.pasteJson")}
                placeholderTextColor={C.textMuted}
                value={pasteJson}
                onChangeText={setPasteJson}
                multiline
                autoCapitalize="none"
                editable={!loading} />
              
                      {pasteJson.
              trim().
              startsWith("-----BEGIN PGP ") ||
              isVaultKeeperEnvelope(pasteJson) ?
              <TextInput
                style={[styles.input, { marginTop: 8 }]}
                placeholder={t(
                  "syncAlerts.enterPgpPassphrase"
                )}
                placeholderTextColor={C.textMuted}
                value={pgpPassphrase}
                onChangeText={setPgpPassphrase}
                secureTextEntry
                autoCapitalize="none"
                editable={!loading} /> :

              null}
                      <TouchableOpacity
                style={styles.button}
                onPress={handleImportFromPaste}
                disabled={loading}>
                
                        <Text style={styles.buttonText}>
                          {t("common.import")}
                        </Text>
                      </TouchableOpacity>
                    </View>
            }
                </>
          }
            </> :

        <>
              {!masterPassword ?
          <Text style={[styles.hint, { marginBottom: 12, color: C.text }]}>
                  {biometricEnabled ?
            t("syncAlerts.faceIdOrPasswordBelow") :
            t("common.masterPassword")}
                </Text> :
          null}
              {!masterPassword ?
          <TextInput
            style={styles.input}
            placeholder={t("common.masterPassword")}
            placeholderTextColor={C.textMuted}
            value={syncPassword}
            onChangeText={setSyncPassword}
            secureTextEntry
            autoCapitalize="none"
            editable={!loading} /> :

          null}
              <TouchableOpacity
            style={[
            styles.button,
            styles.buttonSecondary,
            { marginBottom: 8 }]
            }
            onPress={handleSyncFromApi}
            disabled={loading}>
            
                {loading ?
            <ActivityIndicator color={C.accent} /> :

            <Text
              style={[
              styles.buttonText,
              { color: C.textMuted }]
              }>
              
                    {t("sync.synchronize")}
                  </Text>
            }
              </TouchableOpacity>
              <TouchableOpacity
            style={styles.button}
            onPress={handleSaveToIpfs}
            disabled={loading}>
            
                {loading ?
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center"
              }}>
              
                    <ActivityIndicator
                color="#fff"
                size="small"
                style={{ marginRight: 8 }} />
              
                    <Text style={styles.buttonText}>
                      {loadingStep === "signing" &&
                t("sync.waitingSignature")}
                      {loadingStep === "deriving" &&
                t("sync.deriving")}
                      {loadingStep === "uploading" &&
                t("sync.uploading")}
                      {loadingStep === "publishing" &&
                t("sync.publishing")}
                      {(loadingStep === "loading" || !loadingStep) &&
                t("sync.inProgress")}
                    </Text>
                  </View> :

            <Text style={styles.buttonText}>
                    {t("sync.saveToIpfs")}
                  </Text>
            }
              </TouchableOpacity>
            </>
        }
        </View>

        {vault && hasDeviceKey ?
      <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t("keyJoin.createTitle")}</Text>
            <Text style={styles.hint}>{t("keyJoin.createIntro")}</Text>
            {joinCodeShown ?
            <Text selectable style={styles.joinCodeText}>{joinCodeShown}</Text> : null}
            {joinCodeError ?
            <Text style={styles.error}>{joinCodeError}</Text> : null}
            <TouchableOpacity
              style={styles.button}
              onPress={handleCreateJoinCode}
              disabled={joinCodeBusy}>
              {joinCodeBusy ?
              <ActivityIndicator color="#fff" size="small" /> :
              <Text style={styles.buttonText}>{t("keyJoin.createButton")}</Text>
              }
            </TouchableOpacity>
          </View>
        : null}
        {vault &&
      <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t("fragmented.title")}</Text>
            <Text style={styles.hint}>{t("fragmented.setupDesc")}</Text>
            <TouchableOpacity
          style={[styles.button, styles.buttonSecondary]}
          onPress={() => {
            setViewState(isPremium ? "fragmented-setup" : "premium");
          }}>
          
              <Text style={[styles.buttonText, { color: C.text }]}>{t("common.configure")}</Text>
            </TouchableOpacity>
          </View>
      }


        <View style={styles.section}>
          <Text style={styles.sectionTitle}>IPFS Gateway</Text>
          <Text style={styles.hint}>{t("settings.ipfsGatewayHint")}</Text>
          <TextInput
          style={styles.input}
          defaultValue="https://ipfs.io"
          onChangeText={(text) => {
            AsyncStorage.setItem("vaultkeeper_ipfs_gateway", text.trim());
          }}
          placeholder="https://ipfs.io"
          placeholderTextColor={C.textMuted}
          autoCapitalize="none" />
        
        </View>

        {vault && <ExportSection />}

        {syncError ?
      <View style={{ marginTop: 24 }}>
            <Text style={styles.error}>{syncError}</Text>
          </View> :
      null}
      </ScrollView>
    </KeyboardAvoidingView>;


  if (embedded) {
    return <View style={styles.container}>{scrollContent}</View>;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={goBack}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}>
          
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4
            }}>
            
            <IconChevronLeft size={22} color={C.accent} />
            <Text style={styles.backButtonText}>{t("common.back")}</Text>
          </View>
        </TouchableOpacity>
        <Text style={styles.title}>{t("sync.syncSection")}</Text>
      </View>
      {scrollContent}
    </SafeAreaView>);

}

const SyncMainStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 12,
    minHeight: 56,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...(Platform.OS === "ios" ? shadows.header : { elevation: 4 })
  },
  backButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12
  },
  backButtonText: { color: C.accent, fontSize: 17, fontWeight: "600" },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
    marginLeft: 0,
    flex: 1,
    textAlign: "center",
    marginRight: 44
  },
  content: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 120 },
  section: {
    marginBottom: 32,
    backgroundColor: C.surface,
    borderRadius: R.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border
  },
  joinCodeText: {
    fontSize: 24,
    fontWeight: "700",
    color: C.text,
    textAlign: "center",
    letterSpacing: 1.5,
    marginVertical: 12
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: C.textMuted,
    marginBottom: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5
  },
  input: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: C.text,
    marginBottom: 12
  },
  button: {
    backgroundColor: C.accent,
    paddingVertical: 14,
    borderRadius: R.md,
    alignItems: "center",
    marginTop: 8,
    ...(Platform.OS === "ios" ? shadows.primaryBtn : { elevation: 4 })
  },
  buttonSecondary: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: C.border
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  hint: { fontSize: 13, color: C.textMuted, marginTop: 6, lineHeight: 18 },
  error: {
    color: C.destructive,
    fontSize: 13,
    textAlign: "center",
    backgroundColor: "rgba(224,74,74,0.1)",
    padding: 12,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: "rgba(224,74,74,0.2)"
  }
});

const SyncStyles = () => StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  link: { color: C.accent, fontSize: 14, fontWeight: "600" }
});