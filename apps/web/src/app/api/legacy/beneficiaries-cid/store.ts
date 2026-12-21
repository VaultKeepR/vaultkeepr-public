import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join, dirname } from "path";
import { logger } from "@vaultkeepr/logger";

type Entry = {cid: string;updatedAt: number;};
type StoreData = Record<string, Entry>;

const FILENAME = "legacy-bene-cid.json";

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
    const raw = readFileSync(path, "utf-8");
    const data = JSON.parse(raw) as StoreData;
    return new Map(Object.entries(data));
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
    const data: StoreData = Object.fromEntries(map);
    const tmpPath = path + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(data, null, 0), "utf-8");
    renameSync(tmpPath, path);
  } catch (e) { logger.warn("[web] legacy beneficiaries-cid write failed:", (e as Error)?.message); }
}

let _store: Map<string, Entry> | null = null;

function getStore(): Map<string, Entry> {
  if (!_store) {
    _store = typeof window === "undefined" ? loadFromFile() : new Map();
  }
  return _store;
}

export function getBeneCidStore(): Map<string, Entry> {
  return getStore();
}

export function persistBeneCidStore(): void {
  if (_store && typeof window === "undefined") saveToFile(_store);
}

export function clearBeneCidForOwner(ownerAddress: string): void {
  const store = getBeneCidStore();
  store.delete(ownerAddress.trim().toLowerCase());
  persistBeneCidStore();
}