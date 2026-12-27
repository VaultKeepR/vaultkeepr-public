"use client";

import type { LocalAccount } from "viem";
import { createContext, useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import {
  buildRecoveryEnvelope,
  bytesToHex,
  createEmptyVault,
  decryptFromPair,
  deriveKeyFromPasswordArgon2,
  derivePairSecret,
  hexToBytes,
  parsePairPayload,
  parseVault,
  readRecoverySecret as readCoreRecoverySecret,
  serializeVault,
  threeWayMerge,
  type PairKeypair,
  type Vault,
  type VaultPayload
} from "@vaultkeepr/core";
import { initialVaultState, vaultReducer } from "./state";
import { createMemoryVaultStore, type BackupStatus, type StoredPrfCredential, type StoredVaultBlob, type VaultStore } from "./store";
import { createIndexedDbVaultStore } from "./storeIndexedDb";
import { SessionKeyGuard, sessionGuardOptionsFromSettings } from "./session";
import { effectiveSettings, loadSettings, SETTINGS_CHANGED_EVENT, SETTINGS_STORAGE_KEY } from "../../app/vault/screens/settingsStore";
import { createVaultWithPassword, importVaultFromPair, reEncryptVault, unlockVaultWithPassword } from "./cryptoOrchestration";
import { createJoinCode as prepareJoinCode, receiveJoinCode, type JoinCodeCreateFailure } from "./keyJoin";
import { AccountJoinError, restoreAccountVault, type JoinRestoreFailure } from "./accountJoin";
import { derivePrfKey, derivePrfKeyForCredential, detectPrfDeviceKey, enrollPrfCredential, getPrfSalt } from "./prf";
import { decryptPasswordFromPrf, encryptPasswordForPrf } from "./prfCrypto";
import { buildSyncPayload, decryptSyncPayload } from "./syncPayload";
import { downloadRemoteVault, fetchRemoteVaultCid, publishVaultSync } from "./syncClient";
import { resolveLocalIdentity, resolvePairedIdentity, signSyncMessage, type SyncIdentity } from "./syncIdentity";
import { deriveWebLocalIdentityAccount, deriveWebLocalIdentityAccountFromSecretKey } from "./webLocalIdentity";

export type SyncStatus = "idle" | "syncing" | "synced" | "error" | "offline";

export interface SyncState {
  status: SyncStatus;
  syncedAt: number | null;
  error: string | null;
}

export interface WalletSignedAuth {
  wallet: string;
  signature: string;
  message: string;
}

/** Generating a code needs an unlocked vault whose encrypted sync is confirmed. */
export type JoinCodeOutcome =
  | { ok: true; code: string }
  | { ok: false; reason: "locked" | "no_account_key" | "sync_failed" | "payload_unverified" | JoinCodeCreateFailure };

/** Joining with a code: the code is read once, then the account vault is restored and unlocked. */
export type JoinOutcome =
  | { ok: true }
  | { ok: false; reason: "invalid_code" | "not_found" | "already_joined" | JoinRestoreFailure | "failed" };

const VERIFY_RETRY_DELAYS_MS = [300, 1000];
const SYNC_WAIT_TIMEOUT_MS = 60_000;
const OWNER_RESOLVE_TIMEOUT_MS = 30_000;

async function waitForPromiseSettled(promise: Promise<unknown>, timeoutMs: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise.then(() => true, () => true),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      })
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Read-back verification is mandatory. Transient storage/gateway lag is retried a bounded number of
 * times; the final payload is still opened with the code key before any code can be issued.
 */
async function verifyWithRetry(verify: () => Promise<void>, shouldStop?: () => boolean): Promise<void> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= VERIFY_RETRY_DELAYS_MS.length; attempt += 1) {
    if (shouldStop?.()) return;
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, VERIFY_RETRY_DELAYS_MS[attempt - 1]));
    }
    try {
      await verify();
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("sync-payload-verify-failed");
}

export interface VaultContextValue {
  state: ReturnType<typeof vaultReducer>;
  masterKey: Uint8Array | null;
  storeKind: "memory" | "indexeddb";
  syncState: SyncState;
  backupStatus: BackupStatus | null;
  createWithPassword(password: string): Promise<void>;
  createWithPrf(credentialId: string): Promise<void>;
  startPairing(): void;
  cancelPairing(): void;
  consumePairResult(keypair: PairKeypair, encryptedJson: string, sourcePublicKeyHex: string): Promise<void>;
  consumePairMergeResult(mergedVault: Vault, keypair: PairKeypair, encryptedJson: string, sourcePublicKeyHex: string): Promise<boolean>;
  unlockWithPassword(password: string): Promise<void>;
  unlockWithPrf(): Promise<void>;
  enrollPasswordPasskey(): Promise<void>;
  passkeyUnlock: boolean;
  kdfMode: "password" | "prf";
  backupPasswordSet: boolean;
  requiresBackupPassword: boolean;
  setBackupPassword(password: string): Promise<void>;
  removeBackupPassword(): Promise<void>;
  verifyBackupPassword(password: string): Promise<boolean>;
  unlockWithBackupPassword(password: string): Promise<void>;
  getSyncIdentityAccount(): LocalAccount | null;
  getSessionRevision(): number;
  prfCredentials: StoredPrfCredential[];
  removePrfCredential(credentialId: string): Promise<void>;
  walletAddress: string | null;
  signWalletAuth(): Promise<WalletSignedAuth | null>;
  lock(): void;
  saveVault(next: Vault): Promise<void>;
  syncNow(): Promise<void>;
  createJoinCode(): Promise<JoinCodeOutcome>;
  joinWithCode(input: string, password: string): Promise<JoinOutcome>;
  remoteCid: string | null;
}

export const VaultContext = createContext<VaultContextValue | null>(null);

interface SyncOwnerSource {
  pairWalletAddress: string | null;
  pairSecretKey: string | null;
  kdfSaltHex: string | null;
  secretKey: string | null;
}

export function VaultProvider({ children, storeKind = "indexeddb" }: { children: ReactNode; storeKind?: "memory" | "indexeddb" }) {
  const [state, dispatch] = useReducer(vaultReducer, undefined, initialVaultState);
  const [syncState, setSyncState] = useState<SyncState>({ status: "idle", syncedAt: null, error: null });
  const [backupStatus, setBackupStatusState] = useState<BackupStatus | null>(null);
  const [remoteCid, setRemoteCid] = useState<string | null>(null);
  const [passkeyUnlock, setPasskeyUnlock] = useState(false);
  const [kdfMode, setKdfMode] = useState<"password" | "prf">("password");
  const [backupPasswordSet, setBackupPasswordSet] = useState(false);
  const [requiresBackupPassword, setRequiresBackupPassword] = useState(false);
  const backupEnvelopeRef = useRef<string | null>(null);
  const requiresBackupPasswordRef = useRef(false);
  const [prfCredentials, setPrfCredentials] = useState<StoredPrfCredential[]>([]);
  const prfCredentialsRef = useRef<StoredPrfCredential[]>([]);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const storeRef = useRef<VaultStore | null>(null);
  const guardRef = useRef<SessionKeyGuard | null>(null);
  const masterKeyRef = useRef<Uint8Array | null>(null);
  const vaultRef = useRef<Vault | null>(null);
  const payloadRef = useRef<VaultPayload | null>(null);
  const kdfModeRef = useRef<"password" | "prf">("password");
  const kdfSaltHexRef = useRef<string | null>(null);
  const pairWalletAddressRef = useRef<string | null>(null);
  const pairSecretKeyRef = useRef<string | null>(null);
  const prfCredentialIdRef = useRef<string | null>(null);
  const prfSaltHexRef = useRef<string | null>(null);
  const prfBlobRef = useRef<StoredVaultBlob["prfBlob"]>(null);
  const storedBlobRef = useRef<StoredVaultBlob | null>(null);
  const sessionSecretRef = useRef<string | null>(null);
  const syncOwnerRef = useRef<SyncIdentity | null>(null);
  const sessionRevision = useRef(0);
  const getSessionRevision = useCallback(() => sessionRevision.current, []);
  const setSyncOwner = useCallback((owner: SyncIdentity | null) => {
    if (syncOwnerRef.current !== owner) sessionRevision.current++;
    syncOwnerRef.current = owner;
  }, []);
  const syncWalletAddressRef = useRef<string | null>(null);
  const syncBaseVaultRef = useRef<Vault | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncInFlightRef = useRef(false);
  const syncInFlightPromiseRef = useRef<Promise<boolean> | null>(null);
  const syncOwnerResolveRef = useRef<Promise<void> | null>(null);
  const syncFailureRef = useRef<string | null>(null);
  const syncGenerationRef = useRef(0);
  const syncKeyVerifiedRef = useRef<string | null>(null);
  const suppressAutoSyncRef = useRef(false);
  const syncFnRef = useRef<(force: boolean) => Promise<unknown>>(async () => {});

  if (!storeRef.current) {
    storeRef.current = storeKind === "memory" ? createMemoryVaultStore() : createIndexedDbVaultStore();
  }
  if (!guardRef.current) {
    guardRef.current = new SessionKeyGuard();
  }

  const lock = useCallback(() => {
    syncGenerationRef.current += 1;
    guardRef.current?.lock();
    masterKeyRef.current = null;
    vaultRef.current = null;
    payloadRef.current = null;
    sessionSecretRef.current = null;
    setSyncOwner(null);
    setWalletAddress(null);
    syncBaseVaultRef.current = null;
    syncKeyVerifiedRef.current = null;
    syncFailureRef.current = null;
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    dispatch({ type: "LOCKED" });
  }, [setSyncOwner]);

  useEffect(() => {
    const guard = guardRef.current!;
    const unsub = guard.onLock(lock);
    const applySessionSettings = () => {
      const effective = effectiveSettings(loadSettings());
      guard.configure(sessionGuardOptionsFromSettings(effective));
      if (effective.panicMode && document.visibilityState === "hidden" && guard.isUnlocked()) {
        guard.lock();
      }
    };
    applySessionSettings();
    const onSettingsChanged = () => applySessionSettings();
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === SETTINGS_STORAGE_KEY) applySessionSettings();
    };
    window.addEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);
    window.addEventListener("storage", onStorage);
    const registerActivity = () => guard.registerActivity();
    const onVisible = () => {
      if (document.visibilityState === "hidden") guard.markHidden();
      else {
        guard.markVisible();
        guard.registerActivity();
      }
    };
    const onUnload = () => guard.lock();
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("pointerdown", registerActivity, { passive: true });
    document.addEventListener("keydown", registerActivity, { passive: true });
    (window as Window & { vkLock?: () => void }).vkLock = lock;
    window.addEventListener("beforeunload", onUnload);
    return () => {
      unsub();
      window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("pointerdown", registerActivity);
      document.removeEventListener("keydown", registerActivity);
      window.removeEventListener("beforeunload", onUnload);
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      sessionRevision.current++;
      guard.dispose();
    };
  }, [lock]);

  const persist = useCallback(async (next: Vault, payload: VaultPayload) => {
    vaultRef.current = next;
    payloadRef.current = payload;
    const blob: StoredVaultBlob = {
      payloadJson: JSON.stringify(payload),
      kdfMode: kdfModeRef.current,
      prfBlob: prfBlobRef.current ?? null,
      prfCredentialId: prfCredentialIdRef.current,
      prfCredentials: prfCredentialsRef.current,
      backupEnvelope: backupEnvelopeRef.current,
      requiresBackupPassword: requiresBackupPasswordRef.current,
      prfSaltHex: prfSaltHexRef.current,
      kdfSaltHex: kdfSaltHexRef.current,
      pairWalletAddress: pairWalletAddressRef.current,
      syncWalletAddress: syncWalletAddressRef.current,
      syncLastUpdatedAt: storedBlobRef.current?.syncLastUpdatedAt ?? null,
      syncBaseJson: storedBlobRef.current?.syncBaseJson ?? null,
      pairSecretKey: pairSecretKeyRef.current,
      createdAt: storedBlobRef.current?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      cloudCid: storedBlobRef.current?.cloudCid ?? null,
      backupStatus: storedBlobRef.current?.backupStatus ?? null,
      backupError: storedBlobRef.current?.backupError ?? null,
      backupStatusAt: storedBlobRef.current?.backupStatusAt ?? null
    };
    storedBlobRef.current = blob;
    await storeRef.current!.put(blob);
  }, []);

  const persistBackupStatus = useCallback(async (status: BackupStatus, error: string | null = null) => {
    setBackupStatusState(status);
    const blob = storedBlobRef.current;
    if (!blob) return;
    const next: StoredVaultBlob = {
      ...blob,
      backupStatus: status,
      backupError: status === "failed" ? error : null,
      backupStatusAt: Date.now()
    };
    storedBlobRef.current = next;
    try {
      await storeRef.current!.put(next);
    } catch {
      // A status write must never prevent the vault itself from being saved.
    }
  }, []);

  const persistSyncMeta = useCallback(async (syncBaseJson: string, syncLastUpdatedAt: number) => {
    const blob = storedBlobRef.current;
    if (!blob) return;
    const next: StoredVaultBlob = {
      ...blob,
      syncBaseJson,
      syncLastUpdatedAt,
      syncWalletAddress: syncWalletAddressRef.current,
      updatedAt: Date.now()
    };
    storedBlobRef.current = next;
    await storeRef.current!.put(next);
  }, []);

  const persistPrfBlob = useCallback(async (prfBlob: NonNullable<StoredVaultBlob["prfBlob"]>) => {
    prfBlobRef.current = prfBlob;
    const blob = storedBlobRef.current;
    if (!blob) return;
    const next: StoredVaultBlob = {
      ...blob,
      prfBlob,
      prfCredentials: prfCredentialsRef.current,
      backupEnvelope: backupEnvelopeRef.current,
      requiresBackupPassword: requiresBackupPasswordRef.current,
      updatedAt: Date.now()
    };
    storedBlobRef.current = next;
    await storeRef.current!.put(next);
  }, []);

  const clearBackupEnvelope = useCallback(() => {
    backupEnvelopeRef.current = null;
    setBackupPasswordSet(false);
  }, []);

  const scheduleAutoSync = useCallback(() => {
    if (suppressAutoSyncRef.current) {
      suppressAutoSyncRef.current = false;
      return;
    }
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      syncTimerRef.current = null;
      void syncFnRef.current(false);
    }, 2500);
  }, []);

  const saveVault = useCallback(async (next: Vault, expectedGeneration?: number) => {
    const payload = reEncryptVault(next, masterKeyRef.current!, payloadRef.current!);
    vaultRef.current = next;
    await persist(next, payload);
    if (expectedGeneration !== undefined && syncGenerationRef.current !== expectedGeneration) return;
    await persistBackupStatus("pending", null);
    dispatch({ type: "VAULT_SAVED", vault: next });
    scheduleAutoSync();
  }, [persist, persistBackupStatus, scheduleAutoSync]);

  const performSync = useCallback((force: boolean): Promise<boolean> => {
    const vault = vaultRef.current;
    const secret = sessionSecretRef.current;
    const owner = syncOwnerRef.current;
    if (!vault || !secret || !owner || !masterKeyRef.current) return Promise.resolve(false);
    if (syncInFlightRef.current) return Promise.resolve(false);
    syncInFlightRef.current = true;
    syncFailureRef.current = null;
    const generation = syncGenerationRef.current;
    const isStale = () => syncGenerationRef.current !== generation;
    setSyncState((prev) => ({ ...prev, status: "syncing" }));
    const run = (async (): Promise<boolean> => {
      try {
        await persistBackupStatus("pending", null);
        const auth = await signSyncMessage(owner);
        if (isStale()) return false;
        const remote = await fetchRemoteVaultCid(owner.address, auth);
        if (isStale()) return false;
        setRemoteCid(remote.cid);
        const lastSync = storedBlobRef.current?.syncLastUpdatedAt ?? null;
        const accountKey = vault.secretKey ?? storedBlobRef.current?.pairSecretKey ?? null;
        const accountKeyVerified = accountKey !== null && syncKeyVerifiedRef.current === accountKey;
        let decrypted: Awaited<ReturnType<typeof decryptSyncPayload>> | null = null;
        if (
          remote.cid &&
          (force ||
            !accountKeyVerified ||
            remote.updatedAt == null ||
            remote.updatedAt > (lastSync ?? 0))
        ) {
          const raw = await downloadRemoteVault(remote.cid);
          if (isStale()) return false;
          // Never overwrite a remote payload that this device could not open first. The
          // account key candidate repairs legacy payloads sealed with the session secret.
          try {
            decrypted = await decryptSyncPayload(secret, raw, accountKey, auth.signature);
          } catch {
            if (isStale()) return false;
            throw new Error("sync-remote-payload-unreadable");
          }
          if (isStale()) return false;
        }
        const publishVerified = async (target: Vault, targetJson: string): Promise<boolean> => {
          const built = await buildSyncPayload(secret, target, accountKey);
          if (isStale()) return false;
          // The payload must open with the key carried by the join code before it is written.
          if (accountKey) {
            try {
              await decryptSyncPayload(accountKey, built.payloadStr);
            } catch {
              throw new Error("sync-payload-key-mismatch");
            }
          }
          const published = await publishVaultSync(built.payloadStr, owner.address, auth);
          if (isStale()) return false;
          // Read the published payload back (and open it with the account key when one exists).
          // A failed read-back never records sync success or a new sync base.
          try {
            await verifyWithRetry(
              async () => {
                const readBack = await downloadRemoteVault(published.cid);
                if (isStale()) return;
                if (accountKey) await decryptSyncPayload(accountKey, readBack);
                else await decryptSyncPayload(secret, readBack, null, auth.signature);
              },
              isStale
            );
          } catch {
            throw new Error("sync-payload-verify-failed");
          }
          if (isStale()) return false;
          setRemoteCid(published.cid);
          syncBaseVaultRef.current = target;
          if (accountKey) syncKeyVerifiedRef.current = accountKey;
          await persistSyncMeta(targetJson, published.updatedAt ?? built.updatedAt);
          if (isStale()) return false;
          await persistBackupStatus("saved", null);
          setSyncState({ status: "synced", syncedAt: Date.now(), error: null });
          return true;
        };
        if (decrypted) {
          const localNow = vaultRef.current ?? vault;
          const merged = threeWayMerge(syncBaseVaultRef.current, localNow, decrypted.vault);
          const mergedJson = serializeVault(merged);
          if (mergedJson !== serializeVault(localNow)) {
            suppressAutoSyncRef.current = true;
            try {
              await saveVault(merged, generation);
            } finally {
              suppressAutoSyncRef.current = false;
            }
            if (isStale()) return false;
          }
          const target = vaultRef.current ?? merged;
          const targetJson = serializeVault(target);
          const resealedUnderAccountKey = accountKey !== null && decrypted.openedWith !== "secretKey";
          const baseJson = storedBlobRef.current?.syncBaseJson ?? null;
          if (accountKey && !resealedUnderAccountKey && targetJson === mergedJson && targetJson === baseJson) {
            syncBaseVaultRef.current = merged;
            syncKeyVerifiedRef.current = accountKey;
            const stamp = decrypted.updatedAt || remote.updatedAt || storedBlobRef.current?.syncLastUpdatedAt || Date.now();
            if ((storedBlobRef.current?.syncLastUpdatedAt ?? null) !== stamp) {
              await persistSyncMeta(targetJson, stamp);
            }
            if (isStale()) return false;
            await persistBackupStatus("saved", null);
            setSyncState({ status: "synced", syncedAt: Date.now(), error: null });
            return true;
          }
          return await publishVerified(target, targetJson);
        }
        const localNow = vaultRef.current ?? vault;
        const localJson = serializeVault(localNow);
        if (remote.cid && localJson === (storedBlobRef.current?.syncBaseJson ?? null)) {
          if (accountKey) syncKeyVerifiedRef.current = accountKey;
          await persistBackupStatus("saved", null);
          setSyncState((prev) => ({ ...prev, status: "synced", error: null }));
          return true;
        }
        return await publishVerified(localNow, localJson);
      } catch (e) {
        if (isStale()) return false;
        const message = e instanceof Error ? e.message : "sync-failed";
        syncFailureRef.current = message;
        const offline = e instanceof TypeError && /fetch/i.test(message);
        await persistBackupStatus("failed", message);
        setSyncState({ status: offline ? "offline" : "error", syncedAt: null, error: message });
        return false;
      } finally {
        syncInFlightRef.current = false;
        syncInFlightPromiseRef.current = null;
      }
    })();
    syncInFlightPromiseRef.current = run;
    return run;
  }, [saveVault, persistSyncMeta, persistBackupStatus]);

  useEffect(() => {
    syncFnRef.current = performSync;
  }, [performSync]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const blob = await storeRef.current!.get();
      if (cancelled) return;
      if (blob) {
        const requiresBackup = blob.requiresBackupPassword ?? (blob.kdfMode === "prf" || Boolean(blob.prfBlob));
        const normalized: StoredVaultBlob = {
          ...blob,
          prfBlob: blob.prfBlob ?? null,
          prfCredentials: blob.prfCredentials ?? [],
          backupEnvelope: blob.backupEnvelope ?? null,
          requiresBackupPassword: requiresBackup,
          syncWalletAddress: blob.syncWalletAddress ?? null,
          syncLastUpdatedAt: blob.syncLastUpdatedAt ?? null,
          syncBaseJson: blob.syncBaseJson ?? null,
          pairSecretKey: blob.pairSecretKey ?? null,
          backupStatus: blob.backupStatus ?? null,
          backupError: blob.backupError ?? null,
          backupStatusAt: blob.backupStatusAt ?? null
        };
        storedBlobRef.current = normalized;
        setBackupStatusState(normalized.backupStatus ?? null);
        if (normalized.backupStatus === "saved") {
          setSyncState({ status: "synced", syncedAt: normalized.backupStatusAt ?? null, error: null });
        } else if (normalized.backupStatus === "pending") {
          setSyncState({ status: "syncing", syncedAt: null, error: null });
        } else if (normalized.backupStatus === "failed") {
          setSyncState({ status: "error", syncedAt: null, error: normalized.backupError ?? "sync-failed" });
        }
        kdfModeRef.current = normalized.kdfMode;
        setKdfMode(normalized.kdfMode);
        prfCredentialIdRef.current = normalized.prfCredentialId;
        prfSaltHexRef.current = normalized.prfSaltHex;
        prfBlobRef.current = normalized.prfBlob;
        backupEnvelopeRef.current = normalized.backupEnvelope ?? null;
        setBackupPasswordSet(Boolean(backupEnvelopeRef.current));
        requiresBackupPasswordRef.current = requiresBackup;
        setRequiresBackupPassword(requiresBackup);
        prfCredentialsRef.current = normalized.prfCredentials ?? [];
        setPrfCredentials(prfCredentialsRef.current);
        kdfSaltHexRef.current = normalized.kdfSaltHex;
        pairWalletAddressRef.current = normalized.pairWalletAddress;
        pairSecretKeyRef.current = normalized.pairSecretKey;
        setPasskeyUnlock(normalized.kdfMode === "prf" || Boolean(normalized.prfBlob));
        payloadRef.current = JSON.parse(normalized.payloadJson) as VaultPayload;
        if (normalized.syncBaseJson) {
          try {
            syncBaseVaultRef.current = parseVault(normalized.syncBaseJson);
          } catch {
            syncBaseVaultRef.current = null;
          }
        }
        dispatch({ type: "BOOT_DONE", hasVault: true });
      } else {
        dispatch({ type: "BOOT_DONE", hasVault: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const resolveSyncOwner = useCallback((secret: string, source: SyncOwnerSource, isStale?: () => boolean): Promise<void> => {
    const run = (async () => {
      if (isStale?.()) return;
      setSyncOwner(null);
      syncWalletAddressRef.current = null;
      try {
        if (source.pairWalletAddress) {
          const identity = await resolvePairedIdentity(secret, source.pairSecretKey, source.pairWalletAddress);
          if (isStale?.()) return;
          if (identity.source === "local") {
            setSyncState({ status: "error", syncedAt: null, error: "sync-identity-mismatch" });
            return;
          }
          setSyncOwner(identity);
          syncWalletAddressRef.current = identity.address;
          setWalletAddress(identity.address);
          return;
        }
        if (source.secretKey) {
          const account = await deriveWebLocalIdentityAccountFromSecretKey(source.secretKey);
          if (isStale?.()) return;
          setSyncOwner({ account, address: account.address, source: "local" });
          syncWalletAddressRef.current = account.address;
          setWalletAddress(account.address);
          return;
        }
        if (!source.kdfSaltHex) return;
        const ownerKeyHex = bytesToHex(deriveKeyFromPasswordArgon2(secret, hexToBytes(source.kdfSaltHex)));
        if (isStale?.()) return;
        const identity = resolveLocalIdentity(ownerKeyHex);
        setSyncOwner(identity);
        syncWalletAddressRef.current = identity.address;
        setWalletAddress(identity.address);
      } catch (e) {
        setSyncState({ status: "error", syncedAt: null, error: e instanceof Error ? e.message : "sync-identity-invalid" });
      }
    })();
    let tracked: Promise<void> | null = null;
    tracked = run.finally(() => {
      if (tracked && syncOwnerResolveRef.current === tracked) syncOwnerResolveRef.current = null;
    });
    syncOwnerResolveRef.current = tracked;
    return tracked;
  }, [setSyncOwner]);

  const createWithPassword = useCallback(async (password: string) => {
    try {
      const result = await createVaultWithPassword(password);
      masterKeyRef.current = result.masterKey;
      vaultRef.current = result.vault;
      payloadRef.current = JSON.parse(result.payloadJson) as VaultPayload;
      kdfModeRef.current = "password";
      setKdfMode("password");
      kdfSaltHexRef.current = result.kdfSaltHex;
      pairWalletAddressRef.current = null;
      prfBlobRef.current = null;
      setPasskeyUnlock(false);
      clearBackupEnvelope();
      requiresBackupPasswordRef.current = false;
      setRequiresBackupPassword(false);
      sessionSecretRef.current = password;
      await resolveSyncOwner(password, { pairWalletAddress: null, pairSecretKey: null, kdfSaltHex: result.kdfSaltHex, secretKey: result.vault.secretKey ?? null });
      guardRef.current!.setKey(result.masterKey);
      await persist(result.vault, payloadRef.current);
      await persistBackupStatus("pending", null);
      dispatch({ type: "VAULT_CREATED", vault: result.vault });
    } catch (e) {
      dispatch({ type: "ERROR", error: e instanceof Error ? e.message : "create-failed" });
    }
  }, [clearBackupEnvelope, persist, persistBackupStatus, resolveSyncOwner]);

  const createWithPrf = useCallback(async (credentialId: string) => {
    try {
      const prfKey = await derivePrfKey();
      const prfHex = bytesToHex(prfKey);
      const result = await createVaultWithPassword(prfHex);
      masterKeyRef.current = result.masterKey;
      vaultRef.current = result.vault;
      payloadRef.current = JSON.parse(result.payloadJson) as VaultPayload;
      kdfModeRef.current = "prf";
      setKdfMode("prf");
      prfCredentialIdRef.current = credentialId;
      prfSaltHexRef.current = bytesToHex(getPrfSalt());
      prfBlobRef.current = null;
      setPasskeyUnlock(true);
      clearBackupEnvelope();
      requiresBackupPasswordRef.current = true;
      setRequiresBackupPassword(true);
      kdfSaltHexRef.current = result.kdfSaltHex;
      pairWalletAddressRef.current = null;
      sessionSecretRef.current = prfHex;
      await resolveSyncOwner(prfHex, { pairWalletAddress: null, pairSecretKey: null, kdfSaltHex: result.kdfSaltHex, secretKey: result.vault.secretKey ?? null });
      guardRef.current!.setKey(result.masterKey);
      await persist(result.vault, payloadRef.current);
      await persistBackupStatus("pending", null);
      dispatch({ type: "VAULT_CREATED", vault: result.vault });
    } catch (e) {
      dispatch({ type: "ERROR", error: e instanceof Error ? e.message : "prf-create-failed" });
    }
  }, [clearBackupEnvelope, persist, persistBackupStatus, resolveSyncOwner]);

  const startPairing = useCallback(() => {
    dispatch({ type: "START_PAIRING" });
  }, []);

  const cancelPairing = useCallback(() => {
    dispatch({ type: "PAIRING_CANCELLED" });
  }, []);

  const consumePairResult = useCallback(async (keypair: PairKeypair, encryptedPayload: string, sourcePublicKeyHex: string) => {
    try {
      const pairSecret = derivePairSecret(keypair.privateKey, sourcePublicKeyHex);
      const pairPayload = parsePairPayload(decryptFromPair(encryptedPayload, pairSecret));
      const imported = await importVaultFromPair(keypair, encryptedPayload, sourcePublicKeyHex);
      masterKeyRef.current = imported.masterKey;
      vaultRef.current = imported.vault;
      payloadRef.current = JSON.parse(imported.payloadJson) as VaultPayload;
      kdfModeRef.current = "password";
      setKdfMode("password");
      kdfSaltHexRef.current = imported.kdfSaltHex;
      pairWalletAddressRef.current = imported.pairWalletAddress;
      pairSecretKeyRef.current = pairPayload.secretKey ?? null;
      prfBlobRef.current = null;
      setPasskeyUnlock(false);
      clearBackupEnvelope();
      const needsBackup = pairPayload.authType === "passkey";
      requiresBackupPasswordRef.current = needsBackup;
      setRequiresBackupPassword(needsBackup);
      sessionSecretRef.current = pairPayload.masterPassword;
      await resolveSyncOwner(pairPayload.masterPassword, {
        pairWalletAddress: imported.pairWalletAddress,
        pairSecretKey: pairSecretKeyRef.current,
        kdfSaltHex: imported.kdfSaltHex,
        secretKey: imported.vault.secretKey ?? null
      });
      guardRef.current!.setKey(imported.masterKey);
      await persist(imported.vault, payloadRef.current);
      await persistBackupStatus("pending", null);
      dispatch({ type: "VAULT_IMPORTED", vault: imported.vault });
      void performSync(true);
    } catch (e) {
      dispatch({ type: "ERROR", error: e instanceof Error ? e.message : "pair-import-failed" });
    }
  }, [clearBackupEnvelope, persist, persistBackupStatus, resolveSyncOwner, performSync]);

  const consumePairMergeResult = useCallback(async (mergedVault: Vault, keypair: PairKeypair, encryptedPayload: string, sourcePublicKeyHex: string): Promise<boolean> => {
    const pairSecret = derivePairSecret(keypair.privateKey, sourcePublicKeyHex);
    const pairPayload = parsePairPayload(decryptFromPair(encryptedPayload, pairSecret));
    if (!pairPayload.walletAddress && !pairPayload.secretKey) {
      await saveVault(mergedVault);
      return false;
    }
    const imported = await importVaultFromPair(keypair, encryptedPayload, sourcePublicKeyHex, mergedVault);
    masterKeyRef.current = imported.masterKey;
    vaultRef.current = imported.vault;
    payloadRef.current = JSON.parse(imported.payloadJson) as VaultPayload;
    kdfModeRef.current = "password";
    setKdfMode("password");
    kdfSaltHexRef.current = imported.kdfSaltHex;
    pairWalletAddressRef.current = imported.pairWalletAddress;
    pairSecretKeyRef.current = pairPayload.secretKey ?? null;
    prfBlobRef.current = null;
    setPasskeyUnlock(false);
    clearBackupEnvelope();
    const needsBackup = pairPayload.authType === "passkey";
    requiresBackupPasswordRef.current = needsBackup;
    setRequiresBackupPassword(needsBackup);
    sessionSecretRef.current = pairPayload.masterPassword;
    await resolveSyncOwner(pairPayload.masterPassword, {
      pairWalletAddress: imported.pairWalletAddress,
      pairSecretKey: pairSecretKeyRef.current,
      kdfSaltHex: imported.kdfSaltHex,
      secretKey: imported.vault.secretKey ?? null
    });
    guardRef.current!.setKey(imported.masterKey);
    await persist(imported.vault, payloadRef.current);
    await persistBackupStatus("pending", null);
    dispatch({ type: "VAULT_IMPORTED", vault: imported.vault });
    void performSync(true);
    return true;
  }, [clearBackupEnvelope, persist, persistBackupStatus, resolveSyncOwner, saveVault, performSync]);

  const unlockWithSecret = useCallback(async (password: string) => {
    const blob = storedBlobRef.current ?? (await storeRef.current!.get())!;
    const kdfSaltHex = blob.kdfSaltHex;
    if (!kdfSaltHex) throw new Error("kdf-salt-missing");
    const result = await unlockVaultWithPassword(
      payloadRef.current ? JSON.stringify(payloadRef.current) : blob.payloadJson,
      password,
      kdfSaltHex
    );
    masterKeyRef.current = result.masterKey;
    vaultRef.current = result.vault;
    sessionSecretRef.current = password;
    guardRef.current!.setKey(result.masterKey);
    dispatch({ type: "UNLOCKED", vault: result.vault });
    const generation = syncGenerationRef.current;
    const isStale = () => syncGenerationRef.current !== generation;
    void (async () => {
      await resolveSyncOwner(password, {
        pairWalletAddress: blob.pairWalletAddress,
        pairSecretKey: blob.pairSecretKey,
        kdfSaltHex: blob.kdfSaltHex,
        secretKey: vaultRef.current?.secretKey ?? blob.pairSecretKey ?? null
      }, isStale);
      if (isStale()) return;
      await performSync(false);
    })();
  }, [performSync, resolveSyncOwner]);

  const unlockWithPassword = useCallback(async (password: string) => {
    try {
      await unlockWithSecret(password);
    } catch (e) {
      dispatch({ type: "ERROR", error: e instanceof Error ? e.message : "unlock-failed" });
    }
  }, [unlockWithSecret]);

  const unlockWithPrf = useCallback(async () => {
    try {
      const blob = storedBlobRef.current ?? (await storeRef.current!.get())!;
      const kdfSaltHex = blob.kdfSaltHex;
      if (!kdfSaltHex) throw new Error("kdf-salt-missing");
      let secret: string;
      if (blob.prfBlob) {
        const prfKey = await derivePrfKeyForCredential(blob.prfBlob.credentialId);
        secret = await decryptPasswordFromPrf(blob.prfBlob.blob, bytesToHex(prfKey), blob.prfBlob.credentialId);
      } else {
        const prfKey = await derivePrfKey();
        secret = bytesToHex(prfKey);
      }
      const result = await unlockVaultWithPassword(blob.payloadJson, secret, kdfSaltHex);
      masterKeyRef.current = result.masterKey;
      vaultRef.current = result.vault;
      sessionSecretRef.current = secret;
      guardRef.current!.setKey(result.masterKey);
      dispatch({ type: "UNLOCKED", vault: result.vault });
      const generation = syncGenerationRef.current;
      const isStale = () => syncGenerationRef.current !== generation;
      void (async () => {
        await resolveSyncOwner(secret, {
          pairWalletAddress: blob.pairWalletAddress,
          pairSecretKey: blob.pairSecretKey,
          kdfSaltHex: blob.kdfSaltHex,
          secretKey: vaultRef.current?.secretKey ?? blob.pairSecretKey ?? null
        }, isStale);
        if (isStale()) return;
        await performSync(false);
      })();
    } catch (e) {
      dispatch({ type: "ERROR", error: e instanceof Error ? e.message : "prf-unlock-failed" });
    }
  }, [performSync, resolveSyncOwner]);

  const persistBackupEnvelope = useCallback(async (envelope: string | null) => {
    backupEnvelopeRef.current = envelope;
    setBackupPasswordSet(Boolean(envelope));
    const blob = storedBlobRef.current;
    if (!blob) return;
    const next: StoredVaultBlob = {
      ...blob,
      backupEnvelope: envelope,
      updatedAt: Date.now()
    };
    storedBlobRef.current = next;
    await storeRef.current!.put(next);
  }, []);

  const setBackupPassword = useCallback(
    async (password: string) => {
      const backupPwd = password.trim();
      if (backupPwd.length < 12) throw new Error("backupPasswordTooShort");
      const secret = sessionSecretRef.current;
      if (!secret) throw new Error("prf-unavailable");
      const envelope = await buildRecoveryEnvelope(
        secret,
        backupPwd,
        vaultRef.current?.secretKey ?? undefined
      );
      await persistBackupEnvelope(envelope);
    },
    [persistBackupEnvelope]
  );

  const removeBackupPassword = useCallback(async () => {
    await persistBackupEnvelope(null);
  }, [persistBackupEnvelope]);

  const readRecoverySecret = useCallback(
    async (backupPwd: string): Promise<string | null> => {
      const envelope = backupEnvelopeRef.current;
      if (!envelope) return null;
      try {
        const recovered = await readCoreRecoverySecret(envelope, backupPwd.trim());
        return recovered.secret.length > 0 ? recovered.secret : null;
      } catch {
        return null;
      }
    },
    []
  );

  const verifyBackupPassword = useCallback(
    async (password: string): Promise<boolean> => {
      return (await readRecoverySecret(password.trim())) !== null;
    },
    [readRecoverySecret]
  );

  const unlockWithBackupPassword = useCallback(
    async (password: string) => {
      const recoveredSecret = await readRecoverySecret(password.trim());
      if (!recoveredSecret) throw new Error("backupPasswordIncorrect");
      try {
        await unlockWithSecret(recoveredSecret);
      } catch {
        throw new Error("backupPasswordIncorrect");
      }
    },
    [readRecoverySecret, unlockWithSecret]
  );

  const getSyncIdentityAccount = useCallback((): LocalAccount | null => {
    return syncOwnerRef.current?.account ?? null;
  }, []);

  const enrollPasswordPasskey = useCallback(async () => {
    const secret = sessionSecretRef.current;
    if (!secret) throw new Error("prf-unavailable");
    const credentialId = await enrollPrfCredential();
    const prfKey = await derivePrfKeyForCredential(credentialId);
    const blob = await encryptPasswordForPrf(secret, bytesToHex(prfKey), credentialId);
    prfCredentialsRef.current = [
      ...prfCredentialsRef.current.filter((c) => c.credentialId !== credentialId),
      { credentialId, deviceName: detectPrfDeviceKey(), createdAt: new Date().toISOString() }
    ];
    setPrfCredentials(prfCredentialsRef.current);
    await persistPrfBlob({ blob, credentialId });
    setPasskeyUnlock(true);
  }, [persistPrfBlob]);

  const removePrfCredential = useCallback(async (credentialId: string) => {
    const blob = storedBlobRef.current;
    if (!blob) return;
    const isActive = prfBlobRef.current?.credentialId === credentialId;
    if (isActive && blob.kdfMode === "prf") throw new Error("prfDeleteBlocked");
    prfCredentialsRef.current = prfCredentialsRef.current.filter((c) => c.credentialId !== credentialId);
    setPrfCredentials(prfCredentialsRef.current);
    if (isActive) {
      prfBlobRef.current = null;
      prfCredentialIdRef.current = null;
      setPasskeyUnlock(false);
    }
    const next: StoredVaultBlob = {
      ...blob,
      prfBlob: isActive ? null : blob.prfBlob ?? null,
      prfCredentialId: isActive ? null : blob.prfCredentialId,
      prfCredentials: prfCredentialsRef.current,
      updatedAt: Date.now()
    };
    storedBlobRef.current = next;
    await storeRef.current!.put(next);
  }, []);

  const syncNow = useCallback(async (): Promise<void> => {
    await performSync(true);
  }, [performSync]);

  /**
   * Settings: a code for another device, only once the encrypted sync is confirmed. If the sync
   * fails there is no code, so a new device can never read an older vault than this one.
   */
  const createJoinCode = useCallback(async (): Promise<JoinCodeOutcome> => {
    if (!masterKeyRef.current || !vaultRef.current) return { ok: false, reason: "locked" };
    const accountKey = vaultRef.current.secretKey ?? storedBlobRef.current?.pairSecretKey ?? null;
    if (!accountKey) return { ok: false, reason: "no_account_key" };
    let joinerAccount: LocalAccount;
    try {
      joinerAccount = await deriveWebLocalIdentityAccountFromSecretKey(accountKey);
    } catch (e) {
      if (e instanceof Error && e.message === "web-local-identity-invalid-secret-key") {
        return { ok: false, reason: "key_invalid" };
      }
      return { ok: false, reason: "failed" };
    }
    const joinerAddress = joinerAccount.address;
    // Passkey/password unlock resolves the sync owner asynchronously after showing the vault.
    const resolving = syncOwnerResolveRef.current;
    if (resolving && !(await waitForPromiseSettled(resolving, OWNER_RESOLVE_TIMEOUT_MS))) {
      return { ok: false, reason: "sync_failed" };
    }
    if (!masterKeyRef.current || !vaultRef.current) return { ok: false, reason: "locked" };
    if ((vaultRef.current.secretKey ?? storedBlobRef.current?.pairSecretKey ?? null) !== accountKey) {
      return { ok: false, reason: "sync_failed" };
    }
    // Cancel a scheduled auto-sync and wait for any sync already in flight before forcing ours.
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const inFlight = syncInFlightPromiseRef.current;
    if (inFlight && !(await waitForPromiseSettled(inFlight, SYNC_WAIT_TIMEOUT_MS))) {
      return { ok: false, reason: "sync_failed" };
    }
    if (!masterKeyRef.current || !vaultRef.current) return { ok: false, reason: "locked" };
    if ((vaultRef.current.secretKey ?? storedBlobRef.current?.pairSecretKey ?? null) !== accountKey) {
      return { ok: false, reason: "sync_failed" };
    }
    const resolvedOwner = syncOwnerRef.current;
    if (!resolvedOwner || resolvedOwner.address.toLowerCase() !== joinerAddress.toLowerCase()) {
      // Paired/PRF account whose legacy sync owner differs from the account key carried by the
      // code. The joiner reads the pointer under the account-key address, so sync and verify there.
      const joinIdentity: SyncIdentity = {
        account: joinerAccount,
        address: joinerAccount.address,
        source: "paired-secretkey"
      };
      setSyncOwner(joinIdentity);
      syncWalletAddressRef.current = joinerAddress;
      setWalletAddress(joinerAddress);
    }
    const owner = syncOwnerRef.current;
    if (!owner || owner.address.toLowerCase() !== joinerAddress.toLowerCase()) {
      return { ok: false, reason: "sync_failed" };
    }
    syncFailureRef.current = null;
    const synced = await performSync(true);
    if (!synced) {
      if (!masterKeyRef.current || !vaultRef.current) return { ok: false, reason: "locked" };
      const failure = syncFailureRef.current;
      const verificationFailure =
        failure === "sync-payload-key-mismatch" ||
        failure === "sync-payload-verify-failed" ||
        failure === "sync-remote-payload-unreadable";
      return { ok: false, reason: verificationFailure ? "payload_unverified" : "sync_failed" };
    }
    const verifiedOwner = syncOwnerRef.current;
    if (!verifiedOwner || verifiedOwner.address.toLowerCase() !== joinerAddress.toLowerCase()) {
      return { ok: false, reason: "sync_failed" };
    }
    let verified = false;
    try {
      // The joiner reads this exact pointer under the address derived from the code, and opens
      // the payload with the code key alone. Refuse the code unless both checks pass.
      const auth = await signSyncMessage(verifiedOwner);
      await verifyWithRetry(
        async () => {
          const remote = await fetchRemoteVaultCid(joinerAddress, auth);
          if (!remote.cid) throw new Error("join-pointer-missing");
          const raw = await downloadRemoteVault(remote.cid);
          await decryptSyncPayload(accountKey, raw);
        },
        () => !masterKeyRef.current || !vaultRef.current
      );
      verified = true;
    } catch {
      verified = false;
    }
    if (!masterKeyRef.current || !vaultRef.current) return { ok: false, reason: "locked" };
    if (!verified) return { ok: false, reason: "payload_unverified" };
    try {
      return { ok: true, code: await prepareJoinCode(accountKey) };
    } catch (e) {
      // The transport exposes a category or HTTP status only: nothing about the code or the key is logged.
      if (e instanceof Error && e.message === "Invalid secret key") {
        return { ok: false, reason: "key_invalid" };
      }
      const reason = (e as { reason?: unknown } | null)?.reason;
      if (
        reason === "key_invalid" ||
        reason === "key_too_large" ||
        reason === "rate_limited" ||
        reason === "unavailable" ||
        reason === "request_rejected" ||
        reason === "network"
      ) {
        return { ok: false, reason };
      }
      return { ok: false, reason: "failed" };
    }
  }, [performSync, setSyncOwner]);

  /**
   * First run (or a fresh browser): the typed code gives the account key, the account's published
   * vault is read and re-sealed under the master password, then the normal unlock and sync run.
   * An account already present here is never replaced.
   */
  const joinWithCode = useCallback(async (input: string, password: string): Promise<JoinOutcome> => {
    const received = await receiveJoinCode(input);
    if (!received.ok) return { ok: false, reason: received.reason };
    const deviceKey = vaultRef.current?.secretKey ?? storedBlobRef.current?.pairSecretKey ?? null;
    if (deviceKey && deviceKey.toLowerCase() === received.secretKey.toLowerCase()) {
      return { ok: false, reason: "already_joined" };
    }
    try {
      const restored = await restoreAccountVault(received.secretKey, password, deviceKey);
      masterKeyRef.current = restored.masterKey;
      vaultRef.current = restored.vault;
      payloadRef.current = JSON.parse(restored.payloadJson) as VaultPayload;
      kdfModeRef.current = "password";
      setKdfMode("password");
      kdfSaltHexRef.current = restored.kdfSaltHex;
      pairWalletAddressRef.current = null;
      pairSecretKeyRef.current = restored.secretKey;
      prfBlobRef.current = null;
      setPasskeyUnlock(false);
      clearBackupEnvelope();
      requiresBackupPasswordRef.current = false;
      setRequiresBackupPassword(false);
      sessionSecretRef.current = password;
      setSyncOwner(restored.identity);
      syncWalletAddressRef.current = restored.identity.address;
      setWalletAddress(restored.identity.address);
      syncBaseVaultRef.current = restored.vault;
      guardRef.current!.setKey(restored.masterKey);
      await persist(restored.vault, payloadRef.current);
      await persistSyncMeta(restored.syncBaseJson, restored.syncLastUpdatedAt);
      dispatch({ type: "VAULT_IMPORTED", vault: restored.vault, source: "join-code" });
      void performSync(true);
      return { ok: true };
    } catch (e) {
      if (e instanceof AccountJoinError) return { ok: false, reason: e.reason };
      return { ok: false, reason: "failed" };
    }
  }, [clearBackupEnvelope, persist, persistSyncMeta, performSync, setSyncOwner]);

  const signWalletAuth = useCallback(async (): Promise<WalletSignedAuth | null> => {
    const identity = syncOwnerRef.current;
    if (!identity) return null;
    try {
      const { signature, message } = await signSyncMessage(identity);
      return { wallet: identity.address, signature, message };
    } catch {
      return null;
    }
  }, []);

  const value = useMemo<VaultContextValue>(() => ({
    state,
    masterKey: masterKeyRef.current,
    storeKind,
    syncState,
    backupStatus,
    createWithPassword,
    createWithPrf,
    startPairing,
    cancelPairing,
    consumePairResult,
    consumePairMergeResult,
    unlockWithPassword,
    unlockWithPrf,
    enrollPasswordPasskey,
    passkeyUnlock,
    kdfMode,
    backupPasswordSet,
    requiresBackupPassword,
    setBackupPassword,
    removeBackupPassword,
    verifyBackupPassword,
    unlockWithBackupPassword,
    getSyncIdentityAccount,
    getSessionRevision,
    prfCredentials,
    removePrfCredential,
    walletAddress,
    signWalletAuth,
    lock,
    saveVault,
    syncNow,
    createJoinCode,
    joinWithCode,
    remoteCid
  }), [state, storeKind, syncState, backupStatus, remoteCid, passkeyUnlock, kdfMode, backupPasswordSet, requiresBackupPassword, setBackupPassword, removeBackupPassword, verifyBackupPassword, unlockWithBackupPassword, getSyncIdentityAccount, getSessionRevision, walletAddress, signWalletAuth, createWithPassword, createWithPrf, startPairing, cancelPairing, consumePairResult, consumePairMergeResult, unlockWithPassword, unlockWithPrf, enrollPasswordPasskey, lock, saveVault, syncNow, createJoinCode, joinWithCode]);

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}