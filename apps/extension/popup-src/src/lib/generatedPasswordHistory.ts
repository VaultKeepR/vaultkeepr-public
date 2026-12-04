const GLOBAL_STORAGE_KEY = "vaultKeeperGeneratedPasswords";
const MAX_ITEMS = 50;

// PRIVACY: generated passwords are secrets. History lives in
// chrome.storage.session (RAM only, wiped when the browser closes) — never
// in chrome.storage.local (persisted to disk). cleanupLegacyHistory removes
// data written by older versions that used chrome.storage.local.

function getStorageKey(address?: string): string {
  const normalized = address?.toLowerCase().trim() || "guest";
  return `${GLOBAL_STORAGE_KEY}_${normalized}`;
}

export async function cleanupLegacyHistory(): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return;
  const all = await chrome.storage.local.get(null);
  const legacyKeys = Object.keys(all).filter((k) =>
    k === GLOBAL_STORAGE_KEY || k.startsWith(`${GLOBAL_STORAGE_KEY}_`)
  );
  if (legacyKeys.length > 0) {
    await chrome.storage.local.remove(legacyKeys);
  }
}

export interface GeneratedPasswordItem {

  createdAt: number;

  length?: number;

  charsets?: string[];

  password?: string;
}

export async function addToGeneratedHistory(
password: string,
length?: number,
charsets?: string[],
identifier?: string)
: Promise<void> {
  await cleanupLegacyHistory();
  const STORAGE_KEY = getStorageKey(identifier);

  const r = await chrome.storage.session.get(STORAGE_KEY);
  const raw = r[STORAGE_KEY];

  let list: GeneratedPasswordItem[] = [];
  try {
    if (typeof raw === "string") list = JSON.parse(raw);
  } catch {}
  list.unshift({
    createdAt: Date.now(),
    length,
    charsets,
    password
  });
  list = list.slice(0, MAX_ITEMS);
  await chrome.storage.session.set({ [STORAGE_KEY]: JSON.stringify(list) });
}

export async function getGeneratedHistory(identifier?: string): Promise<GeneratedPasswordItem[]> {
  await cleanupLegacyHistory();
  const STORAGE_KEY = getStorageKey(identifier);

  const r = await chrome.storage.session.get(STORAGE_KEY);
  const raw = r[STORAGE_KEY];

  try {
    if (typeof raw === "string") {
      const parsed = JSON.parse(raw) as GeneratedPasswordItem[];
      return parsed;
    }
  } catch {}
  return [];
}

export async function clearGeneratedHistory(identifier?: string): Promise<void> {
  const STORAGE_KEY = getStorageKey(identifier);
  await chrome.storage.session.remove([STORAGE_KEY]);
}
