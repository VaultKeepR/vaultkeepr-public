





import React, { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useVault } from "../context/VaultContext";
import { useWallet } from "../context/WalletContext";
import { useArgon2 } from "./Argon2WebView";
import { useAutosave } from "../context/AutosaveContext";
import {
  encryptVaultPayload,
  uploadVaultWithOwnerProof,
  loadFromIpfs,
  mergeVaults,
  type DeriveKeyFn } from
"./ipfsSync";
import { getIdentitySmartAccount } from "@vaultkeepr/smart-account";
import { scheduleLegacyHeartbeat } from "@vaultkeepr/legacy";
import {
  getCachedVaultSignature,
  setCachedVaultSignature,
  isManualSaveInProgress } from
"./vaultSignatureCache";
import { getStoredUnlockDelegation, setStoredUnlockDelegation } from "./unlockDelegation";
import * as syncStorage from "../storage/syncStorage";
import { fetchVaultCidAuthenticated, fetchVaultCidStrict } from "./cidPointer";
import { ownerProofOrNull } from "./ownerProof";
import { useLocale } from "../context/LocaleContext";
import { fetchFromStorage } from "@vaultkeepr/ipfs";
import { getChecksumAddress } from "@vaultkeepr/core";
import { identityFromKey } from "./keyIdentity";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import { pointerWriteAllowed, getCachedPointerState, PointerWriteRefusedError } from "./passageWriteGuard";
import { getStoredWalletAddress, getSyncFrequency, syncFrequencyIntervalMs } from "../storage/syncStorage";
import { withSyncLock } from "./syncMutex";
import { remoteNeedsPull } from "./remoteGuard";
import { computeSyncSnapshot } from "./syncSnapshot";
import { AUTOSAVE_RETRY_MS, scheduleUploadRetry } from "./autosaveStatus";

import { logger } from "@vaultkeepr/logger";
const DEBOUNCE_MS = 5000;






async function logSyncDiagnostics(context: string, opts?: {address?: string;password?: string;}) {
  try {
    const addr = opts?.address;
    const sk = await getStoredSecretKey();
    const syncData = addr ? await syncStorage.getStoredLastUpdatedAt(addr) : null;
    const cid = addr ? await syncStorage.getStoredCid(addr) : null;

    logger.debug("[IpfsAutosave] ═══ SYNC DIAGNOSTICS ═══");
    logger.debug("[IpfsAutosave] Context:", context);
    logger.debug("[IpfsAutosave] Wallet address:", addr ? addr.slice(0, 10) + "..." : "null");
    logger.debug("[IpfsAutosave] Secret key:", sk ? "set" : "null");
    logger.debug("[IpfsAutosave] CID:", cid ? cid.slice(0, 12) + "..." : "null");
    logger.debug("[IpfsAutosave] lastKnownUpdatedAt:", syncData || 0);
    logger.debug("[IpfsAutosave] ═══ END DIAGNOSTICS ═══");
  } catch (e) {
    logger.warn("[IpfsAutosave] diag logging failed:", e);
  }
}

/** The file is stored, but the pointer publish was refused: the CID is then not kept as synced. */
class PointerPublishRefusedError extends Error {
  constructor() {
    super("PointerPublishRefused");
    this.name = "PointerPublishRefusedError";
    Object.setPrototypeOf(this, PointerPublishRefusedError.prototype);
  }
}

export function IpfsAutosave() {
  const { t } = useLocale();
  const { vault, masterPassword, setVault, persistVault } = useVault();
  const { address, signMessage } = useWallet();
  const { computeArgon2 } = useArgon2();
  const { enabled, setStatus, setErrorMessage, setBackupStatus = async () => {} } = useAutosave();
  const lastAutosavedRef = useRef<string>("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialPullDoneRef = useRef(false);
  const vaultRef = useRef(vault);
  useEffect(() => {vaultRef.current = vault;}, [vault]);
  const getPasswordState = React.useCallback(async () => {
    return masterPassword;
  }, [masterPassword]);
  const enabledRef = useRef(enabled);
  useEffect(() => {enabledRef.current = enabled;}, [enabled]);
  const retryTimerRef = useRef<(() => void) | null>(null);
  const uploadOnceRef = useRef<(() => Promise<void>) | null>(null);

  const deriveKeyFn: DeriveKeyFn = React.useCallback(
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

  const clearRetry = React.useCallback(() => {
    if (retryTimerRef.current) {
      retryTimerRef.current();
      retryTimerRef.current = null;
    }
  }, []);

  const scheduleRetry = React.useCallback(() => {
    if (!enabledRef.current) return;
    clearRetry();
    retryTimerRef.current = scheduleUploadRetry(() => {
      retryTimerRef.current = null;
      void uploadOnceRef.current?.();
    }, AUTOSAVE_RETRY_MS);
  }, [clearRetry]);

  const uploadOnce = React.useCallback(async () => {
    if (!enabledRef.current) return;
    const currentVault = vaultRef.current;
    if (!currentVault) return;
    if (computeSyncSnapshot(currentVault) === lastAutosavedRef.current) return;

    await withSyncLock(async () => {
      if (__DEV__) logger.debug("[IpfsAutosave] starting upload...");

      const currentPw = await getPasswordState();
      if (!currentPw) {
        if (__DEV__) logger.debug("[IpfsAutosave] auth missing, aborting");
        setStatus("idle");
        return;
      }

      let effectiveAddress = address || (await getStoredWalletAddress());
      if (!effectiveAddress && currentPw) {
        try {
          const sk = await getStoredSecretKey();
          const owner = await identityFromKey(sk);
          effectiveAddress = owner.address;
          await syncStorage.setStoredWalletAddress(effectiveAddress);
          if (__DEV__) logger.debug("[IpfsAutosave] derived HW address", effectiveAddress.slice(0, 10));
        } catch (e) {
          if (__DEV__) logger.warn("[IpfsAutosave] HW derivation failed", e);
        }
      }
      if (!effectiveAddress) {
        if (__DEV__) logger.debug("[IpfsAutosave] no wallet address (context or stored or derived), aborting");
        setStatus("idle");
        return;
      }

      // Pointer write guard (keyPassage.ts): a key-less device whose pointer is not active does not upload.
      if (!pointerWriteAllowed({ hasSecretKey: !!(await getStoredSecretKey()), pointer: getCachedPointerState() })) {
        setStatus("idle");
        return;
      }

      try {
        const storedCid = await syncStorage.getStoredCid(effectiveAddress);
        if (storedCid && currentVault.entries.length < 3 && __DEV__) {
          logger.warn("[IpfsAutosave] vault has very few entries, proceeding with caution");
        }
      } catch {}

      const failUpload = (message: string) => {
        setStatus("error");
        setErrorMessage(message);
        void setBackupStatus("failed", message);
        scheduleRetry();
      };

      try {
        setStatus("syncing");

        const signature = getCachedVaultSignature(effectiveAddress) ?? (await getStoredUnlockDelegation(effectiveAddress))?.signature ?? "";

        const pwd = currentPw;
        if (!pwd) {
          if (__DEV__) logger.debug("[IpfsAutosave] no password in memory, skipping autosave");
          setStatus("idle");
          return;
        }

        const addrLower = effectiveAddress.toLowerCase();

        const AsyncStorage = (await import("@react-native-async-storage/async-storage")).default;
        const isPasskey = (await AsyncStorage.getItem("vk-has-passkey")) === "true";
        let passkeyAuth: any = undefined;
        if (isPasskey && pwd) {
          const { getStealthSignerFromPasskey } = await import("../lib/passkeyWallet");
          try {
            const signer = await getStealthSignerFromPasskey(pwd);
            const expectedCid = (await syncStorage.getStoredCid(effectiveAddress)) || effectiveAddress;
            const sig = await signer.signMessage(expectedCid);
            passkeyAuth = { signature: sig, authMode: "passkey-ecdsa", expectedCid };
          } catch (e) {
            if (__DEV__) logger.warn("[IpfsAutosave] passkey hint error:", e);
          }
        }

        if (await ownerProofOrNull(effectiveAddress, "upload")) {
          let vaultToUpload = currentVault;
          // Strict read: a failed read stops this upload. It is not 'no pointer'.
          const remoteCid = await fetchVaultCidStrict(effectiveAddress);
          if (remoteCid) {
            const raw = await fetchFromStorage(remoteCid);
            const remote = JSON.parse(raw) as {updatedAt?: number;};
            const remoteUpdatedAt = remote?.updatedAt ?? 0;
            const lastKnown = await syncStorage.getStoredLastUpdatedAt(effectiveAddress);
            if (remoteNeedsPull(remoteUpdatedAt, lastKnown)) {
              if (__DEV__) logger.debug("[IpfsAutosave] remote plus récent, pull+merge...");
              try {
                const remoteVault = await loadFromIpfs(remoteCid, pwd, signature, undefined, deriveKeyFn);
                const mergeBase = await syncStorage.getMergeBase(effectiveAddress);
                const merged = mergeVaults(currentVault, remoteVault, mergeBase);

                const mergedSnapshot = JSON.stringify({ e: merged.entries.map((e) => e.id).sort(), d: (merged.documents || []).map((d) => d.id).sort(), c: (merged.cloudFiles || []).map((c) => c.id).sort() });
                lastAutosavedRef.current = mergedSnapshot;
                setVault(merged);
                await persistVault(merged);
                await syncStorage.setStoredCid(effectiveAddress, remoteCid);
                await syncStorage.setStoredLastUpdatedAt(effectiveAddress, remoteUpdatedAt);
                await syncStorage.setMergeBase(effectiveAddress, merged);
                const remoteIds = new Set(remoteVault.entries.map((e) => e.id));
                const remoteDocIds = new Set((remoteVault.documents || []).map((d) => d.id));
                const remoteCloudIds = new Set((remoteVault.cloudFiles || []).map((c) => c.id));
                const hasLocalOnly = currentVault.entries.some((e) => !remoteIds.has(e.id)) ||
                (currentVault.documents || []).some((d) => !remoteDocIds.has(d.id)) ||
                (currentVault.cloudFiles || []).some((c) => !remoteCloudIds.has(c.id));
                if (!hasLocalOnly) {
                  if (__DEV__) logger.debug("[IpfsAutosave] pull OK, pas d'entrées locales-only, skip upload");
                  clearRetry();
                  await setBackupStatus("saved", null);
                  setStatus("synced");
                  return;
                }
                if (__DEV__) logger.debug("[IpfsAutosave] pull OK, entrées locales-only détectées, re-upload merge");
                vaultToUpload = merged;
              } catch (pullErr) {
                // A failed merge stops the upload: the local vault must not overwrite a newer remote one.
                logger.warn("[IpfsAutosave] pull échoué, envoi annulé:", pullErr);
                throw pullErr;
              }
            }
          }
          if (__DEV__) logger.debug("[IpfsAutosave] upload vers IPFS...");
          setErrorMessage(null);
          if (__DEV__) logger.debug("[IpfsAutosave] chiffrement payload...");
          const finalPayloadStr = await encryptVaultPayload(vaultToUpload, pwd, signature, deriveKeyFn);

          let uploadCid: string;
          try {
            const result = await uploadVaultWithOwnerProof(finalPayloadStr, effectiveAddress);
            uploadCid = result.cid;
          } catch (uploadErr: any) {
            const errMsg = uploadErr?.message || "";
            if (errMsg.includes("Delegation invalide") || errMsg.includes("403")) {
              if (__DEV__) logger.debug("[IpfsAutosave] delegation rejected, recreating and retrying...");

              try {
                const { clearStoredAutosaveDelegation } = await import("./autosaveDelegation");
                await clearStoredAutosaveDelegation(addrLower);
              } catch {}

              try {
                const sk = await getStoredSecretKey();
                const owner2 = await identityFromKey(sk);
                if (owner2.address.toLowerCase() === addrLower) {
                  const retryResult = await uploadVaultWithOwnerProof(finalPayloadStr, effectiveAddress);
                  uploadCid = retryResult.cid;
                } else {
                  throw uploadErr;
                }
              } catch (retryErr) {
                throw retryErr;
              }
            } else {
              throw uploadErr;
            }
          }

          // The upload no longer moves the pointer: publish it, signed over the CID.
          const cidPointerModule = await import("./cidPointer");
          const pointerPublished = await cidPointerModule.publishVaultCid(effectiveAddress, uploadCid, await cidPointerModule.signCidUpdate(uploadCid));
          if (!pointerPublished) throw new PointerPublishRefusedError();
          lastAutosavedRef.current = computeSyncSnapshot(vaultToUpload);
          await syncStorage.setStoredCid(effectiveAddress, uploadCid);
          const payload = JSON.parse(finalPayloadStr) as {updatedAt?: number;};
          await syncStorage.setStoredLastUpdatedAt(effectiveAddress, payload?.updatedAt ?? Date.now());

          await syncStorage.setMergeBase(effectiveAddress, currentVault);
          clearRetry();
          await setBackupStatus("saved", null);
          setStatus("synced");
          if (__DEV__) logger.debug("[IpfsAutosave] Upload OK, CID:", uploadCid?.slice(0, 20) + "...");

          try {
            const sa = getIdentitySmartAccount();
            if (sa) {
              scheduleLegacyHeartbeat(sa);
            }
          } catch (hbErr) {
            if (__DEV__) logger.warn("[IpfsAutosave] legacy heartbeat schedule failed:", hbErr);
          }
        } else {
          // No readable key: no owner proof, so nothing is sent. The autosave waits for the key.
          if (__DEV__) logger.debug("[IpfsAutosave] no owner proof (no readable key), skip upload");
          setStatus("idle");
        }
      } catch (e) {
        if (e instanceof PointerWriteRefusedError) {
          setStatus("idle");
          return;
        }
        if (e instanceof PointerPublishRefusedError) {
          failUpload(t("settings.syncIpfsErrGeneric"));
          return;
        }
        const msg = e instanceof Error ? e.message : String(e);
        const extra =
        e instanceof Error && e.cause ?
        " | cause: " + (e.cause instanceof Error ? e.cause.message : String(e.cause)) :
        "";
        logger.warn("[IpfsAutosave] Erreur:", msg + extra);
        failUpload(msg);
      }
    }, { label: "upload" });
  }, [address, clearRetry, deriveKeyFn, getPasswordState, persistVault, scheduleRetry, setBackupStatus, setErrorMessage, setStatus, setVault, t]);

  useEffect(() => {
    uploadOnceRef.current = uploadOnce;
  }, [uploadOnce]);

  useEffect(() => {
    return () => {
      clearRetry();
    };
  }, [clearRetry]);

  useEffect(() => {
    if (!enabled || !vaultRef.current) return;

    const pullRemote = async () => {

      await withSyncLock(async () => {
        try {
          const currentPw = await getPasswordState();
          if (!currentPw) return;

          let effectiveAddress = address || (await getStoredWalletAddress());
          if (!effectiveAddress && currentPw) {
            try {
              const sk = await getStoredSecretKey();
              const owner = await identityFromKey(sk);
              effectiveAddress = owner.address;
              await syncStorage.setStoredWalletAddress(effectiveAddress);
            } catch (e) {}
          }
          if (!effectiveAddress) return;

          await logSyncDiagnostics("pre-pull", { address: effectiveAddress, password: currentPw });

          const signature = getCachedVaultSignature(effectiveAddress) ?? (await getStoredUnlockDelegation(effectiveAddress))?.signature ?? "";

          const remoteCid = await fetchVaultCidAuthenticated(effectiveAddress);
          if (!remoteCid) return;

          const lastKnown = await syncStorage.getStoredLastUpdatedAt(effectiveAddress);
          const raw = await fetchFromStorage(remoteCid);
          const payload = JSON.parse(raw) as {updatedAt?: number;};
          const remoteUpdatedAt = payload?.updatedAt ?? 0;
          if (!remoteNeedsPull(remoteUpdatedAt, lastKnown)) return;

          if (__DEV__) logger.debug("[IpfsAutosave] pull: remote newer, merging...");
          const remoteVault = await loadFromIpfs(remoteCid, currentPw, signature, undefined, deriveKeyFn);
          const mergeBase = await syncStorage.getMergeBase(effectiveAddress);
          const currentVault = vaultRef.current;
          if (!currentVault) return;
          const merged = mergeVaults(currentVault, remoteVault, mergeBase);

          setVault(merged);
          await persistVault(merged);
          await syncStorage.setStoredCid(effectiveAddress, remoteCid);
          await syncStorage.setStoredLastUpdatedAt(effectiveAddress, remoteUpdatedAt);
          await syncStorage.setMergeBase(effectiveAddress, merged);

          const docIds = (merged.documents || []).map((d) => d.id).sort();
          const cloudIds = (merged.cloudFiles || []).map((c) => c.id).sort();
          lastAutosavedRef.current = computeSyncSnapshot(merged);
          await setBackupStatus("saved", null);

          if (__DEV__) logger.debug("[IpfsAutosave] pull OK, vault updated from remote");
        } catch (e) {
          logger.warn("[IpfsAutosave] pull failed:", e);
        }
      }, { label: "pull" });
    };

    if (!initialPullDoneRef.current) {
      initialPullDoneRef.current = true;
      pullRemote();
    }

    let intervalId: ReturnType<typeof setInterval> | null = null;
    getSyncFrequency().then((freq) => {
      const intervalMs = syncFrequencyIntervalMs(freq);
      if (intervalMs == null) {
        if (__DEV__) logger.debug("[IpfsAutosave] background pull disabled (", freq, ")");
        return;
      }
      if (__DEV__) logger.debug("[IpfsAutosave] starting pull interval (", freq, "ms)");
      intervalId = setInterval(pullRemote, intervalMs);
    });

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        pullRemote();
        const currentVault = vaultRef.current;
        if (currentVault && computeSyncSnapshot(currentVault) !== lastAutosavedRef.current && !debounceRef.current) {
          void uploadOnceRef.current?.();
        }
      }
    });

    return () => {
      if (intervalId) clearInterval(intervalId);
      appStateSub.remove();
    };

  }, [enabled, address, getPasswordState, deriveKeyFn, setVault, persistVault, setBackupStatus]);

  useEffect(() => {
    if (!enabled) return;

    if (!vault) {
      if (__DEV__) logger.debug("[IpfsAutosave] skip early: no vault");
      return;
    }

    const snapshot = computeSyncSnapshot(vault);
    if (snapshot === lastAutosavedRef.current) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    clearRetry();
    void setBackupStatus("pending", null);

    if (__DEV__) logger.debug("[IpfsAutosave] debounce", DEBOUNCE_MS, "ms");

    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      void uploadOnceRef.current?.();
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [
  vault,
  enabled,
  address,
  deriveKeyFn,
  setVault,
  persistVault,
  getPasswordState,
  setBackupStatus,
  clearRetry]
  );

  return null;
}
