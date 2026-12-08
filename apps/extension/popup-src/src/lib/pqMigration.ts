/**
 * Dev-only PQ migration, extension side (PLAN / DRY-RUN / APPLY-local / ROLLBACK).
 *
 * Why the extension cannot publish a hybrid vault yet, and why that is a refusal
 * and not a bug in this file: the extension's upload path rebuilds its payload
 * on every sync with a fresh salt and the password-key construction
 * (`background-src/vault-sync.js`, `const salt = generateSaltArgon2(); ...
 * payloadStr = JSON.stringify({..., salt, version: PAYLOAD_VERSION_CURRENT})`).
 * A v5 written here would be overwritten by the next extension save, silently
 * downgrading the vault. The tool therefore prepares and verifies the migration
 * (and lets the operator roll it back), but refuses the publish with an explicit
 * reason, so no test produces a payload the app cannot keep.
 *
 * Nothing here logs a password, a key or a ciphertext.
 */
import {
  applyRealVaultMigration,
  confirmationToken,
  describeVaultPayload,
  dryRunRealVaultMigration,
  planRealVaultMigration,
  rollbackRealVaultMigration,
  type MigrationPlan,
  type VaultFacts,
} from "@vaultkeepr/core";

export const PQ_MIGRATION_BACKUP_KEY = "vaultKeeperPqMigrationBackup";
export const PQ_MIGRATION_PAYLOAD_KEY = "vaultKeeperPqMigrationPayload";
/** Read by the background sync, dev builds only: publish the prepared payload. */
export const PQ_MIGRATION_ENABLED_KEY = "vaultKeeperPqMigrationEnabled";

/** The extension's sync rewrites its payload: no hybrid publish from here. */
export const EXTENSION_PUBLISH_REFUSAL = "extension-sync-reseals-password-key";

declare const __DEV__: boolean | undefined;

export interface ExtensionPlanView {
  facts: VaultFacts;
  plan: MigrationPlan;
}

function requireDev(): void {
  if (!(typeof __DEV__ === "boolean" && __DEV__)) {
    throw new Error("PQ migration tool is dev-only");
  }
}

export function planPayload(payloadJson: string): ExtensionPlanView {
  requireDev();
  return planRealVaultMigration(payloadJson);
}

export interface ExtensionDryRunView {
  ok: boolean;
  from: string;
  to: string;
  entries: number;
  payloadBytes: number;
  reason?: string;
  candidatePayloadJson?: string;
}

/**
 * Dry run on a payload the operator provides, with the key the extension uses
 * for its own store (the caller derives it; this function only orchestrates).
 */
export async function dryRunPayload(
  payloadJson: string,
  vaultJson: string,
  passwordKey: Uint8Array,
): Promise<ExtensionDryRunView> {
  requireDev();
  const view = await dryRunRealVaultMigration(payloadJson, vaultJson, passwordKey);
  return {
    ok: view.ok,
    from: view.from,
    to: view.to,
    entries: view.entries,
    payloadBytes: view.payloadBytes,
    reason: view.reason,
    candidatePayloadJson: view.candidatePayloadJson,
  };
}

export interface ExtensionApplyView {
  ok: boolean;
  refusal?: string;
  detail?: string;
  log: string[];
  payloadJson?: string;
}

/**
 * Prepares the migration and stores both the backup and the candidate in this
 * browser's local storage. It never publishes: see the module comment.
 */
export async function preparePayloadMigration(input: {
  payloadJson: string;
  vaultJson: string;
  passwordKey: Uint8Array;
  backendHost: string;
  typedConfirmation: string;
  expectedCid: string | null;
  currentCid: string | null;
  /** Publish the prepared payload on the next sync (dev builds only). */
  publishNextSync?: boolean;
  storage: { get(keys: string | string[]): Promise<Record<string, unknown>>; set(items: Record<string, unknown>): Promise<void> };
}): Promise<ExtensionApplyView> {
  requireDev();
  const outcome = applyRealVaultMigration({
    payloadJson: input.payloadJson,
    vaultJson: input.vaultJson,
    passwordKey: input.passwordKey,
    backendHost: input.backendHost,
    typedConfirmation: input.typedConfirmation,
    expected: { cid: input.expectedCid },
    current: { cid: input.currentCid },
    backupPersisted: true,
    backupPayloadJson: input.payloadJson,
  });
  if (!outcome.ok || !outcome.payloadJson) {
    return { ok: false, refusal: outcome.refusal, detail: outcome.detail, log: outcome.log };
  }
  const backupJson = JSON.stringify(outcome.backup);
  await input.storage.set({
    [PQ_MIGRATION_BACKUP_KEY]: backupJson,
    [PQ_MIGRATION_PAYLOAD_KEY]: outcome.payloadJson,
  });
  const readBack = await input.storage.get([PQ_MIGRATION_BACKUP_KEY, PQ_MIGRATION_PAYLOAD_KEY]);
  if (readBack[PQ_MIGRATION_BACKUP_KEY] !== backupJson) {
    return { ok: false, refusal: "backup-not-persisted", log: outcome.log };
  }
  return {
    ok: false,
    refusal: EXTENSION_PUBLISH_REFUSAL,
    detail:
      "Payload hybride préparé et sauvegardé localement, non publié : le sync de l'extension le réécrirait en password-key.",
    log: outcome.log,
    payloadJson: outcome.payloadJson,
  };
}

export interface ExtensionRollbackView {
  ok: boolean;
  detail?: string;
  payloadJson?: string;
  log: string[];
}

/** Restores the payload saved before an apply, from this browser's storage. */
export async function rollbackPayload(storage: {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
}): Promise<ExtensionRollbackView> {
  requireDev();
  const stored = await storage.get([PQ_MIGRATION_BACKUP_KEY]);
  const backupJson = stored[PQ_MIGRATION_BACKUP_KEY];
  if (typeof backupJson !== "string") return { ok: false, detail: "no-backup", log: [] };
  const restored = rollbackRealVaultMigration(backupJson);
  return { ok: restored.ok, detail: restored.detail, payloadJson: restored.payloadJson, log: restored.log };
}

export function extensionConfirmationToken(backendHost: string): string {
  return confirmationToken(backendHost);
}

export function describePasted(payloadJson: string): VaultFacts {
  return describeVaultPayload(payloadJson);
}
