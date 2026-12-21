import { bytesToHex, hexToBytes } from "@vaultkeepr/core";

const DB_NAME = "vaultkeepr";
const STORE_NAME = "vault";
const KEY = "deviceFragment";

export interface StoredDeviceFragment {
  lookupIdHash: string;
  fragmentIndex: number;
  hex: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txRead<T>(db: IDBDatabase, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = run(tx.objectStore(STORE_NAME));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onabort = () => reject(tx.error ?? req.error);
  });
}

function txWrite(db: IDBDatabase, run: (store: IDBObjectStore) => IDBRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    run(tx.objectStore(STORE_NAME));
    tx.onerror = () => reject(tx.error);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? tx.error);
  });
}

export async function saveDeviceFragment(
  fragment: Uint8Array,
  fragmentIndex: number,
  lookupIdHash: string
): Promise<void> {
  const db = await openDb();
  try {
    const payload: StoredDeviceFragment = {
      lookupIdHash,
      fragmentIndex,
      hex: bytesToHex(fragment)
    };
    await txWrite(db, (store) => store.put(payload, KEY));
  } finally {
    db.close();
  }
}

export async function getStoredDeviceFragment(): Promise<StoredDeviceFragment | null> {
  const db = await openDb();
  try {
    const result = await txRead<StoredDeviceFragment | undefined>(db, (store) => store.get(KEY));
    return result ?? null;
  } finally {
    db.close();
  }
}

export async function getDeviceFragment(lookupIdHash: string): Promise<Uint8Array | null> {
  const stored = await getStoredDeviceFragment();
  if (!stored || stored.lookupIdHash.toLowerCase() !== lookupIdHash.toLowerCase()) return null;
  try {
    return hexToBytes(`0x${stored.hex.replace(/^0x/, "")}`);
  } catch {
    return null;
  }
}

export async function clearDeviceFragment(): Promise<void> {
  const db = await openDb();
  try {
    await txWrite(db, (store) => store.delete(KEY));
  } finally {
    db.close();
  }
}
