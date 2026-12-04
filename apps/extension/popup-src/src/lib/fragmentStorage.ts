


import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

const STORAGE_KEY = "vaultkeeper-fragmented-device";

export interface StoredDeviceFragment {
  fragmentHex: string;
  index: number;
  lookupIdHash: string;
  threshold: number;
  total: number;
}

export function saveDeviceFragment(
fragment: Uint8Array,
index: number,
lookupIdHash: string,
threshold: number,
total: number)
: void {
  const data: StoredDeviceFragment = {
    fragmentHex: bytesToHex(fragment),
    index,
    lookupIdHash,
    threshold,
    total
  };
  chrome.storage.local.set({ [STORAGE_KEY]: JSON.stringify(data) });
}




export async function getStoredDeviceFragmentAsync(): Promise<StoredDeviceFragment | null> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (r) => {
      const raw = r[STORAGE_KEY];
      if (!raw) {
        resolve(null);
        return;
      }
      try {
        const parsed = JSON.parse(raw as string) as StoredDeviceFragment;
        if (!parsed.fragmentHex || typeof parsed.index !== "number") {
          resolve(null);
          return;
        }
        resolve(parsed);
      } catch {
        resolve(null);
      }
    });
  });
}


export async function getDeviceFragment(lookupIdHash: string): Promise<{fragment: Uint8Array;} | null> {
  const stored = await getStoredDeviceFragmentAsync();
  if (!stored || stored.lookupIdHash !== lookupIdHash) return null;
  return { fragment: hexToBytes(stored.fragmentHex) };
}

export function hasDeviceFragment(): Promise<boolean> {
  return getStoredDeviceFragmentAsync().then((s) => s !== null);
}