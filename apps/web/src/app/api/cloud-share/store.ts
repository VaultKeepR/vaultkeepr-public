import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join, dirname } from "path";

export type CloudShareEntry = {
  id: string;
  blob: string;
  expiresAt: number;
  maxViews: number;
  viewCount: number;
  pinAttempts: number;
  pinHash: string;
  isPublic: boolean;
  createdAt: number;
};

type StoreData = Record<string, CloudShareEntry>;

const FILENAME = "cloud-share-store.json";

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

function loadFromFile(): Map<string, CloudShareEntry> {
  const path = getFilePath();
  if (!path) return new Map();
  try {
    const raw = readFileSync(path, "utf-8");
    const data = JSON.parse(raw) as StoreData;
    const entries = Object.entries(data);

    const now = Date.now();

    const validEntries = entries.filter(([_, entry]) => entry.expiresAt === 0 || entry.expiresAt > now);

    return new Map(validEntries);
  } catch {
    return new Map();
  }
}

function saveToFile(map: Map<string, CloudShareEntry>): void {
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
    console.error("[CloudShareStore] Failed to save store");
  }
}

let _store: Map<string, CloudShareEntry> | null = null;

function getStore(): Map<string, CloudShareEntry> {
  if (!_store) {
    _store = typeof window === "undefined" ? loadFromFile() : new Map();
  }
  cleanupExpired(_store);
  return _store;
}

function cleanupExpired(store: Map<string, CloudShareEntry>) {
  let changed = false;
  const now = Date.now();
  for (const [id, entry] of store.entries()) {

    if (entry.expiresAt > 0 && entry.expiresAt <= now) {
      store.delete(id);
      changed = true;
    }
  }
  if (changed && typeof window === "undefined") {
    saveToFile(store);
  }
}

export function getCloudShareStore(): Map<string, CloudShareEntry> {
  return getStore();
}

export function persistCloudShareStore(): void {
  if (_store && typeof window === "undefined") saveToFile(_store);
}

export function removeCloudShare(id: string): void {
  const store = getCloudShareStore();
  store.delete(id);
  persistCloudShareStore();
}