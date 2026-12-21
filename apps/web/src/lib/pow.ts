const POW_DIFFICULTY = 5;
const POW_PREFIX_V1 = "vk-pow-v1";
const POW_PREFIX_V2 = "vk-pow-v2";

export interface PowChallenge {
  timestamp: number;
  nonce: number;
  hash: string;
}

export interface ServerPowChallenge {
  token: string;
  timestamp: number;
  difficulty: number;
  hmac: string;
}

export interface SolvedPow {
  token: string;
  timestamp: number;
  hmac: string;
  nonce: number;
  hash: string;
}

async function sha256Hex(data: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(data)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function fetchPowChallenge(apiBase?: string): Promise<ServerPowChallenge> {
  const base = apiBase?.replace(/\/$/, "") ?? "";
  const res = await fetch(`${base}/api/pow/challenge`, { cache: "no-store" });
  if (!res.ok) throw new Error(`PoW challenge fetch failed: ${res.status}`);
  return res.json();
}

export async function solvePowChallenge(challenge: ServerPowChallenge): Promise<SolvedPow> {
  const { token, timestamp, difficulty, hmac } = challenge;
  const target = "0".repeat(difficulty);
  let nonce = 0;

  // eslint-disable-next-line no-constant-condition -- PoW loop: exits via return when the hash meets the target
  while (true) {
    const data = `${POW_PREFIX_V2}:${token}:${timestamp}:${nonce}`;
    const hash = await sha256Hex(data);

    if (hash.startsWith(target)) {
      return { token, timestamp, hmac, nonce, hash };
    }

    nonce++;

    if (nonce > 10_000_000) {
      throw new Error("PoW timeout");
    }

    if (nonce % 5000 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
}

export async function solvePow(): Promise<PowChallenge> {
  const timestamp = Date.now();
  let nonce = 0;
  const target = "0".repeat(POW_DIFFICULTY);

  // eslint-disable-next-line no-constant-condition -- PoW loop: exits via return when the hash meets the target
  while (true) {
    const data = `${POW_PREFIX_V1}:${timestamp}:${nonce}`;
    const hash = await sha256Hex(data);

    if (hash.startsWith(target)) {
      return { timestamp, nonce, hash };
    }

    nonce++;

    if (nonce > 10_000_000) {
      throw new Error("PoW timeout");
    }

    if (nonce % 5000 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
}
