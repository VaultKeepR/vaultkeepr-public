import AsyncStorage from "@react-native-async-storage/async-storage";
import { storageKeyCid, storageKeyBackup, storageKeyLastUpdatedAt } from "../sync/ipfsSync";
import { encryptDeviceValue, decryptDeviceValue } from "./deviceEnvelope";

const KEY_WALLET_ADDRESS = "vault-keeper-wallet-address";

export type SyncFrequency = "off" | "manual" | "1" | "5" | "15";
export const SYNC_FREQUENCIES: SyncFrequency[] = ["off", "manual", "1", "5", "15"];
export const DEFAULT_SYNC_FREQUENCY: SyncFrequency = "5";

function isSyncFrequency(v: string): v is SyncFrequency {
  return (SYNC_FREQUENCIES as string[]).includes(v);
}



const KEY_SYNC_FREQUENCY = "vk_sync_frequency";

export async function getSyncFrequency(): Promise<SyncFrequency> {
  const v = await AsyncStorage.getItem(KEY_SYNC_FREQUENCY);
  if (v && isSyncFrequency(v)) return v;
  return DEFAULT_SYNC_FREQUENCY;
}

export async function setSyncFrequency(freq: SyncFrequency): Promise<void> {
  await AsyncStorage.setItem(KEY_SYNC_FREQUENCY, freq);
}


export function syncFrequencyIntervalMs(freq: SyncFrequency): number | null {
  switch (freq) {
    case "off":
    case "manual":
      return null;
    case "1":
      return 60 * 1000;
    case "5":
      return 5 * 60 * 1000;
    case "15":
      return 15 * 60 * 1000;
  }
}

export async function getStoredWalletAddress(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(KEY_WALLET_ADDRESS);
  if (!raw) return null;
  return decryptDeviceValue(raw);
}

export async function setStoredWalletAddress(address: string | null): Promise<void> {
  if (address) {
    const enc = await encryptDeviceValue(address);
    if (enc) await AsyncStorage.setItem(KEY_WALLET_ADDRESS, enc);else
    await AsyncStorage.removeItem(KEY_WALLET_ADDRESS);
  } else {
    await AsyncStorage.removeItem(KEY_WALLET_ADDRESS);
  }
}

export async function getStoredCid(address: string): Promise<string | null> {
  const raw = await AsyncStorage.getItem(storageKeyCid(address));
  if (!raw) return null;
  return decryptDeviceValue(raw);
}

export async function setStoredCid(address: string, cid: string | null): Promise<void> {
  if (cid) {
    const enc = await encryptDeviceValue(cid);
    if (enc) await AsyncStorage.setItem(storageKeyCid(address), enc);else
    await AsyncStorage.removeItem(storageKeyCid(address));
  } else {
    await AsyncStorage.removeItem(storageKeyCid(address));
  }
}

export async function getStoredLastUpdatedAt(address: string): Promise<number> {
  const raw = await AsyncStorage.getItem(storageKeyLastUpdatedAt(address));
  if (!raw) return 0;
  const dec = await decryptDeviceValue(raw);
  return dec ? parseInt(dec, 10) : 0;
}

export async function setStoredLastUpdatedAt(address: string, ts: number): Promise<void> {
  const enc = await encryptDeviceValue(String(ts));
  if (enc) await AsyncStorage.setItem(storageKeyLastUpdatedAt(address), enc);
}

export async function getStoredBackup(address: string): Promise<string | null> {
  return AsyncStorage.getItem(storageKeyBackup(address));
}

export async function setStoredBackup(address: string, payload: string | null): Promise<void> {
  if (payload) await AsyncStorage.setItem(storageKeyBackup(address), payload);else
  await AsyncStorage.removeItem(storageKeyBackup(address));
}



const MERGE_BASE_PREFIX = "vault-keeper-merge-base-";

function mergeBaseKey(address: string): string {
  return `${MERGE_BASE_PREFIX}${address.toLowerCase()}`;
}

export async function getMergeBase(address: string): Promise<import("@vaultkeepr/core").Vault | null> {
  const raw = await AsyncStorage.getItem(mergeBaseKey(address));
  if (!raw) return null;
  try {return JSON.parse(raw);} catch {return null;}
}

export async function setMergeBase(address: string, vault: import("@vaultkeepr/core").Vault): Promise<void> {
  await AsyncStorage.setItem(mergeBaseKey(address), JSON.stringify(vault));
}