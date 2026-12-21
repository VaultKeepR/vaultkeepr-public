

import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, readdirSync, unlinkSync, copyFileSync } from "fs";
import { join, dirname } from "path";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";
import { logger } from "@vaultkeepr/logger";












type Entry = {
  cid: string;
  updatedAt: number;
  moved?: "sa";
  movedTo?: string;
  /** App version of the last writer that announced it (informational, never authoritative). */
  clientVersion?: string;
  /** Payload version the last announced write published. */
  payloadVersion?: number;
  /** Release a reader must reach to open `payloadVersion`, `null` when there is no floor. */
  minReaderVersion?: string | null;
};

/** Pointer metadata exposed on read (never the CID itself). */
export type PointerMeta = {
  clientVersion: string | null;
  payloadVersion: number | null;
  minReaderVersion: string | null;
};
type StoreData = Record<string, Entry>;

const FILENAME = "vault-cid.json";
const MAX_BACKUPS = 7;


const ENC_PREFIX = "vk1:";

// Non-secret: derives the per-wallet lookup keys of the map. Kept constant
// (former dev encryption key) so existing entries stay reachable across
// VAULT_CID_ENCRYPTION_KEY rotations.
// Historical key of the "legacy" namespace (EOA addresses). Kept so existing entries stay readable.
const LEGACY_LOOKUP_KEY = "dev-only-vaultkeepr-cid-key-0000000000000000";

export type WalletNamespace = "legacy" | "sa";

/** Server secret of the "sa" namespace. Absent or shorter than 32 characters: the namespace is disabled. */
export function saLookupSecret(): string | null {
  const secret = process.env.VAULT_CID_LOOKUP_KEY || "";
  return secret.length >= 32 ? secret : null;
}

function getEncryptionKey(): Buffer {
  const hex = process.env.VAULT_CID_ENCRYPTION_KEY || "";
  if (hex.length === 64) {
    return Buffer.from(hex, "hex");
  }
  if (!hex) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("VAULT_CID_ENCRYPTION_KEY must be set when NODE_ENV=production (64 hex chars)");
    }
    console.warn(
      "[CID-store] VAULT_CID_ENCRYPTION_KEY not set — using dev fallback key. Set it in production!"
    );
    return Buffer.from("dev-only-vaultkeepr-cid-key-0000000000000000", "utf8").slice(0, 32);
  }
  throw new Error("VAULT_CID_ENCRYPTION_KEY must be 32 bytes (64 hex chars)");
}


function hashWalletKey(walletAddress: string, ns: WalletNamespace = "legacy"): string {
  const address = (walletAddress || "").trim().toLowerCase();
  if (ns === "legacy") {
    return createHmac("sha256", LEGACY_LOOKUP_KEY).update(address).digest("hex");
  }
  const secret = saLookupSecret();
  if (!secret) throw new Error("VAULT_CID_LOOKUP_KEY missing or too short");
  return createHmac("sha256", secret).update(address).digest("hex");
}

/** Storage key of an address in a namespace (exposed for tests). */
export function lookupKeyFor(walletAddress: string, ns: WalletNamespace = "legacy"): string {
  return hashWalletKey(walletAddress, ns);
}

export function encryptCid(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ENC_PREFIX + Buffer.concat([iv, enc, tag]).toString("base64");
}

export function decryptCid(stored: string): string {
  if (!stored.startsWith(ENC_PREFIX)) {


    return stored;
  }
  const key = getEncryptionKey();
  const raw = Buffer.from(stored.slice(ENC_PREFIX.length), "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(raw.length - 16);
  const data = raw.subarray(12, raw.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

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


function createBackup(path: string): void {
  if (!path || !existsSync(path)) return;
  try {
    const dir = dirname(path);
    const today = new Date().toISOString().slice(0, 10);
    const backupName = `vault-cid.backup-${today}.json`;
    const backupPath = join(dir, backupName);

    if (existsSync(backupPath)) return;
    copyFileSync(path, backupPath);

    const backups = readdirSync(dir).
    filter((f) => f.startsWith("vault-cid.backup-") && f.endsWith(".json")).
    sort().
    reverse();
    for (let i = MAX_BACKUPS; i < backups.length; i++) {
      try {unlinkSync(join(dir, backups[i]));} catch (e) { logger.warn("[web] backup prune failed:", (e as Error)?.message); }
    }
  } catch (e) { logger.warn("[web] backup listing failed:", (e as Error)?.message); }
}


function tryRestoreFromBackup(path: string): Map<string, Entry> {
  if (!path) return new Map();
  try {
    const dir = dirname(path);
    if (!existsSync(dir)) return new Map();
    const backups = readdirSync(dir).
    filter((f) => f.startsWith("vault-cid.backup-") && f.endsWith(".json")).
    sort().
    reverse();
    for (const backup of backups) {
      try {
        const raw = readFileSync(join(dir, backup), "utf-8");
        const data = JSON.parse(raw) as StoreData;
        const entries = Object.entries(data);
        if (entries.length > 0) {
          console.log(`[CID-store] restored from backup: ${backup} (${entries.length} wallets)`);

          writeFileSync(path, raw, "utf-8");
          return new Map(entries);
        }
      } catch (e) { logger.warn("[web] backup restore candidate failed:", (e as Error)?.message); }
    }
  } catch (e) { logger.warn("[web] backup restore failed:", (e as Error)?.message); }
  return new Map();
}

function loadFromFile(): Map<string, Entry> {
  const path = getFilePath();
  if (!path) return new Map();
  try {
    const raw = readFileSync(path, "utf-8");
    const data = JSON.parse(raw) as StoreData;
    const entries = Object.entries(data);
    if (entries.length > 0) return new Map(entries);

    return tryRestoreFromBackup(path);
  } catch {

    return tryRestoreFromBackup(path);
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

    createBackup(path);
  } catch {

  }
}

let _store: Map<string, Entry> | null = null;

function getStore(): Map<string, Entry> {
  if (!_store) {
    _store = typeof window === "undefined" ? loadFromFile() : new Map();
  }
  return _store;
}

export function getCidStore(): Map<string, Entry> {
  return getStore();
}

export function persistCidStore(): void {
  if (_store && typeof window === "undefined") saveToFile(_store);
}


export function getCidForWallet(walletAddress: string, ns: WalletNamespace = "legacy"): {cid: string;updatedAt: number;} | null {
  const entry = getStore().get(hashWalletKey(walletAddress, ns));
  if (!entry) return null;
  try {
    return { cid: decryptCid(entry.cid), updatedAt: entry.updatedAt };
  } catch (e) {
    console.warn(`[CID-store] decrypt failed for ${(walletAddress || "").slice(0, 10)}…:`, (e as Error)?.message);
    return null;
  }
}

export function walletOwnsCid(walletAddress: string, cid: string, ns: WalletNamespace = "legacy"): boolean {
  const entry = getStore().get(hashWalletKey(walletAddress, ns));
  if (!entry) return false;
  try {
    return decryptCid(entry.cid) === cid.trim();
  } catch {
    return false;
  }
}


/** What a writer announced about the payload it publishes. Absent fields never lower a stored floor. */
export type PointerMetaInput = {
  clientVersion?: string | null;
  payloadVersion?: number | null;
  minReaderVersion?: string | null;
};

export function setCidForWallet(walletAddress: string, cid: string, updatedAt: number, ns: WalletNamespace = "legacy", meta?: PointerMetaInput): void {
  const key = hashWalletKey(walletAddress, ns);
  const previous = getStore().get(key);
  // The version floor is sticky: a writer that announces nothing (an older build)
  // keeps the stored floor instead of silently lowering it.
  const payloadVersion =
  typeof meta?.payloadVersion === "number" ? meta.payloadVersion : previous?.payloadVersion;
  const minReaderVersion =
  typeof meta?.payloadVersion === "number" ? meta.minReaderVersion ?? null : previous?.minReaderVersion;
  const clientVersion = meta?.clientVersion ?? previous?.clientVersion;
  // Keep the "moved" marker: a write must never silently re-open a moved legacy identity.
  getStore().set(key, {
    cid: encryptCid(cid),
    updatedAt,
    ...(previous?.moved ? { moved: previous.moved, ...(previous.movedTo ? { movedTo: previous.movedTo } : {}) } : {}),
    ...(clientVersion ? { clientVersion } : {}),
    ...(typeof payloadVersion === "number" ? { payloadVersion } : {}),
    ...(typeof payloadVersion === "number" ? { minReaderVersion: minReaderVersion ?? null } : {})
  });
  persistCidStore();
}

/** Version metadata of a pointer, without decrypting its CID. */
export function getPointerMeta(walletAddress: string, ns: WalletNamespace = "legacy"): PointerMeta {
  const entry = getStore().get(hashWalletKey(walletAddress, ns));
  return {
    clientVersion: entry?.clientVersion ?? null,
    payloadVersion: typeof entry?.payloadVersion === "number" ? entry.payloadVersion : null,
    minReaderVersion: entry?.minReaderVersion ?? null
  };
}

export function clearCidForWallet(walletAddress: string, ns: WalletNamespace = "legacy"): void {
  const store = getStore();
  const normalized = (walletAddress || "").trim().toLowerCase();
  if (normalized) store.delete(hashWalletKey(normalized, ns));
  persistCidStore();
}

/** "sa" once a legacy (EOA) identity has moved to its Smart Account; undefined otherwise. */
export function pointerMoved(walletAddress: string, ns: WalletNamespace = "legacy"): "sa" | undefined {
  return getStore().get(hashWalletKey(walletAddress, ns))?.moved;
}

/** Target Smart Account bound at the move, lowercased; undefined if the pointer is not moved. */
export function pointerMovedTo(walletAddress: string, ns: WalletNamespace = "legacy"): string | undefined {
  return getStore().get(hashWalletKey(walletAddress, ns))?.movedTo;
}

/** Marks a legacy pointer as moved, bound to its target. The entry is kept, read-only: nothing is deleted. */
export function markPointerMoved(walletAddress: string, to: "sa" = "sa", target?: string): boolean {
  const key = hashWalletKey(walletAddress, "legacy");
  const entry = getStore().get(key);
  if (!entry) return false;
  getStore().set(key, { ...entry, moved: to, ...(target ? { movedTo: target.toLowerCase() } : {}) });
  return true;
}
