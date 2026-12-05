const BYTE_RANGE = 256;

/**
 * Uniform integer in `[0, bound)` drawn from `crypto.getRandomValues`.
 *
 * Rejection sampling: any byte at or above the largest multiple of `bound`
 * below 256 is discarded, so the remaining bytes map to every value exactly
 * once. A plain `byte % bound` is biased whenever `bound` does not divide 256
 * (258/256/62/25 are all in that case here), which CodeQL reports as
 * js/biased-cryptographic-random.
 */
export function randomBelow(bound: number): number {
  if (!Number.isInteger(bound) || bound <= 0 || bound > BYTE_RANGE) {
    throw new RangeError(`randomBelow: bound must be an integer in [1, ${BYTE_RANGE}]`);
  }
  const limit = BYTE_RANGE - BYTE_RANGE % bound;
  const buf = new Uint8Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % bound;
  }
}

function pickOne(s: string): string {
  return s[randomBelow(s.length)];
}

export function generatePassword(opts?: {
  length?: number;
  upper?: boolean;
  lower?: boolean;
  numbers?: boolean;
  symbols?: boolean;
}): string {
  const { length = 20, upper = true, lower = true, numbers = true, symbols = true } = opts ?? {};
  const U = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const L = "abcdefghijklmnopqrstuvwxyz";
  const N = "0123456789";
  const S = "!@#$%&*+-=?";
  let pool = "";
  if (upper) pool += U;
  if (lower) pool += L;
  if (numbers) pool += N;
  if (symbols) pool += S;
  if (!pool) pool = L + N;
  const guaranteed: string[] = [];
  if (upper) guaranteed.push(pickOne(U));
  if (lower) guaranteed.push(pickOne(L));
  if (numbers) guaranteed.push(pickOne(N));
  if (symbols) guaranteed.push(pickOne(S));
  const remaining = length - guaranteed.length;
  const rest: string[] = [];
  for (let i = 0; i < Math.max(0, remaining); i++) {
    rest.push(pool[randomBelow(pool.length)]);
  }
  const combined = [...guaranteed, ...rest];
  for (let i = combined.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1);
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }
  return combined.join("");
}


export { generatePassphrase } from "@vaultkeepr/core";
export type { GeneratePassphraseOptions } from "@vaultkeepr/core";
