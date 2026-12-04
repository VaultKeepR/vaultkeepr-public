import { useState, useEffect, useCallback } from "react";
import { logger } from "@vaultkeepr/logger";
import {
  getStoredPremiumUntil,
  setPremiumUntil,
  getStoredPremiumUserId,
  setStoredPremiumUserId,
  isPremiumUntilValid,
  getOrCreateDeviceId,
  getStoredLicenseKey,
  setStoredLicenseKey,
  findAnyStoredLicenseKey,
  STORAGE_KEY,
  LICENSE_KEY,
  DEVICE_ID_KEY } from
"../lib/premium";
import {
  getLicenseStatus,
  activateLicense,
  getPremiumStatus,
  chooseLicence,
  needsIdentityLicence,
  type IdentityLicence,
  type StoredKeyStatus,
  type DeviceInfo } from
"@vaultkeepr/premium";

const PREMIUM_LANDING_URL = "https://vaultkeepr.xyz/premium";

const DEFAULT_PREMIUM_API_ORIGIN = "https://app.vaultkeepr.xyz";
export const PREMIUM_API_URL =
typeof import.meta !== "undefined" &&
(
import.meta as {env?: {VITE_PREMIUM_API_URL?: string;};}).
env?.VITE_PREMIUM_API_URL?.trim() ||
DEFAULT_PREMIUM_API_ORIGIN;

// The .demo premium URL forces the local licence in: load() writes its decision
// back to storage, so a storage-only demo force is blanked on every boot.
const IS_DEMO_PREMIUM = (() => {
  if (process.env.NODE_ENV === "production") return false;
  try {
    return new URLSearchParams(window.location.search).get("demo") === "premium";
  } catch {
    return false;
  }
})();
const DEMO_PREMIUM_UNTIL = () =>
  new Date(Date.now() + 365 * 86400000).toISOString();

export function usePremium(address?: string): {
  isPremium: boolean;
  premiumUntil: string | null;
  loading: boolean;
  premiumUserId: string | null;
  licenseKey: string | null;
  devices: DeviceInfo[];
  licenseTier: string | null;
  setPremiumUserId: (id: string | null) => Promise<void>;
  activateKey: (key: string) => Promise<{ok: boolean;error?: string;}>;
  getUpgradeUrl: () => string;
  refresh: () => Promise<void>;
} {
  const [premiumUntil, setPremiumUntilState] = useState<string | null>(null);
  const [premiumUserId, setPremiumUserIdState] = useState<string | null>(null);
  const [licenseKey, setLicenseKeyState] = useState<string | null>(null);
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [licenseTier, setLicenseTier] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [localUntil, userId, storedKey, deviceId] = await Promise.all([
    getStoredPremiumUntil(address),
    getStoredPremiumUserId(address),
    getStoredLicenseKey(address),
    getOrCreateDeviceId(address)]
    );

    setPremiumUserIdState(userId);
    setLicenseKeyState(storedKey);

    // 1. La clé de cette adresse, jugée par le serveur : sa date mémorisée ne compte pas.
    let candidateKey = storedKey;
    let keyStatus: StoredKeyStatus | null = null;
    if (storedKey && PREMIUM_API_URL) {
      try {
        const res = await getLicenseStatus(PREMIUM_API_URL, storedKey, deviceId);
        keyStatus = res.ok ?
        { ok: true, premiumUntil: res.premiumUntil, tier: res.tier, devices: res.devices } :
        { ok: false, httpStatus: res.httpStatus };
      } catch (e) {
        logger.error("[usePremium] Key status check error:", e);
      }
    } else if (PREMIUM_API_URL) {
      // Pas de clé sur cette adresse : une clé trouvée sous une autre adresse de ce navigateur.
      try {
        const anyKey = await findAnyStoredLicenseKey();
        if (anyKey) {
          logger.debug("[usePremium] Cross-address discovery: found license key under another address");
          const res = await getLicenseStatus(PREMIUM_API_URL, anyKey, deviceId);
          if (res.ok) {
            candidateKey = anyKey;
            keyStatus = { ok: true, premiumUntil: res.premiumUntil, tier: res.tier, devices: res.devices };
          }
        }
      } catch (e) {
        logger.error("[usePremium] Cross-address discovery error:", e);
      }
    }

    // 2. Licence du compte, prouvée à l'instant par le background : seulement si la clé manque, est expirée ou refusée.
    const identityAddress = (userId || address || "").toLowerCase();
    let identity: IdentityLicence = null;
    if (identityAddress && PREMIUM_API_URL && needsIdentityLicence(candidateKey, keyStatus)) {
      try {
        const proof = await new Promise<{ signature: string; message: string } | undefined>((resolve) => {
          chrome.runtime.sendMessage({ type: "OWNER_PROOF", action: "licence", address: identityAddress }, (res: any) => {
            resolve(res?.ok && res.signature && res.message ? { signature: res.signature, message: res.message } : undefined);
          });
        });
        identity = await getPremiumStatus(PREMIUM_API_URL, identityAddress, proof);
      } catch (e) {
        logger.error("[usePremium] Identity licence check error:", e);
      }
    }

    // 3. Décision commune à iOS, Android et l'extension (packages/premium, règle du 2026-10-17).
    const choice = chooseLicence({ storedKey: candidateKey, keyStatus, identity, iapUntil: null, localUntil });
    if (choice.key && choice.key !== storedKey) {
      await setStoredLicenseKey(choice.key, address);
    }
    if (choice.adoptedKey && choice.key) {
      try {
        await activateLicense(PREMIUM_API_URL, choice.key, deviceId, "extension", "Chrome Extension", address);
      } catch (e) {
        logger.warn("[usePremium] device registration after licence switch failed:", e);
      }
    }
    setLicenseKeyState(choice.key);
    setPremiumUntilState(choice.until);
    setLicenseTier(choice.tier);
    setDevices(choice.devices);
    await setPremiumUntil(choice.until ?? "", address);
    if (IS_DEMO_PREMIUM) {
      // Demo screenshots need the premium UI without a real licence; the
      // write-back above blanks the storage key, so force the state here.
      setPremiumUntilState(DEMO_PREMIUM_UNTIL());
      setLicenseTier("ultimate");
    }
    setLoading(false);
  }, [address]);

  useEffect(() => {
    load();
    if (typeof chrome === "undefined" || !chrome?.storage?.onChanged) return;
    const listener = (
    changes: {[key: string]: chrome.storage.StorageChange;},
    areaName: string) =>
    {
      if (areaName !== "local") return;
      if (
      STORAGE_KEY in changes ||
      LICENSE_KEY in changes ||
      DEVICE_ID_KEY in changes)
      {
        load();
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [load]);

  const isPremium = isPremiumUntilValid(premiumUntil);

  const setPremiumUserId = useCallback(
    async (id: string | null) => {
      await setStoredPremiumUserId(id, address);
      setPremiumUserIdState(id);
      load();
    },
    [load, address]
  );

  const activateKey = useCallback(
    async (key: string): Promise<{ok: boolean;error?: string;}> => {
      const deviceId = await getOrCreateDeviceId(address);
      if (!PREMIUM_API_URL) return { ok: false, error: "API non disponible" };

      const res = await activateLicense(
        PREMIUM_API_URL,
        key,
        deviceId,
        "extension",
        "Chrome Extension",
        address
      );
      if (res.ok && res.premiumUntil) {
        await setStoredLicenseKey(key, address);
        await setPremiumUntil(res.premiumUntil, address);
        setLicenseKeyState(key);
        setPremiumUntilState(res.premiumUntil);
        setDevices(res.devices);
        return { ok: true };
      }
      return {
        ok: false,
        error: res.error || "Clé invalide ou limite d'appareils atteinte."
      };
    },
    [address]
  );

  const getUpgradeUrl = useCallback(() => PREMIUM_LANDING_URL, []);

  return {
    isPremium,
    premiumUntil,
    loading,
    premiumUserId,
    licenseKey,
    devices,
    licenseTier,
    setPremiumUserId,
    activateKey,
    getUpgradeUrl,
    refresh: load
  };
}