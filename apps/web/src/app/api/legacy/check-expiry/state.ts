import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { join, dirname } from "path";
import { logger } from "@vaultkeepr/logger";

interface CronState {
  scanCursor: number;
  scanUpdatedAt: number;
  notified: Record<string, number>;
}

const FILENAME = "legacy-cron-state.json";
const NOTIFY_COOLDOWN_MS = 14 * 24 * 3600 * 1000;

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

function load(): CronState {
  const path = getFilePath();
  if (!path) return { scanCursor: 0, scanUpdatedAt: 0, notified: {} };
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as CronState;
  } catch {
    return { scanCursor: 0, scanUpdatedAt: 0, notified: {} };
  }
}

function save(state: CronState): void {
  const path = getFilePath();
  if (!path) return;
  try {
    const dir = dirname(path);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmpPath = path + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(state), "utf-8");
    renameSync(tmpPath, path);
  } catch (e) { logger.warn("[web] legacy check-expiry state write failed:", (e as Error)?.message); }
}

export function readScanCursor(): number {
  return load().scanCursor;
}

export function writeScanCursor(block: number): void {
  const state = load();
  state.scanCursor = block;
  state.scanUpdatedAt = Date.now();
  save(state);
}

export function shouldNotify(owner: string): boolean {
  const state = load();
  const last = state.notified[owner.toLowerCase()];
  return !last || Date.now() - last > NOTIFY_COOLDOWN_MS;
}

export function markNotified(owner: string): void {
  const state = load();
  state.notified[owner.toLowerCase()] = Date.now();
  save(state);
}
