


import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { logger } from "@vaultkeepr/logger";
const PREFIX = "VaultKeepR déchiffrement délégué";
const STORAGE_KEY = "xyz.vaultkeepr.unlock-delegation";
const UNLOCK_DELEGATION_HOURS_KEY = "vaultKeeperUnlockDelegationHours";






const DEVICE_ID_KEY = "vaultKeeperDeviceId";

export const DEFAULT_UNLOCK_DELEGATION_HOURS = 168;
export const UNLOCK_DELEGATION_OPTIONS = [
{ value: 24, labelKey: "24h" },
{ value: 168, labelKey: "7d" },
{ value: 336, labelKey: "14d" },
{ value: 720, labelKey: "30d" }] as
const;

export interface UnlockDelegation {
  signature: string;
  deviceId: string;
  expiryTimestamp: number;
}

export function getUnlockDelegationSignMessage(deviceId: string, expiryTimestamp: number): string {
  return `${PREFIX}\n${deviceId}\n${expiryTimestamp}`;
}

export async function getUnlockDelegationHours(): Promise<number> {
  try {
    const v = await AsyncStorage.getItem(UNLOCK_DELEGATION_HOURS_KEY);
    const n = v != null ? parseInt(v, 10) : NaN;
    if (Number.isFinite(n) && UNLOCK_DELEGATION_OPTIONS.some((o) => o.value === n)) return n;
  } catch {}
  return DEFAULT_UNLOCK_DELEGATION_HOURS;
}

export async function setUnlockDelegationHours(hours: number): Promise<void> {
  try {
    await AsyncStorage.setItem(UNLOCK_DELEGATION_HOURS_KEY, String(hours));
  } catch {}
}

export async function getStoredUnlockDelegation(address: string): Promise<UnlockDelegation | null> {
  if (!address) return null;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as UnlockDelegation;
    if (!d?.signature || !d?.expiryTimestamp || Date.now() >= d.expiryTimestamp * 1000) return null;
    return d;
  } catch {
    return null;
  }
}

export async function setStoredUnlockDelegation(address: string, d: UnlockDelegation): Promise<void> {
  if (!address) return;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    if (__DEV__) logger.debug(`[unlockDelegation] setStored OK pour ${address.toLowerCase()}`);
  } catch (e) {
    if (__DEV__) logger.warn("[unlockDelegation] setStored error:", e);
  }
}

export async function clearStoredUnlockDelegation(address: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
  }
}





function generateUuidV4(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    if (__DEV__) {
      logger.warn(
        "[unlockDelegation] CSPRNG unavailable, falling back to Math.random for deviceId (non-secure)"
      );
    }
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = bytes[6] & 0x0f | 0x40;
  bytes[8] = bytes[8] & 0x3f | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

let _cachedDeviceId: string | null = null;




export async function getDeviceId(): Promise<string> {
  if (_cachedDeviceId) return _cachedDeviceId;
  try {
    const stored = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (stored && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(stored)) {
      _cachedDeviceId = stored;
      return stored;
    }
  } catch {}
  const fresh = generateUuidV4();
  try {
    await AsyncStorage.setItem(DEVICE_ID_KEY, fresh);
  } catch (e) {
    if (__DEV__) logger.warn("[unlockDelegation] failed to persist deviceId:", e);
  }
  _cachedDeviceId = fresh;
  return fresh;
}




export function __resetDeviceIdForTests(): void {
  _cachedDeviceId = null;
}