// Suivi local (hors coffre chiffré) des dernières entrées ouvertes : clé = id, valeur = timestamp
const STORAGE_KEY = "vaultKeeperRecentEntries";
const MAX_TRACKED = 20;

type RecentsMap = Record<string, number>;

function prune(map: RecentsMap): RecentsMap {
  return Object.fromEntries(
    Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_TRACKED)
  );
}

export async function touchRecentEntry(id: string): Promise<void> {
  try {
    const r = await chrome.storage.local.get(STORAGE_KEY);
    const map = (r[STORAGE_KEY] ?? {}) as RecentsMap;
    map[id] = Date.now();
    await chrome.storage.local.set({ [STORAGE_KEY]: prune(map) });
  } catch {
    // le tracking ne doit jamais bloquer l'ouverture d'une entrée
  }
}

export async function getRecentEntryIds(validIds: string[], limit = 3): Promise<string[]> {
  try {
    const r = await chrome.storage.local.get(STORAGE_KEY);
    const map = (r[STORAGE_KEY] ?? {}) as RecentsMap;
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .filter(([id]) => validIds.includes(id))
      .slice(0, limit)
      .map(([id]) => id);
  } catch {
    return [];
  }
}
