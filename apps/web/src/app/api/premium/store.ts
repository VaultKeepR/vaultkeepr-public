import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "fs";
import { getDeviceLimitForTier } from "@vaultkeepr/premium";
import { makeRoomForDevice } from "./device-slots";
import { join } from "path";
import { logger } from "@vaultkeepr/logger";






const PREMIUM_FILENAME = "premium-until.json";
const LICENSE_FILENAME = "license-keys.json";

function getDataDir(): string {
  const dirEnv = process.env.PREMIUM_STORE_DIR?.trim();
  if (dirEnv) return dirEnv;
  try {
    const dir = join(process.cwd(), "data");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    return "";
  }
}

function ensureDir(dirPath: string): void {
  if (dirPath && !existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
  }
}



function loadPremiumFromFile(): Map<string, string> {
  const dir = getDataDir();
  if (!dir) return new Map();
  try {
    const raw = readFileSync(join(dir, PREMIUM_FILENAME), "utf-8");
    const data = JSON.parse(raw) as Record<string, string>;
    return new Map(Object.entries(data));
  } catch {
    return new Map();
  }
}

function savePremiumToFile(map: Map<string, string>): void {
  const dir = getDataDir();
  if (!dir) return;
  try {
    ensureDir(dir);
    const filePath = join(dir, PREMIUM_FILENAME);
    const tmpPath = filePath + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(Object.fromEntries(map), null, 0), "utf-8");
    renameSync(tmpPath, filePath);
  } catch (e) { logger.warn("[web] premium store write failed:", (e as Error)?.message); }
}



function loadLicenseKeysFromFile(): Map<string, LicenseRecord> {
  const dir = getDataDir();
  if (!dir) return new Map();
  try {
    const raw = readFileSync(join(dir, LICENSE_FILENAME), "utf-8");
    const data = JSON.parse(raw) as Record<string, LicenseRecord>;
    return new Map(Object.entries(data));
  } catch {
    return new Map();
  }
}

function saveLicenseKeysToFile(map: Map<string, LicenseRecord>): void {
  const dir = getDataDir();
  if (!dir) return;
  try {
    ensureDir(dir);
    const filePath = join(dir, LICENSE_FILENAME);
    const tmpPath = filePath + ".tmp";
    writeFileSync(tmpPath, JSON.stringify(Object.fromEntries(map), null, 2), "utf-8");
    renameSync(tmpPath, filePath);
  } catch (e) { logger.warn("[web] premium store write failed:", (e as Error)?.message); }
}





export function mergePremiumUntil(
existing: string | null | undefined,
incoming: string)
: string {
  const inc = incoming.trim();
  if (!inc) return (existing ?? "").trim();
  const ex = (existing ?? "").trim();
  if (!ex) return inc;
  const t0 = new Date(ex).getTime();
  const t1 = new Date(inc).getTime();
  if (Number.isNaN(t1)) return ex;
  if (Number.isNaN(t0)) return inc;
  return t1 > t0 ? inc : ex;
}





export interface DeviceRecord {
  deviceId: string;
  platform: "web" | "extension" | "ios" | "android";
  activatedAt: string;
  lastSeenAt: string;
  label?: string;
}





export const DEFAULT_MAX_DEVICES = 5;

export interface LicenseRecord {
  premiumUntil: string;
  email: string;

  tier?: "premium" | "cloud_pro" | "ultimate";

  usedBy?: string;
  createdAt: string;

  billing?: "year" | "month";

  stripeSubscriptionId?: string;

  stripeCustomerId?: string;

  /** Checkout session that minted this licence: Stripe retries, a session must mint once. */
  stripeSessionId?: string;

  appleOriginalTransactionId?: string;

  googlePurchaseToken?: string;

  walletAddress?: string;

  devices?: DeviceRecord[];

  maxDevices?: number;
}





function migrateLicenseRecord(record: LicenseRecord): LicenseRecord {
  if (record.usedBy && (!record.devices || record.devices.length === 0)) {
    record.devices = [{
      deviceId: record.usedBy,
      platform: "web",
      activatedAt: record.createdAt || new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      label: "Migrated device"
    }];
  }
  if (!record.devices) record.devices = [];
  record.maxDevices = getDeviceLimitForTier(record.tier);
  return record;
}





let _premiumStore: Map<string, string> | null = null;
let _licenseStore: Map<string, LicenseRecord> | null = null;

export function getPremiumStore(): Map<string, string> {
  if (!_premiumStore) {
    _premiumStore =
    typeof window === "undefined" ? loadPremiumFromFile() : new Map();
  }
  return _premiumStore;
}

export function persistPremiumStore(): void {
  if (_premiumStore && typeof window === "undefined")
  savePremiumToFile(_premiumStore);
}

export function getLicenseKeysStore(): Map<string, LicenseRecord> {
  if (!_licenseStore) {
    _licenseStore =
    typeof window === "undefined" ? loadLicenseKeysFromFile() : new Map();

    if (_licenseStore) {
      for (const [key, record] of _licenseStore.entries()) {
        _licenseStore.set(key, migrateLicenseRecord(record));
      }
    }
  }
  return _licenseStore;
}

export function persistLicenseKeysStore(): void {
  if (_licenseStore && typeof window === "undefined")
  saveLicenseKeysToFile(_licenseStore);
}






export function findLicenseByKey(key: string): {key: string;record: LicenseRecord;} | null {
  const store = getLicenseKeysStore();
  const normalized = key.trim().toUpperCase();
  const record = store.get(normalized);
  return record ? { key: normalized, record: migrateLicenseRecord(record) } : null;
}


export function findLicenseByAppleTransaction(txId: string): {key: string;record: LicenseRecord;} | null {
  const store = getLicenseKeysStore();
  for (const [key, record] of store.entries()) {
    if (record.appleOriginalTransactionId === txId) {
      return { key, record: migrateLicenseRecord(record) };
    }
  }
  return null;
}


export function findLicenseByGooglePurchaseToken(token: string): {key: string;record: LicenseRecord;} | null {
  const store = getLicenseKeysStore();
  for (const [key, record] of store.entries()) {
    if (record.googlePurchaseToken === token) {
      return { key, record: migrateLicenseRecord(record) };
    }
  }
  return null;
}


export function findLicenseByWallet(walletAddress: string): {key: string;record: LicenseRecord;} | null {
  const normalized = walletAddress.trim().toLowerCase();
  if (!normalized) return null;
  const store = getLicenseKeysStore();
  for (const [key, record] of store.entries()) {
    if (record.walletAddress?.toLowerCase() === normalized) {
      return { key, record: migrateLicenseRecord(record) };
    }
  }
  return null;
}





export function addDeviceToLicense(
key: string,
deviceId: string,
platform: "web" | "extension" | "ios" | "android",
label?: string)
: {ok: true;} | {ok: false;error: string;} {
  const found = findLicenseByKey(key);
  if (!found) return { ok: false, error: "key_not_found" };
  const record = found.record;
  const devices = record.devices ?? [];
  const maxDevices = getDeviceLimitForTier(record.tier);


  const existing = devices.find((d) => d.deviceId === deviceId);
  if (existing) {
    existing.lastSeenAt = new Date().toISOString();
    existing.platform = platform;
    persistLicenseKeysStore();
    return { ok: true };
  }


  if (devices.length >= maxDevices) {
    // Limite atteinte : on remplace l'appareil vu le moins récemment au lieu de refuser.
    devices.splice(0, devices.length, ...makeRoomForDevice(devices, maxDevices));
  }

  devices.push({
    deviceId,
    platform,
    activatedAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
    label
  });
  record.devices = devices;
  persistLicenseKeysStore();
  return { ok: true };
}




export function removeDeviceFromLicense(key: string, deviceId: string): boolean {
  const found = findLicenseByKey(key);
  if (!found) return false;
  const devices = found.record.devices ?? [];
  const idx = devices.findIndex((d) => d.deviceId === deviceId);
  if (idx < 0) return false;
  devices.splice(idx, 1);
  found.record.devices = devices;
  persistLicenseKeysStore();
  return true;
}