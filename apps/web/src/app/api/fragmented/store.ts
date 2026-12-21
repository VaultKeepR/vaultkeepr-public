



import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join } from "path";

export interface FragmentedManifestEntry {
  version: 5;
  lookupIdHash: string;
  vaultCid: string;
  threshold: number;
  total: number;
  partCids: Record<number, string>;
  updatedAt: number;
}

type StoreData = Record<string, FragmentedManifestEntry>;

const FILENAME = "fragmented-manifests.json";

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

function loadFromFile(): Map<string, FragmentedManifestEntry> {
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

function saveToFile(map: Map<string, FragmentedManifestEntry>): void {
  const path = getFilePath();
  if (!path) return;
  try {
    const dir = join(path, "..");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const data: StoreData = Object.fromEntries(map);
    writeFileSync(path + ".tmp", JSON.stringify(data, null, 0), "utf-8");
    renameSync(path + ".tmp", path);
  } catch {

  }
}

let _store: Map<string, FragmentedManifestEntry> | null = null;

export function getFragmentedStore(): Map<string, FragmentedManifestEntry> {
  if (!_store) {
    _store = typeof window === "undefined" ? loadFromFile() : new Map();
  }
  return _store;
}

export function persistFragmentedStore(): void {
  if (_store && typeof window === "undefined") saveToFile(_store);
}