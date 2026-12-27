




import { split, combine } from "shamir-secret-sharing";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { randomBytes } from "@noble/ciphers/utils.js";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { utf8ToBytes, bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import {
  encryptVault,
  decryptVault,
  generateMasterKey,
  parseVault,
  serializeVault,
  secureWipe,
  type Vault,
  type EncryptedVault,
  type EncryptedFragmentPayload,
  type FragmentedConfig,
  FRAGMENTED_DEFAULT_THRESHOLD,
  FRAGMENTED_DEFAULT_TOTAL } from
"@vaultkeepr/core";

const KEY_LENGTH = 32;
const NONCE_LENGTH = 24;
const FRAGMENT_PAYLOAD_VERSION = 5;
const AUTH_TAG_LENGTH = 16;
const HKDF_INFO = utf8ToBytes("vaultkeepr-v5-fragmented-recovery");


export function computeLookupIdHash(recoveryId: string): string {
  const bytes = utf8ToBytes(recoveryId);
  const hash = sha256(bytes);
  return bytesToHex(hash);
}


function derivePartEncryptionKey(recoveryId: string, salt?: Uint8Array): Uint8Array {
  const input = utf8ToBytes(recoveryId);


  const hkdfSalt = salt ?? sha256(input);
  return hkdf(sha256, input, hkdfSalt, HKDF_INFO, KEY_LENGTH);
}


export function encryptFragment(
fragment: Uint8Array,
index: number,
recoveryId: string)
: EncryptedFragmentPayload {
  const key = derivePartEncryptionKey(recoveryId);
  const nonce = randomBytes(NONCE_LENGTH);
  const chacha = xchacha20poly1305(key, nonce);
  const ciphertext = chacha.encrypt(fragment);
  return {
    version: 5,
    fragmentIndex: index,
    ciphertext: bytesToHex(ciphertext),
    nonce: bytesToHex(nonce)
  };
}


export function decryptFragment(
encrypted: EncryptedFragmentPayload,
recoveryId: string)
: Uint8Array {
  if ((encrypted as {version?: unknown;}).version !== FRAGMENT_PAYLOAD_VERSION) {
    throw new Error(
      `Unsupported fragment payload version: ${(encrypted as {version?: unknown;}).version}`
    );
  }
  const key = derivePartEncryptionKey(recoveryId);
  const nonce = hexToBytes(encrypted.nonce);
  if (nonce.length !== NONCE_LENGTH) {
    throw new Error("Invalid fragment payload: nonce must be 24 bytes");
  }
  const ciphertext = hexToBytes(encrypted.ciphertext);
  if (ciphertext.length < AUTH_TAG_LENGTH) {
    throw new Error("Invalid fragment payload: ciphertext shorter than the auth tag");
  }
  const chacha = xchacha20poly1305(key, nonce);
  return chacha.decrypt(ciphertext);
}


export const DEFAULT_FRAGMENTED_CONFIG: FragmentedConfig = {
  threshold: FRAGMENTED_DEFAULT_THRESHOLD,
  total: FRAGMENTED_DEFAULT_TOTAL,
  distribution: {
    device: 0,
    ipfs: 1,
    contact: 2,
    smartcontract: 3,
    api: 4
  }
};

export interface CreateFragmentedResult {
  masterKey: Uint8Array;
  encryptedVault: EncryptedVault;
  fragments: Uint8Array[];
  lookupIdHash: string;
  config: FragmentedConfig;
}




export async function createFragmentedVault(
vault: Vault,
recoveryId: string,
config: FragmentedConfig = DEFAULT_FRAGMENTED_CONFIG)
: Promise<CreateFragmentedResult> {
  const masterKey = generateMasterKey();
  const plaintext = serializeVault(vault);
  const encryptedVault = encryptVault(plaintext, masterKey, { wipeKeyAfterUse: false });

  const fragments = await split(
    masterKey,
    config.total,
    config.threshold
  );

  const lookupIdHash = computeLookupIdHash(recoveryId);

  return {
    masterKey,
    encryptedVault,
    fragments,
    lookupIdHash,
    config
  };
}




export function encryptFragmentsForStorage(
fragments: Uint8Array[],
recoveryId: string,
indices: number[])
: EncryptedFragmentPayload[] {
  return indices.map((i) => encryptFragment(fragments[i], i, recoveryId));
}




export async function combineFragmentsAndDecrypt(
fragments: Uint8Array[],
encryptedVault: EncryptedVault,
threshold: number)
: Promise<Vault> {
  if (fragments.length < threshold) {
    throw new Error(`At least ${threshold} parts required, received ${fragments.length}`);
  }
  const masterKey = await combine(fragments.slice(0, threshold));
  try {
    const plaintext = decryptVault(encryptedVault, masterKey, { wipeKeyAfterUse: false });
    if (typeof plaintext !== "string") {
      throw new Error("Expected string payload but got binary in fragmented recovery");
    }
    return parseVault(plaintext as string);
  } finally {
    secureWipe(masterKey);
  }
}


export function generateRecoveryId(): string {
  const bytes = randomBytes(16);
  return bytesToHex(bytes);
}

export interface FragmentedManifest {
  version: number;
  lookupIdHash: string;
  vaultCid: string;
  threshold: number;
  total: number;
  partCids: Record<number, string>;
  updatedAt: number;
}

export function computeAaLookupIdHash(recoveryId: string, aaAddress: string): string {
  return computeLookupIdHash(`${recoveryId}:${aaAddress.toLowerCase()}`);
}

export function fragmentedLookupCandidates(
recoveryId: string,
aaAddress: string | null | undefined)
: string[] {
  const legacy = computeLookupIdHash(recoveryId);
  if (!aaAddress?.trim()) return [legacy];
  const aa = computeAaLookupIdHash(recoveryId, aaAddress.trim());
  return aa === legacy ? [aa] : [aa, legacy];
}

const AA_ADDRESS_RE = /^0x[0-9a-f]{40}$/;

export function fragmentedLookupCandidatesForAddresses(
recoveryId: string,
aaAddresses: Array<string | null | undefined>)
: string[] {
  const seen = new Set<string>();
  const candidates: string[] = [];
  for (const raw of aaAddresses) {
    const normalized = raw?.trim().toLowerCase() ?? "";
    if (!AA_ADDRESS_RE.test(normalized)) continue;
    const hash = computeAaLookupIdHash(recoveryId, normalized);
    if (seen.has(hash)) continue;
    seen.add(hash);
    candidates.push(hash);
  }
  const legacy = computeLookupIdHash(recoveryId);
  if (!seen.has(legacy)) candidates.push(legacy);
  return candidates;
}

export type FragmentedManifestLookupResult =
  | { ok: true; lookupIdHash: string; manifest: FragmentedManifest; candidates: string[] }
  | { ok: false; reason: "not-found"; candidates: string[] }
  | { ok: false; reason: "http-error"; status: number; error: string; lookupIdHash: string; candidates: string[] };

export async function findFragmentedManifest(
candidates: string[],
fetchManifest: (lookupIdHash: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>)
: Promise<FragmentedManifestLookupResult> {
  for (const lookupIdHash of candidates) {
    const res = await fetchManifest(lookupIdHash);
    if (res.ok) {
      const manifest = await res.json() as FragmentedManifest;
      return { ok: true, lookupIdHash, manifest, candidates };
    }
    if (res.status !== 404) {
      let error = "";
      try {
        const data = await res.json() as { error?: unknown };
        if (typeof data?.error === "string") error = data.error;
      } catch {}
      return { ok: false, reason: "http-error", status: res.status, error, lookupIdHash, candidates };
    }
  }
  return { ok: false, reason: "not-found", candidates };
}
