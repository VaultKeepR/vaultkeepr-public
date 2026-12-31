import { encryptWithDeviceKey, decryptWithDeviceKey } from "./storage.js";
import { logger } from "@vaultkeepr/logger";

const CLAIMS_KEY = "vaultKeeperLegacyClaims";
const PENDING_KEY = "vaultKeeperLegacyPendingClaims";

function defaultDeps() {
  return {
    get: async (key) => {
      const data = await chrome.storage.local.get(key);
      return data?.[key];
    },
    set: async (key, value) => {
      await chrome.storage.local.set({ [key]: value });
    },
    remove: async (key) => {
      await chrome.storage.local.remove(key);
    },
    encrypt: encryptWithDeviceKey,
    decrypt: decryptWithDeviceKey,
  };
}

async function readMap(key, deps) {
  try {
    const raw = await deps.get(key);
    if (typeof raw !== "string" || !raw) return {};
    const decrypted = await deps.decrypt(raw);
    if (typeof decrypted !== "string" || !decrypted) return {};
    const parsed = JSON.parse(decrypted);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (e) {
    logger.warn("[VK-bg] legacy claims read failed:", e?.message || String(e));
    return {};
  }
}

async function writeMap(key, map, deps) {
  try {
    const keys = Object.keys(map);
    if (keys.length === 0) {
      await deps.remove(key);
      return true;
    }
    const encrypted = await deps.encrypt(JSON.stringify(map));
    if (typeof encrypted !== "string" || !encrypted) return false;
    await deps.set(key, encrypted);
    return true;
  } catch (e) {
    logger.warn("[VK-bg] legacy claims write failed:", e?.message || String(e));
    return false;
  }
}

function ownerKey(owner) {
  return String(owner || "").toLowerCase();
}

export async function savePendingLegacyClaims(owner, envelopeCid, claims, deps = defaultDeps()) {
  const key = ownerKey(owner);
  if (!key || !envelopeCid || !Array.isArray(claims) || claims.length === 0) return false;
  const pending = await readMap(PENDING_KEY, deps);
  const ownerPending = { ...(pending[key] || {}) };
  ownerPending[envelopeCid] = { envelopeCid, claims };
  return writeMap(PENDING_KEY, { ...pending, [key]: ownerPending }, deps);
}

export async function promoteLegacyClaims(owner, envelopeCid, deps = defaultDeps()) {
  const key = ownerKey(owner);
  if (!key || !envelopeCid) return null;
  const pending = await readMap(PENDING_KEY, deps);
  const ownerPending = { ...(pending[key] || {}) };
  const record = ownerPending[envelopeCid];
  if (!record) return null;
  const confirmed = await readMap(CLAIMS_KEY, deps);
  if (!(await writeMap(CLAIMS_KEY, { ...confirmed, [key]: record }, deps))) return null;
  delete ownerPending[envelopeCid];
  if (Object.keys(ownerPending).length === 0) delete pending[key];
  else pending[key] = ownerPending;
  await writeMap(PENDING_KEY, pending, deps);
  return record;
}

export async function dropLegacyPendingClaims(owner, envelopeCid, deps = defaultDeps()) {
  const key = ownerKey(owner);
  if (!key || !envelopeCid) return;
  const pending = await readMap(PENDING_KEY, deps);
  const ownerPending = { ...(pending[key] || {}) };
  if (!ownerPending[envelopeCid]) return;
  delete ownerPending[envelopeCid];
  if (Object.keys(ownerPending).length === 0) delete pending[key];
  else pending[key] = ownerPending;
  await writeMap(PENDING_KEY, pending, deps);
}

export async function loadLegacyClaims(owner, deps = defaultDeps()) {
  const key = ownerKey(owner);
  if (!key) return null;
  const confirmed = await readMap(CLAIMS_KEY, deps);
  if (confirmed[key]) return confirmed[key];
  const pending = await readMap(PENDING_KEY, deps);
  const records = Object.values(pending[key] || {});
  return records.length > 0 ? records[records.length - 1] : null;
}

export async function clearLegacyClaims(owner, deps = defaultDeps()) {
  const key = ownerKey(owner);
  if (!key) return;
  const confirmed = await readMap(CLAIMS_KEY, deps);
  if (confirmed[key]) {
    delete confirmed[key];
    await writeMap(CLAIMS_KEY, confirmed, deps);
  }
  const pending = await readMap(PENDING_KEY, deps);
  if (pending[key]) {
    delete pending[key];
    await writeMap(PENDING_KEY, pending, deps);
  }
}
