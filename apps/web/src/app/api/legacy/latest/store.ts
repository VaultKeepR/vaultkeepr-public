import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join, dirname } from "path";
import { logger } from "@vaultkeepr/logger";

// Latest synced vault CID for one heir lookup key (the store only sees the domain-separated hash of that key, the
// CID of the encrypted payload, and no income or key material). No content of the vault is ever written here.
type Entry = {
  cid: string;
  updatedAt: number;
  envelopeCid: string;
};
type StoreData = Record<string, Entry>;

const FILENAME = "legacy-latest.json";
const MAX_ENTRIES = 10_000;

function getFilePath(): string {
  if (typeof process.env.VAULT_CID_STORE_DIR === "string" && process.env.VAULT_CID_STORE_DIR) {
    return join(process.env.VAULT_CID_STORE_DIR, FILENAME);
  }
  try {
    const dir = join(process.cwd(), "data");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    return join(dir, FILENAME);
  } catch {
    return "";
  }
}

function loadFromFile(): Map<string, Entry> {
  const path = getFilePath();
  if (!path) return new Map();
  try {
    return new Map(Object.entries(JSON.parse(readFileSync(path, "utf-8")) as StoreData));
  } catch {
    return new Map();
  }
}

function saveToFile(map: Map<string, Entry>): void {
  const path = getFilePath();
  if (!path) return;
  try {
    const dir = dirname(path);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmpPath = path + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(Object.fromEntries(map)), "utf-8");
    renameSync(tmpPath, path);
  } catch (e) {
    logger.warn("[web] legacy latest store write failed:", (e as Error)?.message);
  }
}

let _store: Map<string, Entry> | null = null;

function getStore(): Map<string, Entry> {
  if (!_store) _store = typeof window === "undefined" ? loadFromFile() : new Map();
  return _store;
}

export function putLegacyLatest(lookupKeyHash: string, entry: Entry): void {
  const store = getStore();
  store.set(lookupKeyHash, entry);
  while (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next();
    if (oldest.done) break;
    store.delete(oldest.value);
  }
  saveToFile(store);
}

export function getLegacyLatest(lookupKeyHash: string): Entry | null {
  return getStore().get(lookupKeyHash) ?? null;
}

/** Drops every stored record; used by tests that share one process. */
export function clearLegacyLatestStore(): void {
  _store = new Map();
}
