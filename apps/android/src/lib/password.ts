function pickOne(s: string): string {
  return s[Math.floor(crypto.getRandomValues(new Uint8Array(1))[0] / 256 * s.length) % s.length];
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
  const arr = new Uint8Array(Math.max(0, remaining));
  crypto.getRandomValues(arr);
  const rest = Array.from(arr, (b) => pool[b % pool.length]);
  const combined = [...guaranteed, ...rest];
  for (let i = combined.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint8Array(1))[0] % (i + 1);
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }
  return combined.join("");
}


export { generatePassphrase } from "@vaultkeepr/core";
export type { GeneratePassphraseOptions } from "@vaultkeepr/core";