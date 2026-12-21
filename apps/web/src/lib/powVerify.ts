import { createHash, createHmac } from "node:crypto";

const POW_EXPIRY_MS = 10 * 60 * 1000;
const POW_DIFFICULTY = 5;
const POW_DIFFICULTY_V2 = 5;
const POW_CHALLENGE_TTL_MS = 10 * 60 * 1000;
const POW_PREFIX_V1 = "vk-pow-v1";

export function verifyPow(challenge: PowChallengeLike): boolean {
  const { timestamp, nonce, hash } = challenge;

  const now = Date.now();
  if (now - timestamp > POW_EXPIRY_MS || timestamp > now + 60000) {
    return false;
  }

  const data = `${POW_PREFIX_V1}:${timestamp}:${nonce}`;
  const computedHash = createHash("sha256").update(data).digest("hex");

  if (computedHash !== hash) {
    return false;
  }

  const target = "0".repeat(POW_DIFFICULTY);
  return computedHash.startsWith(target);
}

export interface PowChallengeLike {
  timestamp: number;
  nonce: number;
  hash: string;
}

export function verifyPowChallenge(
token: string,
timestamp: number,
hmac: string,
nonce: number,
hash: string)
: {valid: boolean;reason?: string;} {
  const now = Date.now();
  if (now - timestamp > POW_CHALLENGE_TTL_MS || timestamp > now + 60_000) {
    return { valid: false, reason: "challenge expired" };
  }

  const secret = process.env.POW_HMAC_SECRET?.trim();
  if (!secret || secret.length < 32) {
    return { valid: false, reason: "server misconfigured" };
  }
  const expectedHmac = createHmac("sha256", secret).
  update(`${token}:${timestamp}`).
  digest("hex");

  if (expectedHmac.length !== hmac.length) {
    return { valid: false, reason: "invalid hmac" };
  }
  let diff = 0;
  for (let i = 0; i < expectedHmac.length; i++) {
    diff |= expectedHmac.charCodeAt(i) ^ hmac.charCodeAt(i);
  }
  if (diff !== 0) {
    return { valid: false, reason: "invalid hmac" };
  }

  const data = `vk-pow-v2:${token}:${timestamp}:${nonce}`;
  const computedHash = createHash("sha256").update(data).digest("hex");

  if (computedHash !== hash) {
    return { valid: false, reason: "hash mismatch" };
  }

  const target = "0".repeat(POW_DIFFICULTY_V2);
  if (!computedHash.startsWith(target)) {
    return { valid: false, reason: "insufficient difficulty" };
  }

  return { valid: true };
}
