import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "vault-keeper-autosave-enabled";

export async function getAutosaveEnabled(): Promise<boolean> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    return v === null || v === "1";
  } catch {
    return true;
  }
}

export async function setAutosaveEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY, enabled ? "1" : "0");
}