import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "vaultKeeperGeneratedPasswords";
const MAX_ITEMS = 50;

export interface GeneratedPasswordItem {
  password: string;
  createdAt: number;
  length?: number;
}

export async function addToGeneratedHistory(password: string, length?: number): Promise<void> {
  let list: GeneratedPasswordItem[] = [];
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) list = JSON.parse(raw);
  } catch {}
  list.unshift({ password, createdAt: Date.now(), length });
  list = list.slice(0, MAX_ITEMS);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

export async function getGeneratedHistory(): Promise<GeneratedPasswordItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

export async function clearGeneratedHistory(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}