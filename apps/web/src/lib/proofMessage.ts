/**
 * Owner proofs. A proof is a signature made by the account key at the moment of the request, over a message
 * that names the account, the action and the time. The server accepts it only within PROOF_WINDOW_MS of its
 * own clock. Nothing that proves the owner is stored or reused. The client writes the same format
 * (apps/extension/background-src/proof.js); the example in both test files pins it.
 */
export const PROOF_PREFIX = "VaultKeepR";
export const PROOF_WINDOW_MS = 5 * 60 * 1000;

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
const ACTION_PATTERN = /^[a-z][a-z0-9-]{1,31}$/;
const TIME_PATTERN = /^\d{1,16}$/;

export interface ParsedProof {
  address: string;
  action: string;
  timestampMs: number;
}

export function formatProofMessage(address: string, action: string, timestampMs: number): string {
  return `${PROOF_PREFIX}:${address}:${action}:${timestampMs}`;
}

/** Strict parse. Anything else (including the legacy two-part message) returns null. */
export function parseProofMessage(message: string): ParsedProof | null {
  const parts = message.split(":");
  if (parts.length !== 4 || parts[0] !== PROOF_PREFIX) return null;
  const [, address, action, time] = parts;
  if (!ADDRESS_PATTERN.test(address) || !ACTION_PATTERN.test(action) || !TIME_PATTERN.test(time)) return null;
  return { address, action, timestampMs: Number(time) };
}

/** True when the time is within the window on either side (clock skew). */
export function isFreshProof(timestampMs: number, nowMs: number = Date.now()): boolean {
  return Math.abs(nowMs - timestampMs) <= PROOF_WINDOW_MS;
}
