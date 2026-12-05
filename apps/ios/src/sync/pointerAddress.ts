/**
 * Address the account pointer is read and written under, for keyed accounts (keyedMigration.ts).
 *
 * Local state stays keyed by the owner EOA. Only the network boundary moves to the Smart Account,
 * once the legacy pointer has been moved. The marker is written by a completed migration only.
 * With KEYED_MIGRATION_ENABLED false, no marker is ever written: behaviour is unchanged.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  KEYED_MIGRATION_ENABLED,
  computeSmartAccountAddress,
  migrateKeyedPointer
} from "@vaultkeepr/smart-account";
import { formatAutosaveDelegationMessage } from "@vaultkeepr/wallet-messages";
import { getHiddenWalletFromSecretKey } from "@vaultkeepr/core";
import { logger } from "@vaultkeepr/logger";
import { readSecretKeyStrict } from "../storage/secretKeyStorage";

const MARKER_PREFIX = "vaultKeeperPointerSA_";
const ADDRESS_RE = /^0x[0-9a-f]{40}$/;

const lower = (address: string) => (address || "").toLowerCase();

function randomSessionId(): string {
  if (typeof globalThis.crypto?.getRandomValues !== "function") {
    throw new Error("CSPRNG unavailable: crypto.getRandomValues is required.");
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The Smart Account recorded for this owner once its pointer has moved, else null. */
export async function getPointerMarker(owner: string): Promise<string | null> {
  const o = lower(owner);
  if (!ADDRESS_RE.test(o)) return null;
  const value = await AsyncStorage.getItem(MARKER_PREFIX + o);
  return value && ADDRESS_RE.test(value) ? value : null;
}

export async function setPointerMarker(owner: string, smartAccount: string): Promise<void> {
  const o = lower(owner);
  const sa = lower(smartAccount);
  if (!ADDRESS_RE.test(o) || !ADDRESS_RE.test(sa)) throw new Error("pointer marker: invalid address");
  await AsyncStorage.setItem(MARKER_PREFIX + o, sa);
}

/** Address the pointer requests use for this owner: its Smart Account once migrated, else the owner. */
export async function resolvePointerAddress(owner: string): Promise<string> {
  const o = lower(owner);
  if (!o) return o;
  return (await getPointerMarker(o)) || o;
}

/**
 * Runs the keyed migration for the account of this key, and records the marker when the pointer is
 * moved. Returns the status, or "off" / "skipped" / "failed". Never throws: a failure keeps the legacy
 * pointer, and the next request tries again.
 */
export async function runKeyedMigration(
  secretKey: string,
  apiBase: string,
  expectedOwner: string
): Promise<string> {
  if (!KEYED_MIGRATION_ENABLED) return "off";
  if (!secretKey || !apiBase) return "skipped";
  try {
    const hw = await getHiddenWalletFromSecretKey(secretKey);
    const owner = lower(hw.address);
    if (lower(expectedOwner) !== owner) return "skipped";
    const smartAccount = lower(await computeSmartAccountAddress(hw));
    const status = await migrateKeyedPointer({
      apiBase: apiBase.replace(/\/$/, ""),
      fetch: (input, init) => fetch(input, init),
      ownerAddress: owner,
      smartAccount,
      signWithKey: (message: string) => hw.signMessage({ message }),
      formatDelegation: (sessionId: string, expiryTimestamp: number) =>
        formatAutosaveDelegationMessage(sessionId, expiryTimestamp),
      newSessionId: randomSessionId,
      now: () => Date.now()
    });
    if (status === "moved" || status === "already_moved") {
      await setPointerMarker(owner, smartAccount);
    }
    logger.debug("[VK-pointer] keyed migration:", status);
    return status;
  } catch (e) {
    logger.warn("[VK-pointer] keyed migration failed:", (e as Error)?.message);
    return "failed";
  }
}

/**
 * Before the first pointer request of a keyed account without a marker: runs the migration with the
 * secret key of the device. Keyed only: no password derivation, nothing on the UI thread. Off with the flag.
 */
export async function ensureKeyedPointerMigrated(owner: string, apiBase: string): Promise<void> {
  if (!KEYED_MIGRATION_ENABLED) return;
  if (await getPointerMarker(owner)) return;
  const secretKey = await readSecretKeyStrict();
  if (secretKey) await runKeyedMigration(secretKey, apiBase, owner);
}
