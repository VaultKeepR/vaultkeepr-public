import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join, dirname } from "path";
import { logger } from "@vaultkeepr/logger";

type EmailEntry = { email: string; addedAt: number };

const FILENAME = "legacy-notification-emails.json";
const MAX_EMAILS_PER_OWNER = 10;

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

function loadFromFile(): Map<string, EmailEntry[]> {
  const path = getFilePath();
  if (!path) return new Map();
  try {
    const raw = JSON.parse(readFileSync(path, "utf-8")) as Record<string, EmailEntry[]>;
    return new Map(Object.entries(raw));
  } catch {
    return new Map();
  }
}

function saveToFile(map: Map<string, EmailEntry[]>): void {
  const path = getFilePath();
  if (!path) return;
  try {
    const dir = dirname(path);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmpPath = path + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(Object.fromEntries(map), null, 0), "utf-8");
    renameSync(tmpPath, path);
  } catch (e) { logger.warn("[web] legacy emails write failed:", (e as Error)?.message); }
}

let _store: Map<string, EmailEntry[]> | null = null;

function getStore(): Map<string, EmailEntry[]> {
  if (!_store) {
    _store = typeof window === "undefined" ? loadFromFile() : new Map();
  }
  return _store;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function registerNotificationEmail(ownerAddress: string, email: string): void {
  const normalized = normalizeEmail(email);
  if (!normalized.includes("@")) return;
  const store = getStore();
  const key = ownerAddress.trim().toLowerCase();
  const entries = store.get(key) ?? [];
  if (entries.some((e) => e.email === normalized)) return;
  entries.push({ email: normalized, addedAt: Date.now() });
  store.set(key, entries.slice(-MAX_EMAILS_PER_OWNER));
  if (typeof window === "undefined") saveToFile(store);
}

/**
 * Retire une adresse de notification après son envoi réussi (claim_ready).
 * Minimisation : l'adresse n'est conservée que jusqu'à la notification qui en a besoin.
 */
export function removeNotificationEmail(ownerAddress: string, email: string): void {
  const normalized = normalizeEmail(email);
  const store = getStore();
  const key = ownerAddress.trim().toLowerCase();
  const entries = store.get(key);
  if (!entries) return;
  const kept = entries.filter((e) => e.email !== normalized);
  if (kept.length === entries.length) return;
  if (kept.length === 0) store.delete(key); else store.set(key, kept);
  if (typeof window === "undefined") saveToFile(store);
}

export function getNotificationEmails(ownerAddress: string): string[] {
  const store = getStore();
  const key = ownerAddress.trim().toLowerCase();
  return (store.get(key) ?? []).map((e) => e.email);
}
