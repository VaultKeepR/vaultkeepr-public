import type { VaultStore, StoredVaultBlob } from "./store";

const DB_NAME = "vaultkeepr";
const STORE_NAME = "vault";
const KEY = "vault";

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
    const req = run(tx.objectStore(STORE_NAME));
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? req.error);
  });
}

export function createIndexedDbVaultStore(): VaultStore {
  return {
    async get() {
      const db = await openDb();
      try {
        const result = await txRead<StoredVaultBlob | undefined>(db, (s) => s.get(KEY));
        return result ?? null;
      } finally {
        db.close();
      }
    },
    async put(blob) {
      const db = await openDb();
      try {
        await txWrite(db, (s) => s.put(blob, KEY));
      } finally {
        db.close();
      }
    },
    async clear() {
      const db = await openDb();
      try {
        await txWrite(db, (s) => s.delete(KEY));
      } finally {
        db.close();
      }
    }
  };
}