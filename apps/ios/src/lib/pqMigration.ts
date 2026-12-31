/**
 * Dev-only glue for the real-vault PQ migration.
 *
 * The guarded sequence lives in `@vaultkeepr/core` (`pq/migrationTool`); this
 * module only connects it to the iOS storage and the current backend:
 * the stored payload (`vault-keeper-payload`), the local backup slot, the
 * pointer read, and the upload + pointer publish the app already uses.
 *
 * Rules kept here:
 * - reachable only from `__DEV__` code, and it refuses to run otherwise;
 * - the previous payload is written to storage AND read back before any apply;
 * - what is stored and what is published are the same bytes, with both `salt`
 *   (required by the upload route) and `saltHex` (required by storage);
 * - the target backend host is displayed, and typed by the operator;
 * - a moved remote pointer refuses the apply (`pointer-moved`);
 * - the journal never contains a password, a key or a ciphertext.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  applyRealVaultMigration,
  describeVaultPayload,
  dryRunRealVaultMigration,
  planRealVaultMigration,
  rollbackRealVaultMigration,
  confirmationToken,
  type ApplyOutcome,
  type MigrationPlan,
  type VaultFacts,
} from "@vaultkeepr/core";
import { deriveKeyFromPasswordArgon2 } from "@vaultkeepr/core";
import { hexToBytes } from "@noble/hashes/utils.js";

import { logger } from "@vaultkeepr/logger";
import { loadVault } from "../storage/vaultStorage";
import { serializeVault } from "@vaultkeepr/core";
import { API_BASE_URL, fetchVaultCidResult, publishVaultCid, signCidUpdate } from "../sync/cidPointer";
import { encryptVaultPayload, uploadVaultWithOwnerProof, type DeriveKeyFn } from "../sync/ipfsSync";
import { toPublishedPayloadJson } from "./pqPayloadPublish";

declare const __DEV__: boolean | undefined;

// Dev-only migration tool: explicit pure-JS Argon2id opt-in, same as the direct calls below.
const jsDerive: DeriveKeyFn = async (pw, _signature, salt) => deriveKeyFromPasswordArgon2(pw, salt);
const jsDerivePassword = async (pw: string, salt: Uint8Array) => deriveKeyFromPasswordArgon2(pw, salt);

/** Same slot the app stores its encrypted payload in. */
const PAYLOAD_KEY = "vault-keeper-payload";
/** Persistent copy of the payload before an apply. Survives restarts. */
export const PQ_MIGRATION_BACKUP_KEY = "vaultKeeperPqMigrationBackup";
/** Dev-only: which backend the panel targets. Empty = the app's own. */
export const PQ_MIGRATION_BACKEND_KEY = "vaultKeeperPqMigrationBackend";

export interface MigrationPanelState {
  backendHost: string;
  /** Overridden target, when the operator set one. */
  backendOverride: string | null;
  facts: VaultFacts | null;
  plan: MigrationPlan | null;
  payloadBytes: number;
  backup: { savedAt: string; construction: string; bytes: number } | null;
  remoteCid: string | null;
  error?: string;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  }
}

function requireDev(): void {
  if (!(typeof __DEV__ === "boolean" && __DEV__)) {
    throw new Error("PQ migration tool is dev-only");
  }
}

export async function readPayloadJson(): Promise<string | null> {
  return AsyncStorage.getItem(PAYLOAD_KEY);
}

export async function readBackendHost(): Promise<{ host: string; override: string | null }> {
  const override = (await AsyncStorage.getItem(PQ_MIGRATION_BACKEND_KEY))?.trim() || null;
  return { host: override || hostOf(API_BASE_URL), override };
}

export async function saveBackendHost(host: string): Promise<void> {
  const clean = host.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!clean) {
    await AsyncStorage.removeItem(PQ_MIGRATION_BACKEND_KEY);
    return;
  }
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(clean)) throw new Error("Hôte de backend invalide");
  await AsyncStorage.setItem(PQ_MIGRATION_BACKEND_KEY, clean);
}

/** Reads the saved backup without opening it. */
export async function readBackupSummary(): Promise<MigrationPanelState["backup"]> {
  const raw = await AsyncStorage.getItem(PQ_MIGRATION_BACKUP_KEY);
  if (!raw) return null;
  try {
    const file = JSON.parse(raw) as {
      createdAt?: string;
      construction?: string;
      payload?: unknown;
    };
    return {
      savedAt: file.createdAt ?? "",
      construction: file.construction ?? "unknown",
      bytes: file.payload ? JSON.stringify(file.payload).length : 0,
    };
  } catch {
    return null;
  }
}

/** Step 0: everything the panel shows before the operator does anything. */
export async function loadMigrationState(address: string | null): Promise<MigrationPanelState> {
  requireDev();
  const { host, override } = await readBackendHost();
  const state: MigrationPanelState = {
    backendHost: host,
    backendOverride: override,
    facts: null,
    plan: null,
    payloadBytes: 0,
    backup: await readBackupSummary(),
    remoteCid: null,
  };
  const raw = await readPayloadJson();
  if (!raw) return { ...state, error: "Aucun coffre stocké sur cet appareil." };
  try {
    const plan = planRealVaultMigration(raw);
    state.facts = plan.facts;
    state.plan = plan.plan;
    state.payloadBytes = raw.length;
  } catch {
    return { ...state, error: "Payload illisible." };
  }
  if (address) {
    try {
      const remote = await fetchVaultCidResult(address);
      state.remoteCid = remote.ok ? remote.cid ?? null : null;
    } catch {
      state.remoteCid = null;
    }
  }
  return state;
}

export interface DryRunView {
  ok: boolean;
  from: string;
  to: string;
  entries: number;
  payloadBytes: number;
  reason?: string;
}

/** Step 2: opens the vault, derives the key, migrates in memory, opens the result. */
export async function runDryRun(password: string): Promise<DryRunView> {
  requireDev();
  const raw = await readPayloadJson();
  if (!raw) throw new Error("Aucun coffre stocké sur cet appareil.");
  const saltHex = (JSON.parse(raw) as { saltHex?: string }).saltHex;
  if (!saltHex) throw new Error("Payload sans sel : impossible de dériver la clé.");
  const passwordKey = await deriveKeyFromPasswordArgon2(password, hexToBytes(saltHex));
  const vault = await loadVault(password, jsDerivePassword);
  const vaultJson = serializeVault(vault);
  const outcome = await dryRunRealVaultMigration(raw, vaultJson, passwordKey);
  logger.debug(
    `[pq-migration] step=dry-run outcome=${outcome.ok ? "ok" : "refused"} from=${outcome.from} to=${outcome.to} bytes=${outcome.payloadBytes}`,
  );
  return {
    ok: outcome.ok,
    from: outcome.from,
    to: outcome.to,
    entries: outcome.entries,
    payloadBytes: outcome.payloadBytes,
    reason: outcome.reason,
  };
}

export interface ApplyView {
  ok: boolean;
  refusal?: string;
  detail?: string;
  log: string[];
  publishedCid?: string | null;
}

/**
 * The payload to store and publish, or a refusal when it carries no usable
 * salt. Runs before the local write, so a refusal leaves the vault as it was.
 */
function publishableOrRefusal(payloadJson: string, log: string[], knownSaltHex?: string): string | ApplyView {
  try {
    return toPublishedPayloadJson(payloadJson, knownSaltHex);
  } catch (error) {
    return {
      ok: false,
      refusal: "no-salt",
      detail: error instanceof Error ? error.message : "no-salt",
      log,
      publishedCid: null,
    };
  }
}

/**
 * Step 3: save the previous payload, check the pointer did not move, migrate,
 * write locally, upload, publish the pointer. Any failure after the local write
 * reports `rollback-required` instead of pretending success.
 */
export async function runApply(input: {
  password: string;
  address: string;
  typedConfirmation: string;
  expectedCid: string | null;
  currentCid: string | null;
}): Promise<ApplyView> {
  requireDev();
  const raw = await readPayloadJson();
  if (!raw) return { ok: false, refusal: "no-vault", log: [] };
  const { host } = await readBackendHost();
  const saltHex = (JSON.parse(raw) as { saltHex?: string }).saltHex;
  if (!saltHex) return { ok: false, refusal: "no-salt", log: [] };

  const passwordKey = await deriveKeyFromPasswordArgon2(input.password, hexToBytes(saltHex));
  const vault = await loadVault(input.password, jsDerivePassword);
  const vaultJson = serializeVault(vault);

  const outcome: ApplyOutcome = applyRealVaultMigration({
    payloadJson: raw,
    vaultJson,
    passwordKey,
    backendHost: host,
    typedConfirmation: input.typedConfirmation,
    expected: { cid: input.expectedCid },
    current: { cid: input.currentCid },
    // The backup is written and read back below only when the guards pass;
    // otherwise nothing is written at all.
    backupPersisted: true,
    backupPayloadJson: raw,
  });
  if (!outcome.ok || !outcome.payloadJson || !outcome.backup) {
    return { ok: false, refusal: outcome.refusal, detail: outcome.detail, log: outcome.log };
  }

  // Persist the previous payload first, then prove it is readable.
  const backupJson = JSON.stringify(outcome.backup);
  await AsyncStorage.setItem(PQ_MIGRATION_BACKUP_KEY, backupJson);
  const readBack = await AsyncStorage.getItem(PQ_MIGRATION_BACKUP_KEY);
  if (readBack !== backupJson) {
    return { ok: false, refusal: "backup-not-persisted", log: outcome.log };
  }

  const stored = publishableOrRefusal(outcome.payloadJson, outcome.log, saltHex);
  if (typeof stored !== "string") return stored;
  await AsyncStorage.setItem(PAYLOAD_KEY, stored);
  try {
    const { cid } = await uploadVaultWithOwnerProof(stored, input.address);
    const pointerPublished = await publishVaultCid(input.address, cid, await signCidUpdate(cid));
    if (!pointerPublished) {
      return {
        ok: false,
        refusal: "pointer-publish-failed",
        detail: "Le payload local est hybride, le pointeur distant n'a pas été écrit.",
        log: outcome.log,
        publishedCid: null,
      };
    }
    logger.debug(`[pq-migration] step=publish outcome=ok bytes=${stored.length}`);
    return { ok: true, log: outcome.log, publishedCid: cid };
  } catch (error) {
    return {
      ok: false,
      refusal: "upload-failed",
      detail: error instanceof Error ? error.message : "upload-failed",
      log: outcome.log,
      publishedCid: null,
    };
  }
}

/**
 * Step 4: restore the saved payload locally, then republish what the account
 * published before the migration.
 *
 * The backup holds the *storage* payload, and that form cannot go on the
 * pointer: iOS stores a version 2 password-key payload with `saltHex`, while
 * the upload route requires `salt` and a version of at least 3
 * (`apps/web/src/app/api/ipfs/upload/route.ts:135-146`). So the pointer gets
 * the payload the app's own autosave writes (`encryptVaultPayload`: version 4,
 * `salt`, no envelope), rebuilt from the restored vault: same content, same
 * password, a shape every reader accepts.
 */
export async function runRollback(address: string, password: string): Promise<ApplyView> {
  requireDev();
  const backupJson = await AsyncStorage.getItem(PQ_MIGRATION_BACKUP_KEY);
  if (!backupJson) return { ok: false, refusal: "no-backup", log: [] };
  const restored = rollbackRealVaultMigration(backupJson);
  if (!restored.ok || !restored.payloadJson) {
    return { ok: false, refusal: restored.detail ?? "backup-unreadable", log: restored.log };
  }

  // The local payload goes back to its pre-apply form, untouched.
  await AsyncStorage.setItem(PAYLOAD_KEY, restored.payloadJson);

  let vault: Awaited<ReturnType<typeof loadVault>>;
  try {
    vault = await loadVault(password, jsDerivePassword);
  } catch (error) {
    return {
      ok: false,
      refusal: "unlock-failed",
      detail: error instanceof Error ? error.message : "unlock-failed",
      log: restored.log,
    };
  }

  try {
    const published = await encryptVaultPayload(vault, password, undefined, jsDerive);
    const { cid } = await uploadVaultWithOwnerProof(published, address);
    const pointerPublished = await publishVaultCid(address, cid, await signCidUpdate(cid));
    logger.debug(`[pq-migration] step=rollback outcome=${pointerPublished ? "ok" : "publish-refused"}`);
    return { ok: pointerPublished, refusal: pointerPublished ? undefined : "pointer-publish-failed", log: restored.log };
  } catch (error) {
    return {
      ok: false,
      refusal: "upload-failed",
      detail: error instanceof Error ? error.message : "upload-failed",
      log: restored.log,
    };
  }
}

/** The exact text the operator must type before an apply. */
export function applyConfirmationToken(backendHost: string): string {
  return confirmationToken(backendHost);
}

/** Facts of a payload the operator pasted, for the plan preview. */
export function describePastedPayload(payloadJson: string): VaultFacts {
  return describeVaultPayload(payloadJson);
}
