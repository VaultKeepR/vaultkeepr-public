import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, readdirSync, unlinkSync, copyFileSync } from "fs";
import { join, dirname } from "path";

export type ShareEntry = {
  id: string;
  blob: string;
  expiresAt: number;
  maxViews: number;
  viewCount: number;
  pinAttempts: number;
  pinHash: string;
  /** Proof of creation, sent in a header by the owner to revoke the share. */
  deleteToken?: string;
  createdAt: number;
};

type StoreData = Record<string, ShareEntry>;

const FILENAME = "share-store.json";

function getFilePath(): string {
  if (typeof process.env.SHARE_STORE_DIR === "string" && process.env.SHARE_STORE_DIR) {
    return join(process.env.SHARE_STORE_DIR, FILENAME);
  }
  try {
    const dir = join(process.cwd(), "data");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    return join(dir, FILENAME);
  } catch {
    return "";
  }
}

function loadFromFile(): Map<string, ShareEntry> {
  const path = getFilePath();
  if (!path) return new Map();
  try {
    const raw = readFileSync(path, "utf-8");
    const data = JSON.parse(raw) as StoreData;
    const entries = Object.entries(data);


    const now = Date.now();
    const validEntries = entries.filter(([_, entry]) => entry.expiresAt > now);

    return new Map(validEntries);
  } catch {
    return new Map();
  }
}

function saveToFile(map: Map<string, ShareEntry>): void {
  const path = getFilePath();
  if (!path) return;
  try {
    const dir = dirname(path);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const data: StoreData = Object.fromEntries(map);
    const tmpPath = path + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(data, null, 0), "utf-8");
    renameSync(tmpPath, path);
  } catch {
    console.error("[ShareStore] Failed to save share store");
  }
}

let _store: Map<string, ShareEntry> | null = null;

function getStore(): Map<string, ShareEntry> {
  if (!_store) {
    _store = typeof window === "undefined" ? loadFromFile() : new Map();
  }

  cleanupExpired(_store);
  return _store;
}

function cleanupExpired(store: Map<string, ShareEntry>) {
  let changed = false;
  const now = Date.now();
  for (const [id, entry] of store.entries()) {
    if (entry.expiresAt <= now) {
      store.delete(id);
      changed = true;
    }
  }
  if (changed && typeof window === "undefined") {
    saveToFile(store);
  }
}

export function getShareStore(): Map<string, ShareEntry> {
  return getStore();
}

export function persistShareStore(): void {
  if (_store && typeof window === "undefined") saveToFile(_store);
}

export function removeShare(id: string): void {
  const store = getShareStore();
  store.delete(id);
  persistShareStore();
}