import AsyncStorage from "@react-native-async-storage/async-storage";

// Codes TOTP épinglés : affichés en tête de liste, ids locaux (hors coffre chiffré)
const STORAGE_KEY = "vaultkeeper_totp_pinned";

export async function getTotpPinnedIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as string[] : [];
  } catch {
    return [];
  }
}

export async function setTotpPinnedIds(ids: string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // le pin est non critique
  }
}