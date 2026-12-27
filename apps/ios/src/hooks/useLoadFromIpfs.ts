import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { logger } from "@vaultkeepr/logger";
import { useVault } from "../context/VaultContext";
import { useWallet } from "../context/WalletContext";
import { useLocale } from "../context/LocaleContext";
import { useArgon2 } from "../sync/Argon2WebView";
import { loadFromIpfs, SIGN_MESSAGE_PREFIX } from "../sync/ipfsSync";
import { fetchVaultCidAuthenticated } from "../sync/cidPointer";
import { fetchFromStorage } from "@vaultkeepr/ipfs";
import {
  getStoredUnlockDelegation,
  setStoredUnlockDelegation,
  clearStoredUnlockDelegation } from
"../sync/unlockDelegation";
import { getChecksumAddress, type Vault } from "@vaultkeepr/core";
import { identityFromKey } from "../sync/keyIdentity";
import * as syncStorage from "../storage/syncStorage";
import * as vaultStorage from "../storage/vaultStorage";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import type { DeriveKeyFn } from "../sync/ipfsSync";
import type { DeriveKeyPasswordFn } from "../storage/vaultStorage";
import { exportCredentialsToAutofill } from "../storage/autofillStorage";
import { openBiometricSettings, resolvePostImportBiometricNotice } from "../lib/postImportBiometric";

function toErrorMsg(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object" && "message" in e && typeof (e as {message: unknown;}).message === "string") {
    return (e as {message: string;}).message;
  }
  return String(e);
}

export function useLoadFromIpfs() {
  const { vault, setVault, unlockWithVault, setViewState } = useVault();
  const { address, setAddress, signMessage, disconnect } = useWallet();
  const { computeArgon2 } = useArgon2();
  const { t } = useLocale();
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<"signing" | "loading" | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      return computeArgon2(combined, salt, { t: 3, m: 65536, p: 4, dkLen: 32 });
    },
    [computeArgon2]
  );

  const deriveKeyPwdViaWebView: DeriveKeyPasswordFn = useCallback(
    async (password, salt) => {
      const pwBytes = new TextEncoder().encode(password);
      return computeArgon2(pwBytes, salt, { t: 3, m: 65536, p: 4, dkLen: 32 });
    },
    [computeArgon2]
  );

  const loadFromIpfsFn = useCallback(
    async (password: string) => {
      const pwd = password.trim();
      if (!pwd) {
        setError("Saisissez votre mot de passe maître.");
        return;
      }


      const secretKey = await getStoredSecretKey();
      const effectiveAddress = address || (await identityFromKey(secretKey)).address;

      const isHiddenWallet = !address;

      setLoading(true);
      setLoadingStep("signing");
      setError(null);
      try {

        let signature: string;
        let signMessage_msg: string | undefined;

        if (isHiddenWallet) {

          const secretKey = await getStoredSecretKey();
          const hw = await identityFromKey(secretKey);
          const addrChecksum = getChecksumAddress(effectiveAddress);
          const msg = `${SIGN_MESSAGE_PREFIX}${addrChecksum}`;
          signature = await hw.signMessage({ message: msg });
          signMessage_msg = msg;
        } else {

          const addrChecksum = getChecksumAddress(effectiveAddress);
          const msg = `${SIGN_MESSAGE_PREFIX}${addrChecksum}`;
          signature = await (await identityFromKey(await getStoredSecretKey())).signMessage({ message: msg });
          signMessage_msg = msg;
        }


        setLoadingStep("loading");
        let cid = await fetchVaultCidAuthenticated(effectiveAddress);
        logger.debug("[useLoadFromIpfs] fetchVaultCidAuthenticated:", cid ? cid.slice(0, 12) + "..." : "null", "addr:", effectiveAddress.slice(0, 10));
        if (!cid) {
          setError("No remote vault found for this wallet. Save from another device first.");
          return;
        }
        await syncStorage.setStoredCid(effectiveAddress, cid);
        let remoteUpdatedAt = Date.now();
        try {
          const raw = await fetchFromStorage(cid);
          const payload = JSON.parse(raw) as {updatedAt?: number;};
          if (payload?.updatedAt) remoteUpdatedAt = payload.updatedAt;
        } catch (_) {}


        const v = await loadFromIpfs(cid, pwd, signature, undefined, deriveKeyViaWebView);

        const isLocked = !vault;
        let biometricNotice: Awaited<ReturnType<typeof resolvePostImportBiometricNotice>> = null;
        if (isLocked) {
          await unlockWithVault(v, pwd, deriveKeyPwdViaWebView, { offerBiometric: true });
          biometricNotice = await resolvePostImportBiometricNotice(t);
        } else {
          setVault(v);
        }
        await syncStorage.setStoredLastUpdatedAt(effectiveAddress, remoteUpdatedAt);
        setViewState("list");
        if (biometricNotice?.kind === "setup") {
          Alert.alert(
            t("postImportReenroll.titleBiometric"),
            `${t("sync.vaultUpdatedFromIpfs")}\n\n${biometricNotice.message}`,
            [
              { text: t("postImportReenroll.action"), onPress: () => { void openBiometricSettings(); } },
              { text: "OK" }
            ]
          );
        } else if (biometricNotice) {
          Alert.alert(t("common.success"), `${t("sync.vaultUpdatedFromIpfs")}\n\n${biometricNotice.message}`);
        } else {
          Alert.alert(t("sync.synced"), t("sync.vaultUpdatedFromIpfs"));
        }


        if (!isLocked) {
          setTimeout(async () => {
            try {
              vaultStorage.clearKeyCache();
              await vaultStorage.saveVault(v, pwd, deriveKeyPwdViaWebView);
              await exportCredentialsToAutofill(v).catch(() => {});
            } catch (e) {
              logger.warn("[useLoadFromIpfs] Background save failed:", e);
            }
          }, 500);
        }
      } catch (e) {
        const errMsg = toErrorMsg(e);
        setError(errMsg);
        if (__DEV__ && e && typeof e === "object" && "cause" in e) {
          logger.warn("[useLoadFromIpfs] cause:", (e as {cause?: unknown;}).cause);
        }
        const isDecryptErr =
        errMsg.includes("Déchiffrement impossible") ||
        errMsg.includes("invalid key") ||
        errMsg.includes("mot de passe ou signature") ||
        errMsg.includes("decrypt");

        if (isDecryptErr) {

          if (effectiveAddress) {
            await clearStoredUnlockDelegation(effectiveAddress);
          }
          Alert.alert(t("common.error"), errMsg);
        } else {
          Alert.alert(t("common.error"), errMsg);
        }
      } finally {
        setLoading(false);
        setLoadingStep(null);
      }
    },
    [
    address,
    vault,
    signMessage,
    unlockWithVault,
    setVault,
    setViewState,
    setAddress,
    disconnect,
    deriveKeyViaWebView,
    deriveKeyPwdViaWebView]

  );

  return {
    loadFromIpfs: loadFromIpfsFn,
    loading,
    loadingStep,
    error,
    setError,
    address,
    connect: async () => null
  };
}