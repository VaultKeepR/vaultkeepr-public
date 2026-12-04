





import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "vaultKeeperPremiumUntil";

export function isPremiumUntilValid(until: string | null | undefined): boolean {
  if (!until) return false;
  try {
    return new Date() < new Date(until);
  } catch {
    return false;
  }
}

export async function getStoredPremiumUntil(): Promise<string | null> {
  try {
    const v = await AsyncStorage.getItem(STORAGE_KEY);
    return typeof v === "string" ? v : null;
  } catch {
    return null;
  }
}

export async function setStoredPremiumUntil(until: string): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, until);
}

const DEVICE_ID_KEY = "vaultKeeperDeviceId";

export async function getStoredDeviceId(): Promise<string> {
  try {
    let id = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (!id) {

      id = "android-" + Math.random().toString(36).substring(2, 11) + "-" + Date.now().toString(36);
      await AsyncStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return "android-fallback-id";
  }
}

export async function clearStoredPremium(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
  await AsyncStorage.removeItem(LICENSE_KEY_STORAGE);
}

const LICENSE_KEY_STORAGE = "vaultKeeperLicenseKey";

export async function getStoredLicenseKey(): Promise<string | null> {
  try {
    const v = await AsyncStorage.getItem(LICENSE_KEY_STORAGE);
    return v && v.startsWith("VK-") ? v : null;
  } catch {
    return null;
  }
}

export async function setStoredLicenseKey(key: string): Promise<void> {
  await AsyncStorage.setItem(LICENSE_KEY_STORAGE, key.trim().toUpperCase());
}