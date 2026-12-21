import {
  joinWithKeyCode,
  prepareKeyJoin,
  type JoinFetch,
  type JoinPost,
  type RecoveryBlob,
  type RecoveryKdf
} from "@vaultkeepr/core";
import { JOIN_MAX_BLOB_BYTES } from "../keyJoinLimits";

export type JoinCodeCreateFailure =
  | "key_invalid"
  | "key_too_large"
  | "rate_limited"
  | "unavailable"
  | "request_rejected"
  | "network"
  | "failed";

/** Typed create failure carrying only the HTTP status or category, never the key, code, id or blob. */
export class KeyJoinCreateError extends Error {
  constructor(readonly reason: JoinCodeCreateFailure, readonly status?: number) {
    super(status !== undefined ? `key-join-post-${status}` : `key-join-${reason}`);
    this.name = "KeyJoinCreateError";
  }
}

/**
 * Web transport for the account join code (100 bits, see @vaultkeepr/core key-join.ts).
 *
 * The web app serves the relay itself (`/api/key-join`, memory only, single use, 10 minute TTL):
 * same origin as the page, so no absolute host and no CORS. The server never sees the code or
 * the key, only the sealed blob under an ID derived from the code. Nothing logs the code,
 * the key or the blob.
 */
export const KEY_JOIN_PATH = "/api/key-join";

/** Posts the sealed blob. An error carries the HTTP status or category only, never the body or the key. */
export const postKeyJoin: JoinPost = async (id: string, blob: RecoveryBlob) => {
  if (JSON.stringify(blob).length > JOIN_MAX_BLOB_BYTES) {
    throw new KeyJoinCreateError("key_too_large");
  }
  let res: Response;
  try {
    res = await fetch(KEY_JOIN_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, blob })
    });
  } catch {
    throw new KeyJoinCreateError("network");
  }
  if (res.status === 201) return;
  if (res.status === 429) throw new KeyJoinCreateError("rate_limited", res.status);
  if (res.status === 413) throw new KeyJoinCreateError("key_too_large", res.status);
  if (res.status === 503 || res.status >= 500) throw new KeyJoinCreateError("unavailable", res.status);
  if (res.status >= 400 && res.status < 500) throw new KeyJoinCreateError("request_rejected", res.status);
  throw new KeyJoinCreateError("failed", res.status);
};

/** Reads the blob once. A missing, used or expired blob is null (the route answers 404). */
export const fetchKeyJoin: JoinFetch = async (id: string) => {
  const res = await fetch(`${KEY_JOIN_PATH}?id=${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`key-join-get-${res.status}`);
  const body = (await res.json()) as { blob?: RecoveryBlob };
  return body.blob ?? null;
};

export type JoinCodeFailure = "invalid_code" | "not_found" | "failed";

/**
 * Creates a code for another device. The caller syncs first and refuses the code when that
 * sync fails, so a new device never reads a stale vault.
 */
export async function createJoinCode(
  secretKeyHex: string,
  post: JoinPost = postKeyJoin,
  kdf?: RecoveryKdf
): Promise<string> {
  const { code } = await prepareKeyJoin(secretKeyHex, post, kdf);
  return code;
}

export type ReceiveJoinCodeOutcome =
  | { ok: true; secretKey: string }
  | { ok: false; reason: JoinCodeFailure };

/** Turns a typed code into the account's secret key. Malformed codes fail before any request. */
export async function receiveJoinCode(
  input: string,
  fetchBlob: JoinFetch = fetchKeyJoin,
  kdf?: RecoveryKdf
): Promise<ReceiveJoinCodeOutcome> {
  try {
    const secretKey = await joinWithKeyCode(input, fetchBlob, kdf);
    return { ok: true, secretKey };
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "invalid_code" || code === "not_found") return { ok: false, reason: code };
    return { ok: false, reason: "failed" };
  }
}
