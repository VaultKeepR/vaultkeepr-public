import { decryptVault, encryptVault } from "@vaultkeepr/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";

const LOCAL_KEY_INFO = "vaultkeepr-legacy-local-v1";

function deriveLocalKey(masterKey: Uint8Array): Uint8Array {
  const info = utf8ToBytes(LOCAL_KEY_INFO);
  const input = new Uint8Array(masterKey.length + info.length);
  input.set(masterKey);
  input.set(info, masterKey.length);
  return sha256(input);
}

interface StoredEnvelope {
  v: 1;
  ciphertext: string;
  nonce: string;
  commitment?: string;
  version: number;
}

/** Encrypts a JSON-serializable value with the unlocked vault's master key. */
export function encryptLegacyLocalValue(masterKey: Uint8Array | null, value: unknown): string {
  if (!masterKey || masterKey.length === 0) throw new Error("legacy-local-key-unavailable");
  const key = deriveLocalKey(masterKey);
  const encrypted = encryptVault(JSON.stringify(value), key, { wipeKeyAfterUse: false });
  return JSON.stringify({ v: 1, ...encrypted });
}

/**
 * Reads an encrypted legacy value. Plain JSON from an older build is still
 * accepted for a one-way migration read; the next write stores it encrypted.
 */
export function decryptLegacyLocalValue<T>(masterKey: Uint8Array | null, raw: string): T | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const candidate = parsed as Partial<StoredEnvelope>;
      if (candidate.v === 1 && typeof candidate.ciphertext === "string" && typeof candidate.nonce === "string") {
        if (!masterKey || masterKey.length === 0) return null;
        const key = deriveLocalKey(masterKey);
        const plaintext = decryptVault(
          {
            ciphertext: candidate.ciphertext,
            nonce: candidate.nonce,
            commitment: candidate.commitment,
            version: typeof candidate.version === "number" ? candidate.version : 3
          },
          key,
          { wipeKeyAfterUse: false }
        );
        const text = typeof plaintext === "string" ? plaintext : new TextDecoder().decode(plaintext);
        return JSON.parse(text) as T;
      }
      return parsed as T;
    }
    return null;
  } catch {
    return null;
  }
}

export function readLegacyLocalObject<T>(key: string, masterKey: Uint8Array | null): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return decryptLegacyLocalValue<T>(masterKey, raw);
  } catch {
    return null;
  }
}

export function writeLegacyLocalObject(key: string, masterKey: Uint8Array | null, value: unknown): boolean {
  try {
    if (!masterKey || masterKey.length === 0) return false;
    const payload = encryptLegacyLocalValue(masterKey, value);
    localStorage.setItem(key, payload);
    return true;
  } catch {
    return false;
  }
}
