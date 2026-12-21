import { secp256k1 } from "@noble/curves/secp256k1.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { randomBytes } from "@noble/ciphers/utils.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { isAddress, type Address } from "viem";
import { getPublicKeyFromPrivate } from "./envelope";

// A claim secret is the one-time value handed to an heir who has no key pair we know of. It derives, on the heir's
// own device, the account key that decrypts the legacy envelope and (for an heir designated by email only) the
// account address registered on-chain. The derivation is deterministic so both sides reach the same key from the
// secret alone, and it reuses the ECDH envelope already used for address-designated heirs.
export const CLAIM_SECRET_VERSION = 1;
const CLAIM_KEY_INFO = "vaultkeepr-legacy-claim-key-v1";
const CLAIM_LINK_PREFIX = "base64url(";
const CLAIM_LINK_SUFFIX = ")";
const SECRET_BYTES = 32;

export interface LegacyClaimLink {
  version: number;
  ownerAddress: Address;
  /** The account registered on-chain for this heir: their own address, or the one derived from the secret. */
  beneficiaryAddress?: Address;
  secret: string;
}

/** A fresh claim secret: 32 random bytes, hex encoded. */
export function generateClaimSecret(): string {
  return bytesToHex(randomBytes(SECRET_BYTES));
}

export function isValidClaimSecret(secret: string): boolean {
  const hex = secret.replace(/^0x/, "");
  if (hex.length !== SECRET_BYTES * 2) return false;
  return /^[0-9a-fA-F]+$/.test(hex);
}

/**
 * The account private key an heir derives from a claim secret. HKDF with a counter keeps the result inside the
 * curve order while staying reproducible: both sides run the same loop.
 */
export function deriveClaimPrivateKey(secret: string): string {
  if (!isValidClaimSecret(secret)) {
    throw new Error("Invalid claim secret");
  }
  const ikm = hexToBytes(secret.replace(/^0x/, ""));
  for (let counter = 0; counter < 256; counter++) {
    const info = utf8ToBytes(`${CLAIM_KEY_INFO}:${counter}`);
    const candidate = hkdf(sha256, ikm, undefined, info, 32);
    try {
      secp256k1.getPublicKey(candidate, true);
      // A `0x` prefix keeps the value usable directly as a viem account key.
      return `0x${bytesToHex(candidate)}`;
    } catch {}
  }
  throw new Error("Unable to derive a claim key from this secret");
}

export function claimPublicKey(secret: string): string {
  return getPublicKeyFromPrivate(deriveClaimPrivateKey(secret));
}

function toBase64Url(input: string): string {
  const bytes = utf8ToBytes(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** The link an owner hands to an heir: the owner address plus the claim secret, both in the URL fragment. */
export function generateClaimLink(
  baseUrl: string,
  ownerAddress: Address,
  secret: string,
  beneficiaryAddress?: Address,
): string {
  if (!isAddress(ownerAddress)) throw new Error("Invalid owner address");
  if (!isValidClaimSecret(secret)) throw new Error("Invalid claim secret");
  if (beneficiaryAddress && !isAddress(beneficiaryAddress)) throw new Error("Invalid beneficiary address");
  const payload: LegacyClaimLink = { version: CLAIM_SECRET_VERSION, ownerAddress, secret };
  if (beneficiaryAddress) payload.beneficiaryAddress = beneficiaryAddress;
  const url = `${baseUrl.replace(/\/$/, "")}/legacy/claim`;
  return `${url}#${CLAIM_LINK_PREFIX}${toBase64Url(JSON.stringify(payload))}${CLAIM_LINK_SUFFIX}`;
}

/** Reads a claim link (full URL or its fragment). Null when the payload is malformed or incomplete. */
export function parseClaimLink(linkOrHash: string): LegacyClaimLink | null {
  if (!linkOrHash) return null;
  let fragment = linkOrHash.trim();
  const hashIndex = fragment.indexOf("#");
  if (hashIndex >= 0) fragment = fragment.slice(hashIndex + 1);
  fragment = decodeURIComponent(fragment);
  if (!fragment.startsWith(CLAIM_LINK_PREFIX) || !fragment.endsWith(CLAIM_LINK_SUFFIX)) return null;
  const body = fragment.slice(CLAIM_LINK_PREFIX.length, -CLAIM_LINK_SUFFIX.length);
  try {
    const parsed = JSON.parse(fromBase64Url(body)) as Partial<LegacyClaimLink>;
    if (!parsed || typeof parsed.ownerAddress !== "string" || typeof parsed.secret !== "string") return null;
    if (!isAddress(parsed.ownerAddress)) return null;
    if (!isValidClaimSecret(parsed.secret)) return null;
    if (parsed.beneficiaryAddress !== undefined && !isAddress(parsed.beneficiaryAddress)) return null;
    return {
      version: typeof parsed.version === "number" ? parsed.version : CLAIM_SECRET_VERSION,
      ownerAddress: parsed.ownerAddress,
      beneficiaryAddress: parsed.beneficiaryAddress,
      secret: parsed.secret,
    };
  } catch {
    return null;
  }
}
