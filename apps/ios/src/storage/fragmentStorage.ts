



import * as Keychain from "react-native-keychain";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

const KEYCHAIN_SERVICE_PREFIX = "vaultKeeperFragment";
const LOOKUP_IDS_KEY = "vaultKeeperFragmentLookupIds";

function keychainService(lookupIdHash: string): string {
  return `${KEYCHAIN_SERVICE_PREFIX}-${lookupIdHash}`;
}


export async function saveDeviceFragment(
lookupIdHash: string,
fragment: Uint8Array,
fragmentIndex: number)
: Promise<void> {
  const hex = bytesToHex(fragment);
  const payload = JSON.stringify({ fragmentIndex, hex });
  await Keychain.setGenericPassword("fragment", payload, {
    service: keychainService(lookupIdHash),
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  });
  const ids = await getStoredLookupIds();
  if (!ids.includes(lookupIdHash)) {
    ids.push(lookupIdHash);
    await AsyncStorage.setItem(LOOKUP_IDS_KEY, JSON.stringify(ids));
  }
}


export async function getDeviceFragment(lookupIdHash: string): Promise<{fragment: Uint8Array;index: number;} | null> {
  const result = await Keychain.getGenericPassword({
    service: keychainService(lookupIdHash)
  });
  if (result === false) return null;
  try {
    const { fragmentIndex, hex } = JSON.parse(result.password) as {fragmentIndex: number;hex: string;};
    return { fragment: hexToBytes(hex), index: fragmentIndex };
  } catch {
    return null;
  }
}


export async function getStoredLookupIds(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(LOOKUP_IDS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}


export async function removeDeviceFragment(lookupIdHash: string): Promise<void> {
  try {
    await Keychain.resetGenericPassword({ service: keychainService(lookupIdHash) });
  } catch {

  }
  const ids = await getStoredLookupIds();
  const next = ids.filter((id) => id !== lookupIdHash);
  if (next.length !== ids.length) {
    await AsyncStorage.setItem(LOOKUP_IDS_KEY, JSON.stringify(next));
  }
}