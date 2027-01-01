/**
 * Address the account pointer is read and written under, for keyed accounts (keyedMigration.ts).
 *
 * The local state (merge bases, delegations, account selection) stays keyed by the owner EOA of the
 * device key. Only the network boundary uses the Smart Account, once the legacy pointer has been
 * moved: the marker below is written by runKeyedMigration, and read by resolvePointerAddress.
 *
 * With KEYED_MIGRATION_ENABLED false, no marker is ever written: every request keeps the owner EOA.
 * This module does not import vault-sync.js (vault-sync.js imports it).
 */
import "./argon2-provider.js";
import {
  KEYED_MIGRATION_ENABLED,
  computeSmartAccountAddress,
  migrateKeyedPointer
} from "@vaultkeepr/smart-account";
import { formatAutosaveDelegationMessage } from "@vaultkeepr/wallet-messages";
import { getHiddenWalletFromSecretKey } from "@vaultkeepr/core";
import { logger } from "@vaultkeepr/logger";
import { getStoredSecretKey } from "./storage.js";

const MARKER_PREFIX = "vaultKeeperPointerSA_";
const ADDRESS_RE = /^0x[0-9a-f]{40}$/;

const lower = (address) => (address || "").toLowerCase();

/** The Smart Account recorded for this owner once its pointer has moved, else null. */
export async function getPointerMarker(owner) {
  const o = lower(owner);
  if (!ADDRESS_RE.test(o)) return null;
  const key = MARKER_PREFIX + o;
  const r = await chrome.storage.local.get(key);
  const value = r?.[key];
  return typeof value === "string" && ADDRESS_RE.test(value) ? value : null;
}

export async function setPointerMarker(owner, smartAccount) {
  const o = lower(owner);
  const sa = lower(smartAccount);
  if (!ADDRESS_RE.test(o) || !ADDRESS_RE.test(sa)) throw new Error("pointer marker: invalid address");
  await chrome.storage.local.set({ [MARKER_PREFIX + o]: sa });
}

/** Address the pointer requests use for this owner: its Smart Account once migrated, else the owner. */
export async function resolvePointerAddress(owner) {
  const o = lower(owner);
  if (!o) return o;
  return (await getPointerMarker(o)) || o;
}

function randomSessionId() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Runs the keyed migration for the account of this key, and records the marker when the pointer is
 * moved. Returns the migration status, or "off" / "skipped" / "failed". Never throws: a failure keeps
 * the legacy pointer, and the next request tries again.
 */
export async function runKeyedMigration(secretKey, apiBase, expectedOwner) {
  if (!KEYED_MIGRATION_ENABLED) return "off";
  if (!secretKey || !apiBase) return "skipped";
  try {
    const hw = await getHiddenWalletFromSecretKey(secretKey);
    const owner = lower(hw.address);
    if (expectedOwner && lower(expectedOwner) !== owner) return "skipped";
    const smartAccount = lower(await computeSmartAccountAddress(hw));
    const status = await migrateKeyedPointer({
      apiBase: apiBase.replace(/\/$/, ""),
      fetch: (input, init) => fetch(input, init),
      ownerAddress: owner,
      smartAccount,
      signWithKey: (message) => hw.signMessage({ message }),
      formatDelegation: (sessionId, expiryTimestamp) =>
        formatAutosaveDelegationMessage(sessionId, expiryTimestamp),
      newSessionId: randomSessionId,
      now: () => Date.now()
    });
    if (status === "moved" || status === "already_moved") {
      await setPointerMarker(owner, smartAccount);
    }
    logger.debug("[VK-bg] keyed migration:", status);
    return status;
  } catch (e) {
    logger.warn("[VK-bg] keyed migration failed:", e?.message);
    return "failed";
  }
}

/**
 * Before the first pointer request of a keyed account without a marker: runs the migration with the key
 * held in session. Covers every unlock path, since a sync always comes after an unlock. Off with the flag.
 */
export async function ensureKeyedPointerMigrated(owner, apiBase) {
  if (!KEYED_MIGRATION_ENABLED) return;
  if (await getPointerMarker(owner)) return;
  const secretKey = await getStoredSecretKey();
  if (secretKey) await runKeyedMigration(secretKey, apiBase, owner);
}
