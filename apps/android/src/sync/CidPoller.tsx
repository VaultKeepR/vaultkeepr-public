import React, { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useVault } from "../context/VaultContext";
import { useWallet } from "../context/WalletContext";
import { useArgon2 } from "./Argon2WebView";
import { useAutosave } from "../context/AutosaveContext";
import { loadFromIpfs, mergeVaults, type DeriveKeyFn } from "./ipfsSync";
import { fetchVaultCidAuthenticated } from "./cidPointer";
import {
  getCachedVaultSignature,
  isManualSaveInProgress } from
"./vaultSignatureCache";
import { getStoredUnlockDelegation } from "./unlockDelegation";
import * as syncStorage from "../storage/syncStorage";
import { getSyncFrequency, syncFrequencyIntervalMs } from "../storage/syncStorage";
import { fetchFromStorage } from "@vaultkeepr/ipfs";
import { identityFromKey } from "./keyIdentity";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import { withSyncLock } from "./syncMutex";

import { logger } from "@vaultkeepr/logger";

export function CidPoller() {
  const { vault, masterPassword, setVault, persistVault } = useVault();
  const { address } = useWallet();
  const { computeArgon2 } = useArgon2();
  const { enabled, setStatus } = useAutosave();
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);


  const vaultRef = useRef(vault);
  const passwordRef = useRef(masterPassword);
  vaultRef.current = vault;
  passwordRef.current = masterPassword;
  const vaultReady = vault != null;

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

  useEffect(() => {
    if (!vaultReady || !enabled) {
      if (__DEV__) logger.debug("[CidPoller] skip: vault=", vaultReady, "enabled=", enabled);
      return;
    }

    const poll = async () => {
      if (isManualSaveInProgress()) return;
      if (AppState.currentState !== "active") return;


      await withSyncLock(async () => {
        try {
          const currentPw = passwordRef.current;
          if (!currentPw) {
            if (__DEV__) logger.debug("[CidPoller] skip: no password available");
            return;
          }



          let effectiveAddress = address || (await syncStorage.getStoredWalletAddress());
          if (!effectiveAddress && currentPw) {
            try {
              const sk = await getStoredSecretKey();
              const hw = await identityFromKey(sk);
              effectiveAddress = hw.address;
              await syncStorage.setStoredWalletAddress(effectiveAddress);
              if (__DEV__) logger.debug("[CidPoller] derived HW address", effectiveAddress.slice(0, 10));
            } catch {}
          }
          if (!effectiveAddress) {
            if (__DEV__) logger.debug("[CidPoller] skip: no address (context or stored)");
            return;
          }
          if (__DEV__) logger.debug("[CidPoller] poll start, address:", effectiveAddress.slice(0, 10) + "...");

          const remoteCid = await fetchVaultCidAuthenticated(effectiveAddress);
          if (__DEV__) logger.debug("[CidPoller] remoteCid:", remoteCid ? remoteCid.slice(0, 12) + "..." : "null");
          if (!remoteCid) return;

          const storedCid = await syncStorage.getStoredCid(effectiveAddress);
          if (__DEV__) logger.debug("[CidPoller] storedCid:", storedCid ? storedCid.slice(0, 12) + "..." : "null");
          if (remoteCid === storedCid) {
            if (__DEV__) logger.debug("[CidPoller] CIDs match, no change");
            return;
          }

          if (__DEV__) logger.debug("[CidPoller] CID changed! Fetching remote metadata...");
          const raw = await fetchFromStorage(remoteCid);
          const remote = JSON.parse(raw) as {updatedAt?: number;};
          const remoteUpdatedAt = remote?.updatedAt ?? 0;
          const lastKnown = await syncStorage.getStoredLastUpdatedAt(effectiveAddress);
          if (__DEV__) logger.debug("[CidPoller] remoteUpdatedAt:", remoteUpdatedAt, "lastKnown:", lastKnown);

          if (remoteUpdatedAt <= lastKnown) {
            if (__DEV__) logger.debug("[CidPoller] remote not newer, updating stored CID only");
            await syncStorage.setStoredCid(effectiveAddress, remoteCid);
            return;
          }



          let signature =
          getCachedVaultSignature(effectiveAddress) ??
          (await getStoredUnlockDelegation(effectiveAddress))?.signature ??
          "";

          if (__DEV__) logger.debug("[CidPoller] remote plus récent, pull+merge... (sig:", signature ? "found" : "empty/V4", ")");
          const remoteVault = await loadFromIpfs(remoteCid, currentPw, signature, undefined, deriveKeyFn);
          if (__DEV__) logger.debug("[CidPoller] remote vault loaded, cloudFiles:", remoteVault?.cloudFiles?.length ?? 0);
          const mergeBase = await syncStorage.getMergeBase(effectiveAddress);
          const merged = mergeVaults(vaultRef.current!, remoteVault, mergeBase);
          if (__DEV__) logger.debug("[CidPoller] merged vault cloudFiles:", merged?.cloudFiles?.length ?? 0);
          setVault(merged);
          await persistVault(merged);
          await syncStorage.setStoredCid(effectiveAddress, remoteCid);
          await syncStorage.setStoredLastUpdatedAt(effectiveAddress, remoteUpdatedAt);
          await syncStorage.setMergeBase(effectiveAddress, merged);
          setStatus("synced");
          if (__DEV__) logger.debug("[CidPoller] pull+merge OK");
        } catch (e) {
          if (__DEV__) logger.warn("[CidPoller] erreur:", e instanceof Error ? e.message : e);
        }
      }, { label: "poll" });
    };



    (async () => {
      const freq = await getSyncFrequency();
      const intervalMs = syncFrequencyIntervalMs(freq);
      if (intervalMs == null) {
        if (__DEV__) logger.debug("[CidPoller] background sync disabled (", freq, ")");
        return;
      }
      if (__DEV__) logger.debug("[CidPoller] starting poll interval (", freq, "min)");
      intervalRef.current = setInterval(poll, intervalMs);
      poll();
    })();

    // Foreground: poll at once, so a change made on another device appears without restarting the app.
    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        if (__DEV__) logger.debug("[CidPoller] app foregrounded, triggering immediate poll");
        getSyncFrequency().then((freq) => {
          if (syncFrequencyIntervalMs(freq) != null) poll();
        });
      }
    });

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      appStateSub.remove();
    };
  }, [vaultReady, address, enabled, deriveKeyFn, setVault, persistVault, setStatus]);

  return null;
}