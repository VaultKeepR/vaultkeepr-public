/**
 * Joining an account with a 20-character code, on iOS.
 *
 * A device that holds the account key makes a code: it syncs the vault first, then seals the key under the
 * code and posts the blob for 10 minutes, once. The new device types the code, reads the blob, and adopts the
 * key only if it is allowed to (see decideEncryptedImport). The server never sees the code or the key.
 *
 * Argon2id runs in the WebView provider (computeArgon2), never on the UI thread. Nothing here logs the code,
 * the key or the blob.
 */
import {
  decideEncryptedImport,
  joinWithKeyCode,
  prepareKeyJoin,
  type JoinFetch,
  type JoinPost,
  type RecoveryKdf,
} from "@vaultkeepr/core";

const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://app.vaultkeepr.xyz";
const KEY_JOIN_URL = `${API_BASE.replace(/\/$/, "")}/api/key-join`;

export type ComputeArgon2 = (
  input: Uint8Array,
  salt: Uint8Array,
  opts: {t: number; m: number; p: number; dkLen: number},
) => Promise<Uint8Array>;

/** Argon2id with the core parameters (t=3, m=65536, p=4, dkLen=32), computed by the WebView provider. */
export function joinKdfFromWebView(computeArgon2: ComputeArgon2): RecoveryKdf {
  return (codeBytes, salt) => computeArgon2(codeBytes, salt, {t: 3, m: 65536, p: 4, dkLen: 32});
}

/** Posts the sealed blob. Errors carry the HTTP status only, never the body. */
export const postKeyJoinIos: JoinPost = async (id, blob) => {
  const res = await fetch(KEY_JOIN_URL, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({id, blob}),
  });
  if (!res.ok) throw new Error(`key-join post refused: ${res.status}`);
};

/** Reads the blob once. A missing or used blob is null. */
export const fetchKeyJoinIos: JoinFetch = async (id) => {
  const res = await fetch(`${KEY_JOIN_URL}?id=${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`key-join read failed: ${res.status}`);
  const data = (await res.json()) as {blob?: Parameters<JoinPost>[1]};
  return data.blob ?? null;
};

export type CreateJoinCodeResult =
  | {ok: true; code: string}
  | {ok: false; error: "sync_failed" | "failed"; syncError?: string};

/**
 * Makes a code for another device. The vault is synced first: a failed sync refuses the code, so the new device
 * never reads a stale vault. A remote vault that does not exist yet is created by that sync.
 */
export async function createJoinCodeIos(deps: {
  secretKey: string;
  syncBeforeCode: () => Promise<{ok: boolean; error?: string}>;
  kdf: RecoveryKdf;
  post?: JoinPost;
}): Promise<CreateJoinCodeResult> {
  const synced = await deps.syncBeforeCode().catch(() => ({ok: false, error: "unknown"}));
  if (!synced.ok) return synced.error ? {ok: false, error: "sync_failed", syncError: synced.error} : {ok: false, error: "sync_failed"};
  try {
    const {code} = await prepareKeyJoin(deps.secretKey, deps.post ?? postKeyJoinIos, deps.kdf);
    return {ok: true, code};
  } catch {
    return {ok: false, error: "failed"};
  }
}

export type ReceiveJoinResult =
  | {ok: true; action: "join_with_file_key" | "keep_device_key"}
  | {ok: false; error: "invalid_code" | "not_found" | "refused_other_account" | "refused_keyless_file" | "failed"};

/**
 * Types a code on a new device. The key is stored only when the policy allows it: a device with no key adopts
 * the account key; a device that already has the same key keeps it; another account's key is refused.
 */
export async function receiveJoinCodeIos(deps: {
  input: string;
  deviceKey: string | null;
  storeKey: (key: string) => Promise<void>;
  kdf: RecoveryKdf;
  fetchBlob?: JoinFetch;
}): Promise<ReceiveJoinResult> {
  let fileKey: string;
  try {
    fileKey = await joinWithKeyCode(deps.input, deps.fetchBlob ?? fetchKeyJoinIos, deps.kdf);
  } catch (e) {
    const code = (e as {code?: string})?.code;
    if (code === "invalid_code" || code === "not_found") return {ok: false, error: code};
    return {ok: false, error: "failed"};
  }
  const decision = decideEncryptedImport({deviceKey: deps.deviceKey, fileKey});
  if (decision.action === "refuse") {
    return {
      ok: false,
      error: decision.reason === "other_account" ? "refused_other_account" : "refused_keyless_file",
    };
  }
  if (decision.action === "join_with_file_key") {
    await deps.storeKey(fileKey);
    return {ok: true, action: "join_with_file_key"};
  }
  if (decision.action === "keep_device_key") return {ok: true, action: "keep_device_key"};
  // Not reachable for a code, since the sealed key is always present: fail closed.
  return {ok: false, error: "failed"};
}
