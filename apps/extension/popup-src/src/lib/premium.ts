



import { logger } from "@vaultkeepr/logger";
export const STORAGE_KEY = "vaultKeeperPremiumUntil";
export const PREMIUM_USER_ID_KEY = "vaultKeeperPremiumUserId";
export const LICENSE_KEY = "vaultKeeperLicenseKey";
export const DEVICE_ID_KEY = "vaultKeeperDeviceId";

function getScopedKey(baseKey: string, address?: string): string {
  if (!address || address.toLowerCase() === "guest") {
    return `${baseKey}_guest`;
  }
  return `${baseKey}_${address.toLowerCase()}`;
}

const _hasChromeLocal = typeof chrome !== "undefined" && !!chrome?.storage?.local;
// Non-extension preview/test fallback. Production always uses chrome.storage.local;
// never mirror license or device data into localStorage.
const memoryFallback = new Map<string, string>();

export function isPremiumUntilValid(until: string | null | undefined): boolean {
  if (!until) return false;
  try {
    return new Date() < new Date(until);
  } catch {
    return false;
  }
}

export async function getOrCreateDeviceId(address?: string): Promise<string> {
  const scopedKey = getScopedKey(DEVICE_ID_KEY, address);
  if (_hasChromeLocal) {
    const data = await chrome.storage.local.get(scopedKey);
    if (data[scopedKey]) return data[scopedKey] as string;


    const globalData = await chrome.storage.local.get(DEVICE_ID_KEY);
    let id = globalData[DEVICE_ID_KEY];
    if (id) {
      await chrome.storage.local.remove(DEVICE_ID_KEY);
    } else {
      id = crypto.randomUUID();
    }

    await chrome.storage.local.set({ [scopedKey]: id });
    return id as string;
  }
  let id = memoryFallback.get(scopedKey);
  if (!id) {
    const legacy = memoryFallback.get(DEVICE_ID_KEY);
    if (legacy) {
      id = legacy;
      memoryFallback.delete(DEVICE_ID_KEY);
    } else {
      id = crypto.randomUUID();
    }
    memoryFallback.set(scopedKey, id);
  }
  return id;
}

export async function getStoredLicenseKey(address?: string): Promise<string | null> {
  const scopedKey = getScopedKey(LICENSE_KEY, address);
  if (_hasChromeLocal) {
    const data = await chrome.storage.local.get(scopedKey);

    chrome.storage.local.remove(LICENSE_KEY);
    return data[scopedKey] as string || null;
  }
  memoryFallback.delete(LICENSE_KEY);
  return memoryFallback.get(scopedKey) ?? null;
}

export async function setStoredLicenseKey(key: string | null, address?: string): Promise<void> {
  const scopedKey = getScopedKey(LICENSE_KEY, address);
  if (_hasChromeLocal) {
    if (key) await chrome.storage.local.set({ [scopedKey]: key });else
    await chrome.storage.local.remove(scopedKey);
  } else {
    if (key) memoryFallback.set(scopedKey, key);else
    memoryFallback.delete(scopedKey);
  }
}

export async function getStoredPremiumUntil(address?: string): Promise<string | null> {
  const scopedKey = getScopedKey(STORAGE_KEY, address);
  if (_hasChromeLocal) {
    const data = await chrome.storage.local.get(scopedKey);
    const v = data[scopedKey];
    return typeof v === "string" ? v : null;
  }
  return memoryFallback.get(scopedKey) ?? null;
}

export async function setPremiumUntil(until: string, address?: string): Promise<void> {
  const scopedKey = getScopedKey(STORAGE_KEY, address);
  if (_hasChromeLocal) {
    await chrome.storage.local.set({ [scopedKey]: until });
  } else {
    memoryFallback.set(scopedKey, until);
  }
}

export async function clearPremium(): Promise<void> {
  if (_hasChromeLocal) {
    await chrome.storage.local.remove([STORAGE_KEY, LICENSE_KEY]);
  } else {
    memoryFallback.delete(STORAGE_KEY);
    memoryFallback.delete(LICENSE_KEY);
  }
}

export async function getStoredPremiumUserId(address?: string): Promise<string | null> {
  const scopedKey = getScopedKey(PREMIUM_USER_ID_KEY, address);
  if (_hasChromeLocal) {
    const data = await chrome.storage.local.get(scopedKey);
    const v = data[scopedKey];
    return typeof v === "string" ? v.trim().toLowerCase() || null : null;
  }
  const v = memoryFallback.get(scopedKey);
  return v ? v.trim().toLowerCase() || null : null;
}

export async function setStoredPremiumUserId(userId: string | null, address?: string): Promise<void> {
  const scopedKey = getScopedKey(PREMIUM_USER_ID_KEY, address);
  if (_hasChromeLocal) {
    if (userId) {
      await chrome.storage.local.set({ [scopedKey]: userId.trim().toLowerCase() });
    } else {
      await chrome.storage.local.remove(scopedKey);
    }
  } else {
    if (userId) {
      memoryFallback.set(scopedKey, userId.trim().toLowerCase());
    } else {
      memoryFallback.delete(scopedKey);
    }
  }
}







export async function findAnyStoredLicenseKey(): Promise<string | null> {
  if (_hasChromeLocal) {
    const all = await chrome.storage.local.get(null);
    for (const [key, value] of Object.entries(all)) {
      if (key.startsWith(LICENSE_KEY + "_") && typeof value === "string" && value.length > 5) {
        return value;
      }
    }

    if (typeof all[LICENSE_KEY] === "string" && (all[LICENSE_KEY] as string).length > 5) {
      return all[LICENSE_KEY] as string;
    }
  }
  return null;
}






export async function migratePremiumToNewAddress(newAddress: string): Promise<boolean> {
  if (!_hasChromeLocal || !newAddress) return false;

  const newScopedLK = getScopedKey(LICENSE_KEY, newAddress);
  const all = await chrome.storage.local.get(null);


  if (typeof all[newScopedLK] === "string" && (all[newScopedLK] as string).length > 5) return false;


  let foundKey: string | null = null;
  let foundPremiumUntil: string | null = null;

  for (const [key, value] of Object.entries(all)) {
    if (key.startsWith(LICENSE_KEY + "_") && key !== newScopedLK && typeof value === "string" && value.length > 5) {
      foundKey = value;

      const addrSuffix = key.replace(LICENSE_KEY + "_", "");
      const untilKey = `${STORAGE_KEY}_${addrSuffix}`;
      if (typeof all[untilKey] === "string") {
        foundPremiumUntil = all[untilKey] as string;
      }
      break;
    }
  }

  if (!foundKey) return false;

  logger.debug("[Premium] Migration licence vers nouvelle adresse:", newAddress.slice(0, 10));
  await setStoredLicenseKey(foundKey, newAddress);
  if (foundPremiumUntil) {
    await setPremiumUntil(foundPremiumUntil, newAddress);
  }

  return true;
}




export async function getPremiumSyncPayload(address?: string): Promise<{licenseKey: string | null;}> {
  const key = await getStoredLicenseKey(address);
  return { licenseKey: key };
}