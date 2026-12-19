import {
  buildPairUri,
  decryptFromPair,
  derivePairSecret,
  generatePairKeypair,
  parsePairPayload,
  type PairKeypair,
  type PairPayload
} from "@vaultkeepr/core";
import type { SyncTransport } from "./sync";
import type { VaultAccount } from "./identity";
import { stripTrailingSlashes } from "./text";
import {
  fetchFromIpfs,
  setIpfsGateways
} from "@vaultkeepr/ipfs";

// The public gateways retired direct HTTP access; pulls go through the project
// gateway first, as `background-src/vault-sync.js` does. A configured gateway
// (self-hosted node, test harness) wins, exactly as `@vaultkeepr/ipfs` does.
const configuredGateway =
  process.env.EXPO_PUBLIC_IPFS_GATEWAY ?? process.env.NEXT_PUBLIC_IPFS_GATEWAY;
if (configuredGateway) {
  setIpfsGateways([configuredGateway]);
} else {
  setIpfsGateways(["https://ipfs.vaultkeepr.xyz/ipfs"]);
}

/** Same default as the extension's pair flow and the agent CLI. */
export const DEFAULT_API_BASE = "https://app.vaultkeepr.xyz";

export type FetchLike = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export interface PairSession {
  sessionId: string;
  expiresAt: number;
}

export interface PairStatus {
  completed: boolean;
  expiresAt?: number;
  sourcePublicKeyHex?: string;
  encryptedPayload?: string;
}

export interface PairTransport {
  createSession(publicKeyHex: string, deviceName: string): Promise<PairSession>;
  /** `null` means the session is gone (expired, consumed or unknown). */
  pollStatus(sessionId: string): Promise<PairStatus | null>;
}

function trimBase(apiBase: string): string {
  return stripTrailingSlashes(apiBase);
}

/** Thin client over the existing `/api/pair` relay, unchanged (mode receive). */
export function createPairTransport(apiBase: string, fetchImpl: FetchLike): PairTransport {
  const base = trimBase(apiBase);
  return {
    async createSession(publicKeyHex: string, deviceName: string) {
      const res = await fetchImpl(`${base}/api/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicKeyHex, deviceName, mode: "receive" })
      });
      if (!res.ok) {
        throw new Error(`pairing session creation refused (HTTP ${res.status})`);
      }
      const body = (await res.json()) as Partial<PairSession>;
      if (typeof body.sessionId !== "string" || typeof body.expiresAt !== "number") {
        throw new Error("invalid pairing session response");
      }
      return { sessionId: body.sessionId, expiresAt: body.expiresAt };
    },
    async pollStatus(sessionId: string) {
      const res = await fetchImpl(
        `${base}/api/pair/${encodeURIComponent(sessionId)}/status`
      );
      if (res.status === 404 || res.status === 410) return null;
      if (!res.ok) {
        throw new Error(`pairing session status unreadable (HTTP ${res.status})`);
      }
      const body = (await res.json()) as Partial<PairStatus>;
      return {
        completed: body.completed === true,
        expiresAt: typeof body.expiresAt === "number" ? body.expiresAt : undefined,
        sourcePublicKeyHex:
          typeof body.sourcePublicKeyHex === "string" ? body.sourcePublicKeyHex : undefined,
        encryptedPayload:
          typeof body.encryptedPayload === "string" ? body.encryptedPayload : undefined
      };
    }
  };
}

/** Decrypts the sealed `PairPayload` with the private key of this session. */
export function openPairPayload(status: PairStatus, keypair: PairKeypair): PairPayload {
  if (typeof status.encryptedPayload !== "string" || status.encryptedPayload === "") {
    throw new Error("no vault received in the pairing session");
  }
  if (typeof status.sourcePublicKeyHex !== "string" || status.sourcePublicKeyHex === "") {
    throw new Error("pairing session without a source key");
  }
  const secret = derivePairSecret(keypair.privateKey, status.sourcePublicKeyHex);
  const json = decryptFromPair(status.encryptedPayload, secret);
  return parsePairPayload(json);
}

export function newPairKeypair(): PairKeypair {
  return generatePairKeypair();
}

export function pairUri(sessionId: string, publicKeyHex: string): string {
  return buildPairUri(sessionId, publicKeyHex);
}

/** Owner proof, same format as the extension (`background-src/proof.js`). */
export function formatProofMessage(address: string, action: string, nowMs: number): string {
  return `VaultKeepR:${address}:${action}:${nowMs}`;
}

export const CID_UPDATE_PREFIX = "VaultKeepR CID Update:";

export const CLI_SYNC_TIMEOUT_MS = 30_000;

async function fetchWithTimeout(
  fetchImpl: FetchLike,
  input: string,
  init: Parameters<FetchLike>[1] = {},
  timeoutMs: number = CLI_SYNC_TIMEOUT_MS
): Promise<Awaited<ReturnType<FetchLike>>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      const err = new Error("IPFS publication timed out");
      err.name = "TimeoutError";
      reject(err);
    }, timeoutMs);
  });
  try {
    return await Promise.race([fetchImpl(input, { ...init, signal: controller.signal }), timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

export interface HttpSyncTransportOptions {
  apiBase: string;
  account: VaultAccount;
  fetchImpl: FetchLike;
  now?: () => number;
}

/**
 * Sync transport over the existing API: the account pointer (`/api/vault-cid`)
 * and the managed IPFS upload (`/api/ipfs/upload`). No other endpoint, no new
 * protocol. Every request carries a dated owner proof signed now with the
 * account key, exactly as the clients do.
 */
export function createHttpSyncTransport({
  apiBase,
  account,
  fetchImpl,
  now = Date.now
}: HttpSyncTransportOptions): SyncTransport {
  const base = trimBase(apiBase);
  const owner = account.address;

  const proof = async (action: string) => {
    const message = formatProofMessage(owner, action, now());
    return { message, signature: await account.signMessage({ message }) };
  };

  return {
    async readPointerCid(address: string) {
      const p = await proof("read");
      const query = new URLSearchParams({
        wallet: address.toLowerCase(),
        signature: p.signature,
        message: p.message
      });
      const res = await fetchWithTimeout(fetchImpl, `${base}/api/vault-cid?${query.toString()}`);
      if (res.status === 404 || res.status === 204) return null;
      if (!res.ok) throw new Error(`pointer read refused (HTTP ${res.status})`);
      // The route answers `{ cid: string | null }`; any other shape is invalid.
      const body = (await res.json()) as { cid?: unknown };
      return typeof body.cid === "string" && body.cid.trim() !== "" ? body.cid.trim() : null;
    },

    async fetchPayload(cid: string) {
      // Existing gateway transport (@vaultkeepr/ipfs), same one the extension
      // and the mobile apps use. No new endpoint.
      return await fetchFromIpfs(cid);
    },

    async uploadPayload(payloadStr: string, address: string) {
      const p = await proof("upload");
      const res = await fetchWithTimeout(fetchImpl, `${base}/api/ipfs/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          encryptedPayload: payloadStr,
          walletAddress: address.toLowerCase(),
          pointerWrite: false,
          signature: p.signature,
          message: p.message
        })
      });
      const body = (await res.json().catch(() => ({}))) as { cid?: unknown; error?: unknown };
      if (!res.ok) {
        throw new Error(`IPFS publication refused (HTTP ${res.status})`);
      }
      if (typeof body.cid !== "string" || body.cid === "") {
        throw new Error("IPFS publication without a CID");
      }
      return body.cid;
    },

    async publishPointer(address: string, cid: string) {
      const message = `${CID_UPDATE_PREFIX}${cid}:${now()}`;
      const signature = await account.signMessage({ message });
      const res = await fetchWithTimeout(fetchImpl, `${base}/api/vault-cid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletAddress: address.toLowerCase(),
          cid,
          signature,
          message
        })
      });
      return res.ok;
    }
  };
}