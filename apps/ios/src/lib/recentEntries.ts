import AsyncStorage from "@react-native-async-storage/async-storage";

// Suivi local (hors coffre chiffré) des dernières entrées ouvertes : clé = id, valeur = timestamp
const STORAGE_KEY = "vaultkeeper_recent_entries";
const MAX_TRACKED = 20;

type RecentsMap = Record<string, number>;

function prune(map: RecentsMap): RecentsMap {
  const sorted = Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_TRACKED);
  return Object.fromEntries(sorted);
}

export async function touchRecentEntry(id: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const map: RecentsMap = raw ? JSON.parse(raw) : {};
    map[id] = Date.now();
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(prune(map)));
  } catch {
    // le tracking ne doit jamais bloquer l'ouverture d'une entrée
  }
}

export async function getRecentEntryTimestamps(validIds: string[]): Promise<Record<string, number>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const map: RecentsMap = JSON.parse(raw) as RecentsMap;
    const out: RecentsMap = {};
    for (const id of validIds) if (map[id] !== undefined) out[id] = map[id];
    return out;
  } catch {
    return {};
  }
}

export async function getRecentEntryIds(validIds: string[], limit = 3): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const map: RecentsMap = JSON.parse(raw) as RecentsMap;
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .filter(([id]) => validIds.includes(id))
      .slice(0, limit)
      .map(([id]) => id);
  } catch {
    return [];
  }
}