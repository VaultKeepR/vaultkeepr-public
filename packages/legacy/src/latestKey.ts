import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { isValidClaimSecret } from "./claimSecret";

// Opaque lookup key of the "latest synced vault" pointer. It is derived one-way from the claim secret the heir
// already holds in the URL fragment, so only that heir can ask for the latest CID and the server never sees the
// secret. A second domain-separated hash is what the server stores, so a copy of its data cannot be replayed as a
// lookup key.
const LATEST_KEY_INFO = "vaultkeepr-legacy-latest-v1";
const LATEST_STORE_INFO = "vaultkeepr-legacy-latest-store-v1";

export function deriveLegacyLatestKey(secret: string): string {
  if (!isValidClaimSecret(secret)) throw new Error("Invalid claim secret");
  const normalized = secret.replace(/^0x/, "").toLowerCase();
  return bytesToHex(sha256(utf8ToBytes(`${LATEST_KEY_INFO}:${normalized}`)));
}

export function isLegacyLatestKey(key: string): boolean {
  return typeof key === "string" && /^[0-9a-f]{64}$/.test(key);
}

export function hashLegacyLatestKey(key: string): string {
  if (!isLegacyLatestKey(key)) throw new Error("Invalid legacy latest key");
  return bytesToHex(sha256(utf8ToBytes(`${LATEST_STORE_INFO}:${key}`)));
}
