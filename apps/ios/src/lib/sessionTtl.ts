





import AsyncStorage from "@react-native-async-storage/async-storage";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

const STORAGE_KEY_TTL = "vaultkeeper_session_ttl";
const STORAGE_KEY_LAST_ACTIVE = "vaultkeeper_last_active";

const STORAGE_KEY_LAST_ACTIVE_HMAC = "vaultkeeper_last_active_hmac";
const HMAC_SECRET_PREFIX = "vk-session-integrity-v2";


let lastUnlockTime = 0;







function computeTimestampHmac(timestamp: string, ttlValue: string): string {
  const key = utf8ToBytes(`${HMAC_SECRET_PREFIX}:${ttlValue}`);
  const data = utf8ToBytes(timestamp);
  return bytesToHex(hmac(sha256, key, data));
}

export function markUnlocked(): void {
  lastUnlockTime = Date.now();
  const ts = String(Date.now());
  AsyncStorage.setItem(STORAGE_KEY_LAST_ACTIVE, ts);

  AsyncStorage.getItem(STORAGE_KEY_TTL).then((ttl) => {
    const mac = computeTimestampHmac(ts, ttl ?? DEFAULT_TTL_VALUE);
    AsyncStorage.setItem(STORAGE_KEY_LAST_ACTIVE_HMAC, mac);
  });
}

export interface SessionTtlOption {
  value: string;
  minutes: number;
  labelKey: string;
}


export const SESSION_TTL_OPTIONS: SessionTtlOption[] = [
{ value: "0", minutes: 0, labelKey: "sessionDurationClose" },
{ value: "60", minutes: 60, labelKey: "sessionDuration1h" },
{ value: "1440", minutes: 1440, labelKey: "sessionDuration24h" },
{ value: "10080", minutes: 10080, labelKey: "sessionDuration7d" }];


const DEFAULT_TTL_VALUE = "1440";

const DEPRECATED_TTL_VALUES = new Set(["43200"]);

export async function getSessionTtlValue(): Promise<string> {
  const val = await AsyncStorage.getItem(STORAGE_KEY_TTL);
  if (val && DEPRECATED_TTL_VALUES.has(val)) {

    const maxAllowed = "10080";
    await AsyncStorage.setItem(STORAGE_KEY_TTL, maxAllowed);
    return maxAllowed;
  }
  return val ?? DEFAULT_TTL_VALUE;
}

export async function setSessionTtlValue(value: string): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY_TTL, value);
}

export function ttlValueToMs(value: string): number {
  const opt = SESSION_TTL_OPTIONS.find((o) => o.value === value);
  if (!opt) return 24 * 60 * 60 * 1000;
  if (opt.minutes === 0) return 0;
  return opt.minutes * 60 * 1000;
}

export async function markActive(): Promise<void> {
  const ts = String(Date.now());
  await AsyncStorage.setItem(STORAGE_KEY_LAST_ACTIVE, ts);

  const ttl = await getSessionTtlValue();
  const mac = computeTimestampHmac(ts, ttl);
  await AsyncStorage.setItem(STORAGE_KEY_LAST_ACTIVE_HMAC, mac);
}

export async function isSessionExpired(): Promise<boolean> {


  if (Date.now() - lastUnlockTime < 5000) {
    return false;
  }

  const [ttlValue, lastActive, storedHmac] = await Promise.all([
  getSessionTtlValue(),
  AsyncStorage.getItem(STORAGE_KEY_LAST_ACTIVE),
  AsyncStorage.getItem(STORAGE_KEY_LAST_ACTIVE_HMAC)]
  );
  const ttlMs = ttlValueToMs(ttlValue);
  if (ttlMs === 0) return true;
  if (!lastActive) return false;


  if (storedHmac) {
    const expectedHmac = computeTimestampHmac(lastActive, ttlValue);
    if (storedHmac !== expectedHmac) {

      return true;
    }
  }

  const elapsed = Date.now() - parseInt(lastActive, 10);
  return elapsed > ttlMs;
}