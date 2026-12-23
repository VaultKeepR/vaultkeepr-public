/**
 * Joining an account with its secret key through a 100-bit code, from the extension background.
 * The key is read from this device's sealed storage and is never sent in clear: the server only
 * receives the sealed blob (/api/key-join). The popup gets a code, a result, or a decision, never a key.
 */
import { decideEncryptedImport, joinWithKeyCode, prepareKeyJoin } from "@vaultkeepr/core";
import { cacheSecretKeyInSession, getStoredSecretKey, isCommittedSecretKeyStored } from "./storage.js";
import { getApiOrigin, pollCidAndSyncFromTab, performExtensionIpfsAutosave, verifyJoinPayloadWithAccountKey } from "./vault-sync.js";
import { logger } from "@vaultkeepr/logger";

async function postKeyJoin(origin, id, blob) {
  const res = await fetch(`${origin}/api/key-join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, blob }),
  });
  if (res.status !== 201) {
    logger.warn("[VK-bg] key-join POST refused, status", res.status);
    throw new Error(`key-join post ${res.status}`);
  }
  logger.info("[VK-bg] key-join POST accepted");
}

async function getKeyJoin(origin, id) {
  const res = await fetch(`${origin}/api/key-join?id=${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`key-join get ${res.status}`);
  const body = await res.json();
  return body.blob ?? null;
}

/**
 * Brings the remote vault up to date before a code is made, so the new device gets the latest entries.
 * A remote vault that does not exist yet is created by the upload. Any other failure refuses the code.
 */
async function syncBeforeJoinCode() {
  const pulled = await pollCidAndSyncFromTab({ manual: true });
  if (!pulled?.ok && pulled?.error !== "no-remote-vault") return { ok: false, error: "sync_failed" };
  // Force a fresh publication so a legacy payload sealed with the session password is repaired
  // under the account key instead of being skipped as an unchanged snapshot.
  const pushed = await performExtensionIpfsAutosave({ forcePublish: true });
  if (!pushed || pushed.ok === false) return { ok: false, error: "sync_failed" };
  return { ok: true };
}

/** The code carries only the account key: the published vault must open with that key alone. */
async function verifyBeforeJoinCode(secretKey) {
  const verified = await verifyJoinPayloadWithAccountKey(secretKey);
  return verified ? { ok: true } : { ok: false, error: "payload_unverified" };
}

/** A device that holds the account key creates a code for another device: valid 10 minutes, once. */
export async function keyJoinCreate() {
  const secretKey = await getStoredSecretKey();
  if (!secretKey) return { ok: false, error: "no_key" };
  const synced = await syncBeforeJoinCode();
  if (!synced.ok) return synced;
  const verified = await verifyBeforeJoinCode(secretKey);
  if (!verified.ok) {
    logger.warn("[VK-bg] KEY_JOIN_CREATE refused: published vault is not readable with the account key");
    return verified;
  }
  const origin = await getApiOrigin();
  logger.info("[VK-bg] KEY_JOIN_CREATE: sealing the key");
  try {
    const { code } = await prepareKeyJoin(secretKey, (id, blob) => postKeyJoin(origin, id, blob));
    return { ok: true, code };
  } catch (e) {
    logger.warn("[VK-bg] KEY_JOIN_CREATE failed:", e?.name, e?.message);
    throw e;
  }
}

/**
 * The code is typed on a new device. The account key is adopted only if this device has no key yet,
 * or already holds the same one. A key of another account is refused, and this device key is kept.
 */
export async function keyJoinReceive(input) {
  const origin = await getApiOrigin();
  let secretKey;
  try {
    secretKey = await joinWithKeyCode(String(input ?? ""), (id) => getKeyJoin(origin, id));
  } catch (e) {
    return { ok: false, error: e?.code === "invalid_code" || e?.code === "not_found" ? e.code : "failed" };
  }
  const deviceKey = (await getStoredSecretKey()) ?? null;
  const decision = decideEncryptedImport({ deviceKey, fileKey: secretKey });
  if (decision.action === "refuse") return { ok: false, error: decision.reason };
  if (decision.action === "join_with_file_key") {
    // "Device added" must mean the key is actually kept: a failed write is reported, not hidden.
    const stored = await cacheSecretKeyInSession(secretKey);
    // The session copy does not survive a reload: the device is added only when the encrypted
    // local copy can be read back, otherwise the key would vanish on the next reload.
    if (!stored || !(await isCommittedSecretKeyStored(secretKey))) return { ok: false, error: "failed" };
  }
  return { ok: true, action: decision.action };
}

/** Before an encrypted import, the popup asks what it may do. The device key stays here: only the decision leaves. */
export async function checkImportKey(fileKey) {
  const deviceKey = (await getStoredSecretKey()) ?? null;
  return decideEncryptedImport({ deviceKey, fileKey: fileKey ?? null });
}
