import React, { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocale } from "./LocaleContext";
import { hapticSuccess, hapticWarning, hapticHeavy, hapticError } from "../lib/haptics";
import type { Vault, VaultEntry } from "@vaultkeepr/core";
import {
  addEntry,
  updateEntry,
  removeEntry,
  createEmptyVault,
  exportEncryptedVault,
  importEncryptedVault,
  buildRecoveryEnvelope,
  isBackupPasswordLongEnough,
  isEncryptedExport,
  isWrongPasswordError,
  MIN_BACKUP_PASSWORD_LENGTH,
  getChecksumAddress,
  ENTRY_GROUP_IDS,
  ENTRY_GROUP_LABELS,
  DEFAULT_ENTRY_GROUP,
  type EntryGroupId } from
"@vaultkeepr/core";
import { buildBackupFileContent } from "../lib/backupExport";
import * as vaultStorage from "../storage/vaultStorage";
import { clearStoredPremium } from "../lib/premium";
import { clearCachedVaultSignature } from "../sync/vaultSignatureCache";
import {
  clearKeyCache,
  hasCachedKey,
  isBiometricPrefEnabled,
  setBiometricPrefEnabled,
  setBiometricPassword,
  getBiometricKey,
  getBiometricPassword,
  getBiometricCombined,
  loadVaultWithKey } from
"../storage/vaultStorage";
import type { DeriveKeyPasswordFn } from "../storage/vaultStorage";
import { getStoredPremiumUntil, isPremiumUntilValid } from "../lib/premium";
import { useArgon2 } from "../sync/Argon2WebView";
import { markUnlocked } from "../lib/sessionTtl";
import { getUnlockGate, registerFailedAttempt, registerSuccessfulAttempt } from "../lib/unlockRateLimit";
import { useIdentity, initIdentityFromPassword, clearIdentity, getIdentityOwner, PASSAGE_ENABLED, runPassageWith, type IdentityState, type PassageResult } from "@vaultkeepr/smart-account";
import { getOrCreateSecretKey, getStoredSecretKey, setStoredSecretKey } from "../storage/secretKeyStorage";
import { identityFromKey } from "../sync/keyIdentity";
import { fetchVaultCidAuthenticated } from "../sync/cidPointer";
import { loadFromIpfs, SIGN_MESSAGE_PREFIX, type DeriveKeyFn } from "../sync/ipfsSync";
import { clearPendingKey } from "../storage/pendingKeyStorage";
import { createAppPassageEnv } from "../passage/passageEnv";
import { refreshKeylessPassageState } from "../passage/passageState";
import { setCachedPointerState } from "../sync/passageWriteGuard";
import {
  getBackupRecoveryEnvelope,
  setBackupRecoveryEnvelope,
  hasBackupRecoveryEnvelope,
  clearBackupRecoveryEnvelope } from
"../storage/backupRecoveryStorage";

import { logger } from "@vaultkeepr/logger";
import { markBiometricOfferPending } from "../lib/postCreateBiometricOffer";

// A failed side effect (autofill sync, identity init, biometric store) must leave a trace; the message
// carries the operation name and the error text only, never credential data.
const warnFailure = (what: string) => (err: unknown) => {
  logger.warn(`[VK] ${what} failed:`, (err as Error)?.message ?? String(err));
};
async function exportCredentialsToAutofillLazy(vault: Vault): Promise<void> {
  const { exportCredentialsToAutofill } = await import("../storage/autofillStorage");
  return exportCredentialsToAutofill(vault);
}

async function shareBackupFile(content: string, dialogTitle?: string): Promise<void> {
  const { shareBackupFile: share } = await import("../lib/encryptedBackup");
  return share(content, dialogTitle);
}

async function markBackupNudgePending(): Promise<void> {
  const { markBackupNudgePending: mark } = await import("../lib/encryptedBackup");
  mark();
}

async function clearPendingBackupNudge(): Promise<void> {
  const { clearPendingBackupNudge: clear } = await import("../lib/encryptedBackup");
  return clear();
}

async function clearAutofillCredentialsLazy(): Promise<void> {
  const { clearAutofillCredentials } = await import("../storage/autofillStorage");
  return clearAutofillCredentials();
}

type ViewState = "unlock" | "list" | "detail" | "add" | "edit" | "sync" | "settings" | "premium" | "security" | "generator" | "totp" | "fragmented-setup" | "fragmented-recovery" | "password-health" | "breach-scanner" | "cloud" | "passage";

interface VaultContextValue {
  vault: Vault | null;
  setVault: (v: Vault | null) => void;
  masterPassword: string;
  setMasterPassword: (p: string) => void;
  locked: boolean;
  viewState: ViewState;
  setViewState: (v: ViewState) => void;
  currentGroup: EntryGroupId;
  setCurrentGroup: (g: EntryGroupId) => void;
  customGroupFilter: string;
  setCustomGroupFilter: (v: string) => void;
  customFolders: string[];
  setCustomFolders: (folders: string[]) => void;
  selectedEntry: VaultEntry | null;
  setSelectedEntry: (e: VaultEntry | null) => void;
  selectedEntryId: string | null;
  setSelectedEntryId: (id: string | null) => void;
  entriesByGroup: VaultEntry[];
  groupIds: readonly EntryGroupId[];
  groupLabels: Record<EntryGroupId, string>;
  defaultGroup: EntryGroupId;
  hasStoredVault: boolean;
  setHasStoredVault: (v: boolean) => void;
  error: string | null;
  setError: (e: string | null) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
  unlock: (password: string, deriveKeyFn?: DeriveKeyPasswordFn, opts?: {fromBiometric?: boolean;}) => Promise<void>;
  createVault: (
    password: string,
    deriveKeyFn?: DeriveKeyPasswordFn,
    initialEntries?: VaultEntry[],
    backupPassword?: string,
    biometricOfferKind?: "create" | "import"
  ) => Promise<void>;

  unlockWithVault: (vault: Vault, password: string, deriveKeyFn?: DeriveKeyPasswordFn, opts?: { offerBiometric?: boolean }) => Promise<void>;
  lock: () => void;
  saveVault: () => Promise<void>;
  unlockWithBiometric: () => Promise<void>;
  biometricEnabled: boolean;
  setBiometricEnabled: (enabled: boolean, password?: string) => Promise<void>;

  getMasterPasswordForSync: () => Promise<string | null>;
  refreshBiometricPref: () => Promise<void>;

  setBackupPassword: (password: string) => Promise<void>;
  exportBackupFile: (dialogTitle?: string) => Promise<void>;
  getBackupPasswordStatus: () => Promise<boolean>;
  removeBackupPassword: () => Promise<void>;
  unlockWithBackupPassword: (password: string, deriveKeyFn?: DeriveKeyPasswordFn) => Promise<void>;
  unlockWithDeviceKey: (password: string, deriveKeyFn?: DeriveKeyPasswordFn) => Promise<void>;
  hasDeviceKey: () => Promise<boolean>;

  addOrUpdateEntry: (entry: Omit<VaultEntry, "id"> | VaultEntry) => void;
  deleteEntry: (entry: VaultEntry) => void;
  refreshHasStoredVault: () => Promise<void>;
  requestSyncFromApi: boolean;
  setRequestSyncFromApi: (v: boolean) => void;

  persistVault: (v: Vault) => Promise<void>;
  /** Read-only state of a key-less device (null when keyed or not read yet). */
  passageState: IdentityState | null;
  runKeyPassage: () => Promise<PassageResult>;

  resetApp: () => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault must be used within VaultProvider");
  return ctx;
}

export function VaultProvider({ children }: {children: ReactNode;}) {
  const { t } = useLocale();
  const { computeArgon2 } = useArgon2();
  const deriveKeyViaWV: DeriveKeyPasswordFn = useCallback(
    async (password, salt) => {
      const pwBytes = new TextEncoder().encode(password);
      return computeArgon2(pwBytes, salt, { t: 3, m: 65536, p: 4, dkLen: 32 });
    },
    [computeArgon2]
  );

  // The IPFS payload of a signed identity is sealed with a key derived from the password and
  // the account signature together, a different derivation from the local vault's key.
  const deriveKeyWithSignatureViaWV: DeriveKeyFn = useCallback(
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
      return computeArgon2(combined, salt, { t: 3, m: 65536, p: 4, dkLen: 32 });
    },
    [computeArgon2]
  );

  const [vault, setVault] = useState<Vault | null>(null);
  const [masterPassword, setMasterPassword] = useState("");
  const [locked, setLocked] = useState(true);
  const [viewState, setViewState] = useState<ViewState>("unlock");
  const [currentGroup, setCurrentGroup] = useState<EntryGroupId>(DEFAULT_ENTRY_GROUP);
  const [customGroupFilter, setCustomGroupFilter] = useState("");
  const [customFolders, setCustomFoldersState] = useState<string[]>([]);


  const identity = useIdentity();


  const CUSTOM_FOLDERS_KEY = "vaultKeeperCustomFolders";
  useEffect(() => {
    AsyncStorage.getItem(CUSTOM_FOLDERS_KEY).then((raw) => {
      if (raw) {
        try {setCustomFoldersState(JSON.parse(raw));} catch {}
      }
    });
  }, []);

  // Dead-key cleanup from older builds: nothing reads this Keychain item any more. Best effort,
  // run once at startup; it must never block startup or unlock.
  useEffect(() => {
    void vaultStorage.deleteDeadPasskeyCopy();
  }, []);
  const setCustomFolders = useCallback(async (folders: string[]) => {
    const sorted = [...folders].sort();
    setCustomFoldersState(sorted);
    await AsyncStorage.setItem(CUSTOM_FOLDERS_KEY, JSON.stringify(sorted));
  }, []);
  const [selectedEntry, setSelectedEntry] = useState<VaultEntry | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [hasStoredVault, setHasStoredVault] = useState(false);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [requestSyncFromApi, setRequestSyncFromApi] = useState(false);
  const [passageState, setPassageState] = useState<IdentityState | null>(null);
  // Bumped on every reset (lock, unlock, passage step): a read that started before it is stale.
  const passageGenRef = useRef(0);
  const viewStateRef = useRef<ViewState>("unlock");
  useEffect(() => {viewStateRef.current = viewState;}, [viewState]);
  const cachedBiometricPasswordRef = useRef<string | null>(null);



  const sessionUnlockedRef = useRef(false);

  const entriesByGroup = React.useMemo(() => {
    if (!vault) return [];
    let list = vault.entries.filter((e) => (e.folder || DEFAULT_ENTRY_GROUP) === currentGroup);
    if (currentGroup === "identifiants" && customGroupFilter) {
      list = list.filter((e) => (e.customGroup || "") === customGroupFilter);
    }
    return list;
  }, [vault, currentGroup, customGroupFilter]);

  const refreshBiometricPref = useCallback(async () => {
    const bio = await isBiometricPrefEnabled();
    setBiometricEnabledState(bio);
  }, []);

  const refreshHasStoredVault = useCallback(async () => {
    const [has, bio] = await Promise.all([
    vaultStorage.hasStoredVault(),
    isBiometricPrefEnabled()]
    );
    setHasStoredVault(has);
    setBiometricEnabledState(bio);
  }, []);

  const setBiometricEnabled = useCallback(async (enabled: boolean, password?: string) => {
    await setBiometricPrefEnabled(enabled, password);
    setBiometricEnabledState(enabled);
  }, []);

  const getMasterPasswordForSync = useCallback(async (): Promise<string | null> => {
    if (masterPassword) return masterPassword;
    if (cachedBiometricPasswordRef.current) return cachedBiometricPasswordRef.current;





    if (sessionUnlockedRef.current) return "";
    const pwd = await getBiometricPassword();
    if (pwd) cachedBiometricPasswordRef.current = pwd;
    return pwd;
  }, [masterPassword]);






  const setBackupPassword = useCallback(async (password: string): Promise<void> => {
    const backupPwd = password.trim();
    // A new backup password needs 12 characters. Existing shorter ones keep unlocking: this check
    // only runs when a password is created, never when one is used.
    if (!isBackupPasswordLongEnough(backupPwd)) {
      throw new Error(
        t("backupPassword.tooShort").replace("{count}", String(MIN_BACKUP_PASSWORD_LENGTH))
      );
    }

    const secret = masterPassword || cachedBiometricPasswordRef.current || "";
    if (!secret) {
      throw new Error(t("header.exportUnlockHint"));
    }
    const sk = await getStoredSecretKey();
    const envelope = await buildRecoveryEnvelope(secret, backupPwd, sk || undefined);
    await setBackupRecoveryEnvelope(envelope);
    logger.debug("[VK] backup recovery envelope written");
    hapticSuccess();
  }, [masterPassword, t]);

  const exportBackupFile = useCallback(async (dialogTitle?: string): Promise<void> => {
    const current = vault;
    if (!current) {
      throw new Error(t("header.exportUnlockHint"));
    }
    const secret = masterPassword || cachedBiometricPasswordRef.current || "";
    if (!secret) {
      throw new Error(t("header.exportUnlockHint"));
    }
    const envelope = await getBackupRecoveryEnvelope();
    const sk = await getStoredSecretKey();
    const content = await buildBackupFileContent({
      vault: current,
      vaultPassword: secret,
      secretKey: sk || undefined,
      envelope
    });
    await shareBackupFile(content, dialogTitle);
    await clearPendingBackupNudge();
  }, [vault, masterPassword, t]);

  const getBackupPasswordStatus = useCallback(async (): Promise<boolean> => {
    return hasBackupRecoveryEnvelope();
  }, []);

  const removeBackupPassword = useCallback(async (): Promise<void> => {
    await clearBackupRecoveryEnvelope();
    logger.debug("[VK] backup recovery envelope removed");
    hapticSuccess();
  }, []);

  const clearPassageUi = useCallback(() => {
    passageGenRef.current += 1;
    setPassageState(null);
    setCachedPointerState(null);
  }, []);

  /** The pending key becomes the account key: stored as the committed key, then the identity is refreshed. */
  const activatePassageKey = useCallback(async (secretKey: string, password: string) => {
    await setStoredSecretKey(secretKey);
    await initIdentityFromPassword(password, secretKey);
    clearPassageUi();
  }, [clearPassageUi]);

  /** Key-less device after an unlock: reads its legacy pointer (read only), caches it for the write guard, offers the passage when pending. */
  const checkKeylessPassage = useCallback(async (password: string, offerPassage: boolean) => {
    const owner = getIdentityOwner();
    if (!owner) throw new Error("passage: no identity on this device");
    const gen = passageGenRef.current;
    const env = createAppPassageEnv({ legacyOwner: owner, activate: (sk) => activatePassageKey(sk, password) });
    const state = await refreshKeylessPassageState(env);
    if (gen !== passageGenRef.current) {
      // A lock or another reset happened during the read: the result is stale, the write guard stays unknown.
      setCachedPointerState(null);
      return;
    }
    setPassageState(state);
    if (offerPassage && PASSAGE_ENABLED && state.kind === "pass_to_key" && viewStateRef.current === "list") {
      setViewState("passage");
    }
  }, [activatePassageKey]);

  const unlock = useCallback(async (password: string, deriveKeyFn?: DeriveKeyPasswordFn, opts?: {fromBiometric?: boolean;fromBackupPassword?: boolean;}) => {
    const gate = getUnlockGate();
    if (!gate.allowed) {
      setError(t("unlock.tooManyAttempts").replace("{seconds}", String(Math.max(1, Math.ceil(gate.retryAfterMs / 1000)))));
      return;
    }
    setLoading(true);
    setError(null);
    let decrypted = false;
    try {
      const v = await vaultStorage.loadVault(password, deriveKeyFn ?? deriveKeyViaWV);
      decrypted = true;
      registerSuccessfulAttempt();
      setVault(v);
      setMasterPassword(password);


      cachedBiometricPasswordRef.current = password;
      sessionUnlockedRef.current = true;
      setLocked(false);
      markUnlocked();
      setViewState("list");
      hapticSuccess();




      // Identity first (derived here, no new derivation). A key-less device then reads its pointer.
      clearPassageUi();
      getStoredSecretKey().then(async (sk) => {
        await initIdentityFromPassword(password, sk || undefined);
        if (!sk) await checkKeylessPassage(password, true);
      }).catch(() => clearPassageUi());



      if (!opts?.fromBiometric) {
        const bioEnabled = await isBiometricPrefEnabled();
        if (bioEnabled) {
          setBiometricPrefEnabled(true, password).catch(warnFailure("biometric preference"));
          setBiometricPassword(password).catch(warnFailure("biometric password store"));
        }
      }
      exportCredentialsToAutofillLazy(v).catch(warnFailure("autofill export"));
    } catch (e) {
      // The same field may hold the backup password of a passwordless account: the second
      // path is tried before reporting, unless we already come from it or from biometrics.
      const alreadyRecovering = opts?.fromBiometric === true || opts?.fromBackupPassword === true;
      let backupTried = false;
      if (!alreadyRecovering) {
        backupTried = true;
        const recovered = await unlockWithBackupPassword(password, deriveKeyFn).then(() => true, () => false);
        if (recovered) return;
      } else if (!decrypted) {
        registerFailedAttempt();
      }
      if (!backupTried) hapticWarning();
      // A raw commitment or AEAD failure means the password is simply wrong; anything else
      // (no vault stored, bad format) keeps its own message.
      setError(isWrongPasswordError(e) ? t("unlock.wrongPassword") : e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [t, checkKeylessPassage, clearPassageUi]);







  const unlockWithBackupPassword = useCallback(async (password: string, deriveKeyFn?: DeriveKeyPasswordFn): Promise<void> => {
    const gate = getUnlockGate();
    if (!gate.allowed) {
      const message = t("unlock.tooManyAttempts").replace("{seconds}", String(Math.max(1, Math.ceil(gate.retryAfterMs / 1000))));
      setError(message);
      // Thrown, not returned: the unlock fallback reads a resolved promise as success.
      throw new Error(message);
    }
    setLoading(true);
    setError(null);
    try {
      const backupPwd = password.trim();
      if (!backupPwd) {
        throw new Error(t("vaultContext.importEncryptedPrompt"));
      }
      const envelope = await getBackupRecoveryEnvelope();
      if (!envelope || !isEncryptedExport(envelope)) {
        throw new Error(t("backupPassword.notConfigured"));
      }
      let result;
      try {
        result = await importEncryptedVault(envelope, backupPwd);
      } catch {
        registerFailedAttempt();
        hapticWarning();
        throw new Error(t("backupPassword.incorrect"));
      }
      const recoveryEntry = (result?.vault?.entries || []).find(
        (e) => e?.id === "__recovery__"
      );
      const recoveredSecret = recoveryEntry?.password;
      if (typeof recoveredSecret !== "string" || recoveredSecret.length === 0) {
        throw new Error(t("backupPassword.incorrect"));
      }


      if (result?.secretKey) {
        try {
          await setStoredSecretKey(result.secretKey);
        } catch (e) {
          logger.warn("[VK] backup unlock: secretKey restore failed:", (e as Error)?.message);
        }
      }


      await unlock(recoveredSecret, deriveKeyFn ?? deriveKeyViaWV, { fromBackupPassword: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
      throw e;
    }
  }, [unlock, deriveKeyViaWV, t]);

  const createVault = useCallback(async (
    password: string,
    deriveKeyFn?: DeriveKeyPasswordFn,
    initialEntries?: VaultEntry[],
    backupPassword?: string,
    biometricOfferKind: "create" | "import" = "create"
  ) => {
    const backupPwd = backupPassword?.trim() ?? "";
    // Checked before anything is written: a vault whose only unlock secret is a device key must
    // never be created without the backup password that protects its backup file.
    if (backupPwd && !isBackupPasswordLongEnough(backupPwd)) {
      const message = t("backupPassword.tooShort").replace("{count}", String(MIN_BACKUP_PASSWORD_LENGTH));
      setError(message);
      throw new Error(message);
    }
    setLoading(true);
    setError(null);
    try {

      clearKeyCache();
      clearCachedVaultSignature();
      cachedBiometricPasswordRef.current = null;
      await clearStoredPremium();
      clearAutofillCredentialsLazy().catch(warnFailure("autofill clear"));


      try {
        const { clearStoredUnlockDelegation } = await import("../sync/unlockDelegation");
        const { clearStoredAutosaveDelegation } = await import("../sync/autosaveDelegation");
        const syncStorage = await import("../storage/syncStorage");
        const walletAddr = await syncStorage.getStoredWalletAddress();
        if (walletAddr) {
          await clearStoredUnlockDelegation(walletAddr);
          await clearStoredAutosaveDelegation(walletAddr);
          await syncStorage.setStoredCid(walletAddr, null);
          await syncStorage.setStoredLastUpdatedAt(walletAddr, 0);
        }
        await syncStorage.setStoredWalletAddress(null);


      } catch {}


      const v = await vaultStorage.createAndSaveVault(password, deriveKeyFn ?? deriveKeyViaWV);

      let finalVault = v;
      if (initialEntries?.length) {
        finalVault = { ...v, entries: [...v.entries, ...initialEntries] };
        await vaultStorage.saveVault(finalVault, password, deriveKeyFn ?? deriveKeyViaWV);
      }
      setVault(finalVault);
      setMasterPassword(password);
      sessionUnlockedRef.current = true;
      setLocked(false);
      setHasStoredVault(true);
      markUnlocked();
      setViewState("list");
      hapticSuccess();

      const secretKeyForBackup = await getOrCreateSecretKey().catch(() => null);
      if (backupPwd) {
        try {
          const envelope = await buildRecoveryEnvelope(
            password,
            backupPwd,
            secretKeyForBackup || undefined
          );
          await setBackupRecoveryEnvelope(envelope);
          await clearPendingBackupNudge();
          logger.debug("[VK] backup recovery envelope written at creation");
        } catch (e) {
          // The vault exists and is usable; the user is asked again before the next export.
          markBackupNudgePending();
          warnFailure("backup envelope at creation")(e);
        }
      }
      getOrCreateSecretKey().then((sk) => initIdentityFromPassword(password, sk)).catch(warnFailure("identity init"));
      const bioEnabled = await isBiometricPrefEnabled();
      if (bioEnabled) setBiometricPassword(password).catch(warnFailure("biometric password store"));
      else if (!backupPwd) markBiometricOfferPending(biometricOfferKind);
      exportCredentialsToAutofillLazy(v).catch(warnFailure("autofill export"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const unlockWithVault = useCallback(async (v: Vault, password: string, deriveKeyFn?: DeriveKeyPasswordFn, opts?: { offerBiometric?: boolean }) => {
    setLoading(true);
    setError(null);
    try {
      await vaultStorage.saveVault(v, password, deriveKeyFn ?? deriveKeyViaWV);
      setVault(v);
      setMasterPassword(password);
      cachedBiometricPasswordRef.current = password;
      sessionUnlockedRef.current = true;
      setLocked(false);
      setHasStoredVault(true);
      markUnlocked();
      setViewState("list");



      getStoredSecretKey().then(async (sk) => {
        await initIdentityFromPassword(password, sk || undefined);
        if (!sk) await checkKeylessPassage(password, false);
      }).catch(() => clearPassageUi());


      const bioEnabled = await isBiometricPrefEnabled();
      if (bioEnabled) {
        try {
          await setBiometricPrefEnabled(true, password);
          setBiometricEnabledState(true);
        } catch (e) {
          logger.warn("[unlockWithVault] Biometric enrollment failed:", e);
        }
      } else if (opts?.offerBiometric) {
        markBiometricOfferPending("import");
      }
      exportCredentialsToAutofillLazy(v).catch(warnFailure("autofill export"));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      setLoading(false);
      throw e;
    }
    setLoading(false);
  }, []);

  const hasDeviceKey = useCallback(async (): Promise<boolean> => {
    try {
      return !!(await getStoredSecretKey());
    } catch {
      return false;
    }
  }, []);

  /**
   * Opens the vault with the account key held by this device and adopts the typed password as
   * the local vault password. The lock screen offers this only after a password was refused:
   * the remote payload must be reachable, and the local copy ends up encrypted under the
   * password the user just typed, which is what the button promises.
   */
  const unlockWithDeviceKey = useCallback(async (password: string, deriveKeyFn?: DeriveKeyPasswordFn): Promise<void> => {
    const pwd = password.trim();
    if (!pwd) throw new Error(t("unlock.enterPassword"));
    setLoading(true);
    setError(null);
    try {
      // identityFromKey throws MissingKeyError when this device holds no account key.
      const identity = await identityFromKey(await getStoredSecretKey());
      const cid = await fetchVaultCidAuthenticated(identity.address);
      if (!cid) throw new Error(t("locked.noVaultFound"));
      const signature = await identity.signMessage({
        message: `${SIGN_MESSAGE_PREFIX}${getChecksumAddress(identity.address)}`
      });
      // loadFromIpfs walks the same key candidates as the extension, the device key among them.
      const remote = await loadFromIpfs(cid, pwd, signature, undefined, deriveKeyWithSignatureViaWV);
      await unlockWithVault(remote, pwd, deriveKeyFn ?? deriveKeyViaWV);
      // The vault is open: clear any counter left by the refused attempts, as a normal unlock does.
      registerSuccessfulAttempt();
    } catch (e) {
      hapticWarning();
      setLoading(false);
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  }, [t, deriveKeyViaWV, deriveKeyWithSignatureViaWV, unlockWithVault]);

  const lock = useCallback(() => {
    logger.warn("[VK] lock() called — stack:", new Error().stack?.split("\n").slice(1, 5).join(" | "));
    hapticHeavy();
    clearPassageUi();

    identity.cleanupOnLock().catch(warnFailure("identity cleanup on lock"));
    setLocked(true);
    setViewState("unlock");
    setVault(null);
    setMasterPassword("");
    setSelectedEntry(null);
    setSelectedEntryId(null);
    cachedBiometricPasswordRef.current = null;
    sessionUnlockedRef.current = false;
    clearKeyCache();
    clearCachedVaultSignature();
    clearAutofillCredentialsLazy().catch(warnFailure("autofill clear"));
  }, [identity, clearPassageUi]);

  const resetApp = useCallback(async () => {
    clearPassageUi();
    await clearPendingKey().catch(warnFailure("pending key clear"));
    await vaultStorage.clearAllVaultData();
    setLocked(true);
    setViewState("unlock");
    setVault(null);
    setMasterPassword("");
    setSelectedEntry(null);
    setSelectedEntryId(null);
    setHasStoredVault(false);
    cachedBiometricPasswordRef.current = null;
    sessionUnlockedRef.current = false;
    clearKeyCache();
    clearCachedVaultSignature();
    clearAutofillCredentialsLazy().catch(warnFailure("autofill clear"));


    await clearStoredPremium();


    try {
      const { clearStoredUnlockDelegation } = await import("../sync/unlockDelegation");
      const { clearStoredAutosaveDelegation } = await import("../sync/autosaveDelegation");
      const syncStorage = await import("../storage/syncStorage");
      const walletAddr = await syncStorage.getStoredWalletAddress();
      if (walletAddr) {
        await clearStoredUnlockDelegation(walletAddr);
        await clearStoredAutosaveDelegation(walletAddr);
        await syncStorage.setStoredCid(walletAddr, null);
        await syncStorage.setStoredLastUpdatedAt(walletAddr, 0);
      }
      await syncStorage.setStoredWalletAddress(null);


      clearIdentity();
    } catch {}
  }, []);

  const unlockWithBiometric = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {

      const bio = await getBiometricCombined();
      if (!bio) {
        setError(t("unlock.biometricKeyUnavailable"));
        return;
      }

      cachedBiometricPasswordRef.current = bio.pwd || "";

      const v = await loadVaultWithKey(bio.key);
      setVault(v);
      setMasterPassword(bio.pwd || "");
      sessionUnlockedRef.current = true;
      setLocked(false);
      markUnlocked();
      setViewState("list");
      hapticSuccess();


      {
        const pwd = bio.pwd ?? "";
        const { getStoredSecretKey } = await import("../storage/secretKeyStorage");
        const sk = await getStoredSecretKey();
        if (sk) {
          initIdentityFromPassword(pwd, sk).catch(warnFailure("identity init"));
        } else if (pwd) {

          initIdentityFromPassword(pwd, undefined).then(() => checkKeylessPassage(pwd, false)).catch(() => clearPassageUi());
        }
      }

      setBiometricEnabledState(true);
      exportCredentialsToAutofillLazy(v).catch(warnFailure("autofill export"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const saveVault = useCallback(async () => {
    if (!vault || !masterPassword && !hasCachedKey()) return;
    setLoading(true);
    setError(null);
    try {
      await vaultStorage.saveVault(vault, masterPassword || "", deriveKeyViaWV);
      exportCredentialsToAutofillLazy(vault).catch(warnFailure("autofill export"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("vaultAlerts.saveError"));
    } finally {
      setLoading(false);
    }
  }, [vault, masterPassword]);

  const persistVault = useCallback(async (v: Vault) => {
    if (!masterPassword && !hasCachedKey()) {
      logger.warn("[persistVault] No master password nor cached key, skipping save");
      return;
    }
    try {
      await vaultStorage.saveVault(v, masterPassword || "", deriveKeyViaWV);
      const premiumUntil = await getStoredPremiumUntil();
      const premium = isPremiumUntilValid(premiumUntil);
      await exportCredentialsToAutofillLazy(v);
    } catch (e) {
      logger.warn("[persistVault] Save failed:", e);
      setError(e instanceof Error ? e.message : t("vaultAlerts.autoSaveError"));
    }
  }, [masterPassword, deriveKeyViaWV, t]);

  const addOrUpdateEntry = useCallback(
    (entry: Omit<VaultEntry, "id"> | VaultEntry) => {
      if (!vault) return;
      let newVault: Vault;
      if ("id" in entry && entry.id) {
        newVault = updateEntry(vault, entry.id, entry);
      } else {
        newVault = addEntry(vault, entry as Omit<VaultEntry, "id">);
      }
      setVault(newVault);
      setViewState("list");
      setSelectedEntryId(null);
      setSelectedEntry(null);
      persistVault(newVault);
    },
    [vault, persistVault]
  );

  const deleteEntry = useCallback(
    (entry: VaultEntry) => {
      if (!vault) return;
      const newVault = removeEntry(vault, entry.id);
      hapticError();
      setVault(newVault);
      setViewState("list");
      setSelectedEntryId(null);
      setSelectedEntry(null);
      persistVault(newVault);
    },
    [vault, persistVault]
  );

  /** After a passage step, the UI and the write guard match the device: keyed, or key-less with the pointer re-read. */
  const syncPassageUi = useCallback(async (password: string) => {
    const keyNow = await getStoredSecretKey();
    if (keyNow) {
      // The key was stored by an activation: the identity is the keyed one, and no pending key is left.
      await initIdentityFromPassword(password, keyNow).catch(warnFailure("identity init"));
      await clearPendingKey().catch(warnFailure("pending key clear"));
      clearPassageUi();
      return;
    }
    await checkKeylessPassage(password, false).catch(() => clearPassageUi());
  }, [checkKeylessPassage, clearPassageUi]);

  /** One-time passage of this key-less device. Off unless PASSAGE_ENABLED; the passage screen calls it on an explicit choice. */
  const runKeyPassage = useCallback(async (): Promise<PassageResult> => {
    if (!PASSAGE_ENABLED) throw new Error("passage: disabled");
    const owner = getIdentityOwner();
    if (!owner || !masterPassword) throw new Error("passage: no identity on this device");
    const env = createAppPassageEnv({ legacyOwner: owner, activate: (sk) => activatePassageKey(sk, masterPassword) });
    let result: PassageResult;
    try {
      result = await runPassageWith(env, !!(await getStoredSecretKey()));
    } catch (e) {
      // A failed step may already have moved the pointer: re-read it, so the guard does not trust a stale "active".
      await syncPassageUi(masterPassword);
      throw e;
    }
    await syncPassageUi(masterPassword);
    return result;
  }, [masterPassword, activatePassageKey, syncPassageUi]);

  const value: VaultContextValue = {
    vault,
    setVault,
    masterPassword,
    setMasterPassword,
    locked,
    viewState,
    setViewState,
    currentGroup,
    setCurrentGroup,
    customGroupFilter,
    setCustomGroupFilter,
    customFolders,
    setCustomFolders,
    selectedEntry,
    setSelectedEntry,
    selectedEntryId,
    setSelectedEntryId,
    entriesByGroup,
    groupIds: ENTRY_GROUP_IDS,
    groupLabels: ENTRY_GROUP_LABELS,
    defaultGroup: DEFAULT_ENTRY_GROUP,
    hasStoredVault,
    setHasStoredVault,
    error,
    setError,
    loading,
    setLoading,
    unlock,
    createVault,
    unlockWithVault,
    lock,
    saveVault,
    unlockWithBiometric,
    biometricEnabled,
    setBiometricEnabled,
    getMasterPasswordForSync,
    refreshBiometricPref,
    setBackupPassword,
    exportBackupFile,
    getBackupPasswordStatus,
    removeBackupPassword,
    unlockWithBackupPassword,
    unlockWithDeviceKey,
    hasDeviceKey,
    addOrUpdateEntry,
    deleteEntry,
    refreshHasStoredVault,
    persistVault,
    requestSyncFromApi,
    setRequestSyncFromApi,
    passageState,
    runKeyPassage,
    resetApp
  };

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}