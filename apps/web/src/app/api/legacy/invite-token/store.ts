import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join, dirname } from "path";
import { randomBytes } from "crypto";
import { logger } from "@vaultkeepr/logger";





type TokenEntry = {ownerAddress: string;version: number;createdAt: number;expiresAt: number;};

const FILENAME = "legacy-invite-tokens.json";
const DEFAULT_TTL_DAYS = 90;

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

function loadFromFile(): Map<string, TokenEntry> {
  const path = getFilePath();
  if (!path) return new Map();
  try {
    const raw = readFileSync(path, "utf-8");
    return new Map(Object.entries(JSON.parse(raw) as Record<string, TokenEntry>));
  } catch {
    return new Map();
  }
}

function saveToFile(map: Map<string, TokenEntry>): void {
  const path = getFilePath();
  if (!path) return;
  try {
    const dir = dirname(path);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmpPath = path + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(Object.fromEntries(map), null, 0), "utf-8");
    renameSync(tmpPath, path);
  } catch (e) { logger.warn("[web] legacy invite-token write failed:", (e as Error)?.message); }
}

let _store: Map<string, TokenEntry> | null = null;

function getStore(): Map<string, TokenEntry> {
  if (!_store) {
    _store = typeof window === "undefined" ? loadFromFile() : new Map();
  }
  return _store;
}

export function issueInviteToken(ownerAddress: string, ttlDays = DEFAULT_TTL_DAYS): string {
  const store = getStore();
  const token = randomBytes(24).toString("base64url");
  const now = Date.now();
  store.set(token, {
    ownerAddress: ownerAddress.trim().toLowerCase(),
    version: 1,
    createdAt: now,
    expiresAt: now + ttlDays * 24 * 3600 * 1000
  });
  if (typeof window === "undefined") saveToFile(store);
  return token;
}

export function resolveInviteToken(token: string): TokenEntry | null {
  const store = getStore();
  const entry = store.get(token);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    store.delete(token);
    if (typeof window === "undefined") saveToFile(store);
    return null;
  }
  return entry;
}