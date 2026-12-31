import {
  encryptAndFragmentDocument,
  reassembleAndDecryptDocument } from
"@vaultkeepr/core";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

const FILE_KEY_LENGTH = 32;
const WRAP_NONCE_LENGTH = 24;
const FILE_KEY_WRAP_INFO = utf8ToBytes("vaultkeepr-cloud-file-key-wrap-v1");

/**
 * A cloud file uploaded before the per-file key existed is encrypted directly
 * with the vault master key. Sharing it would hand that master key to the
 * recipient, so sharing fails closed until the file is re-uploaded.
 */
export class CloudFileKeyMigrationRequiredError extends Error {
  constructor() {
    super("CLOUD_FILE_KEY_MIGRATION_REQUIRED");
    this.name = "CloudFileKeyMigrationRequiredError";
  }
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

export function getAdaptiveFragmentCount(fileSize: number): number {
  if (fileSize < 5 * 1024 * 1024) return 4;
  if (fileSize < 15 * 1024 * 1024) return 8;
  return 12;
}

/** Wrapping key derived from the master key; never stored or exported. */
export function deriveCloudFileWrapKey(masterKey: Uint8Array): Uint8Array {
  return hkdf(sha256, masterKey, undefined, FILE_KEY_WRAP_INFO, FILE_KEY_LENGTH);
}

/** Wraps a per-file key under the master key. Stored beside the CloudFile. */
export function wrapCloudFileKey(
fileKey: Uint8Array,
masterKey: Uint8Array)
: string {
  const nonce = randomBytes(WRAP_NONCE_LENGTH);
  const ciphertext = xchacha20poly1305(deriveCloudFileWrapKey(masterKey), nonce).encrypt(fileKey);
  return bytesToHex(concatBytes(nonce, ciphertext));
}

export function unwrapCloudFileKey(
wrappedKeyHex: string,
masterKey: Uint8Array)
: Uint8Array {
  const raw = hexToBytes(wrappedKeyHex);
  if (raw.length !== WRAP_NONCE_LENGTH + FILE_KEY_LENGTH + 16) {
    throw new Error("INVALID_WRAPPED_FILE_KEY");
  }
  const nonce = raw.slice(0, WRAP_NONCE_LENGTH);
  const ciphertext = raw.slice(WRAP_NONCE_LENGTH);
  return xchacha20poly1305(deriveCloudFileWrapKey(masterKey), nonce).decrypt(ciphertext);
}

/**
 * Per-file key as hex, for a share payload. Throws for legacy files instead of
 * falling back to the master key, which must stay internal.
 */
export function resolveCloudFileKeyHex(
file: { wrappedKey?: string },
masterKeyHex: string)
: string {
  if (!file.wrappedKey) throw new CloudFileKeyMigrationRequiredError();
  return bytesToHex(unwrapCloudFileKey(file.wrappedKey, hexToBytes(masterKeyHex)));
}

export async function encryptCloudFile(
data: Uint8Array,
masterKey: Uint8Array)
: Promise<{
  fragments: Uint8Array[];
  nonce: string;
  contentHash: string;
  fragmentCount: number;
  wrappedKey: string;
}> {
  const fragmentCount = getAdaptiveFragmentCount(data.length);
  const contentHash = bytesToHex(sha256(data));
  const fileKey = randomBytes(FILE_KEY_LENGTH);
  const result = await encryptAndFragmentDocument(data, fileKey, fragmentCount);
  const wrappedKey = wrapCloudFileKey(fileKey, masterKey);

  return {
    ...result,
    contentHash,
    fragmentCount,
    wrappedKey
  };
}

/**
 * Owner read. With `wrappedKeyHex` the per-file key is unwrapped from the
 * master key; without it the legacy master-key encryption is used.
 */
export async function decryptCloudFile(
fragments: Uint8Array[],
nonce: string,
masterKey: Uint8Array,
wrappedKeyHex?: string)
: Promise<Uint8Array> {
  const key = wrappedKeyHex ? unwrapCloudFileKey(wrappedKeyHex, masterKey) : masterKey;
  return reassembleAndDecryptDocument(fragments, nonce, key);
}

/** Recipient read: decrypts with the per-file key carried by a share payload. */
export async function decryptCloudFileWithKey(
fragments: Uint8Array[],
nonce: string,
fileKey: Uint8Array)
: Promise<Uint8Array> {
  return reassembleAndDecryptDocument(fragments, nonce, fileKey);
}
