/**
 * Dev-only tool for migrating a REAL vault to the hybrid envelope.
 *
 * `mobileMigration.ts` is the primitive: plan, dry run, apply, rollback. This
 * module is the guarded orchestration a dev screen calls, so both clients run
 * the same sequence with the same refusals instead of re-implementing the
 * safety rules in UI code:
 *
 * 1. `plan`      - read the stored payload, report version and construction;
 * 2. `dry run`   - build the hybrid payload AND open it, without writing;
 * 3. `apply`     - refuse unless: dev build, saved previous payload persisted,
 *                  typed confirmation matching the target backend, and the
 *                  remote pointer still at the CID the plan saw;
 * 4. `rollback`  - restore the bytes saved before apply.
 *
 * The tool never changes a default flag: it raises `VK_PQ_HYBRID_WRITE` for the
 * duration of one apply or rollback and restores it in a `finally`
 * (`withDevHybridWriteFlag`).
 *
 * Nothing here logs key material: `migrationLog` only accepts the fields it
 * formats (versions, constructions, sizes, shortened CIDs).
 */
import { bytesToHex } from "@noble/hashes/utils.js";
import type { VaultPayload } from "../types";
import { decryptVault } from "../crypto";
import { parseVault } from "../vault";
import { openVaultPayloadMasterKey } from "./unlock";
import {
  type MobileVaultConstruction,
  type MobileWrittenPayload,
  mobileConstructionOf,
  payloadUsesEnvelope,
} from "./mobileUnlock";
import {
  type MigrationPlan,
  applyVaultEnvelopeMigration,
  planVaultEnvelopeMigration,
  rollbackVaultEnvelopeMigration,
} from "./mobileMigration";
import {
  isHybridWriteBuildAllowed,
  isPqHybridWriteEnabled,
  setPqHybridWriteEnabled,
} from "./flags";

/** Shape of the saved "before" payload. Ciphertext only: no secret. */
export const MIGRATION_BACKUP_FORMAT = "vaultkeepr-pq-migration-backup";
export const MIGRATION_BACKUP_VERSION = 1;

export interface MigrationBackupFile {
  format: typeof MIGRATION_BACKUP_FORMAT;
  version: number;
  createdAt: string;
  /** Where the payload came from, for the operator reading the file. */
  backendHost: string;
  construction: MobileVaultConstruction;
  payloadVersion: number;
  /** The exact bytes the vault had before the migration. */
  payload: MobileWrittenPayload;
}

export interface VaultFacts {
  payloadVersion: number;
  construction: MobileVaultConstruction;
  envelopeAlgorithm: string | null;
  bytes: number;
}

/** Read-only description of a stored payload. No crypto, no flag. */
export function describeVaultPayload(payloadJson: string): VaultFacts {
  const payload = JSON.parse(payloadJson) as MobileWrittenPayload & {
    envelope?: { algorithm?: string };
  };
  return {
    payloadVersion: Number(payload.version) || 0,
    construction: mobileConstructionOf(payload),
    envelopeAlgorithm: payload.envelope?.algorithm ?? null,
    bytes: payloadJson.length,
  };
}

/** What the operator must type before an apply. Shown by the panel first. */
export function confirmationToken(backendHost: string): string {
  return `MIGRER ${backendHost.trim().toLowerCase()}`;
}

/** A pointer CID, shortened for a log line. */
export function shortCid(cid: string | null | undefined): string {
  if (!cid) return "none";
  return cid.length <= 12 ? cid : `${cid.slice(0, 8)}…${cid.slice(-4)}`;
}

export type MigrationStep = "plan" | "dry-run" | "apply" | "rollback";

export interface MigrationLogEntry {
  step: MigrationStep;
  outcome: "ok" | "refused" | "error";
  payloadVersion?: number;
  construction?: string;
  payloadBytes?: number;
  entries?: number;
  backendHost?: string;
  expectedCid?: string | null;
  currentCid?: string | null;
  detail?: string;
}

/**
 * Formats one journal line. Only the fields declared above reach the line, so
 * a caller cannot leak a password or ciphertext by passing extra data.
 */
export function migrationLog(entry: MigrationLogEntry): string {
  const parts = [`[pq-migration] step=${entry.step}`, `outcome=${entry.outcome}`];
  if (entry.payloadVersion !== undefined) parts.push(`version=${entry.payloadVersion}`);
  if (entry.construction) parts.push(`construction=${entry.construction}`);
  if (entry.payloadBytes !== undefined) parts.push(`bytes=${entry.payloadBytes}`);
  if (entry.entries !== undefined) parts.push(`entries=${entry.entries}`);
  if (entry.backendHost) parts.push(`backend=${entry.backendHost.trim().toLowerCase()}`);
  if (entry.expectedCid !== undefined && entry.expectedCid !== null) parts.push(`expectedCid=${shortCid(entry.expectedCid)}`);
  if (entry.currentCid !== undefined && entry.currentCid !== null) parts.push(`currentCid=${shortCid(entry.currentCid)}`);
  if (entry.detail) parts.push(`detail=${entry.detail.slice(0, 120)}`);
  return parts.join(" ");
}

export interface PlanOutcome {
  facts: VaultFacts;
  plan: MigrationPlan;
}

/** Step 1: what the vault is, and whether it can migrate. */
export function planRealVaultMigration(payloadJson: string): PlanOutcome {
  const facts = describeVaultPayload(payloadJson);
  const plan = planVaultEnvelopeMigration(JSON.parse(payloadJson) as MobileWrittenPayload);
  return { facts, plan };
}

/** Opens a candidate payload with the derived password key. Throws when it fails. */
function openCandidatePayload(payload: VaultPayload, passwordKey: Uint8Array): string {
  const masterKey = payloadUsesEnvelope(payload)
    ? openVaultPayloadMasterKey(payload, {
        secp256k1PrivateKeyHex: bytesToHex(passwordKey),
        hybridMasterMaterial: passwordKey,
      })
    : passwordKey;
  const plaintext = decryptVault(
    {
      ciphertext: payload.ciphertext,
      nonce: payload.nonce,
      commitment: payload.commitment,
      version: payload.version,
    },
    masterKey,
    { wipeKeyAfterUse: false },
  );
  return typeof plaintext === "string" ? plaintext : new TextDecoder().decode(plaintext);
}

export interface DryRunOutcome {
  ok: boolean;
  facts: VaultFacts;
  from: MobileVaultConstruction;
  to: MobileVaultConstruction;
  /** Entry count of the reopened result; proves the hybrid seal opens. */
  entries: number;
  payloadBytes: number;
  /** The hybrid bytes, for the operator to compare; never persisted here. */
  candidatePayloadJson?: string;
  reason?: string;
}

/**
 * Step 2: migrates in memory and opens the result with the same password key.
 * Writes nothing, needs no flag: a dry run is a read.
 */
export async function dryRunRealVaultMigration(
  payloadJson: string,
  vaultJson: string,
  passwordKey: Uint8Array,
): Promise<DryRunOutcome> {
  const { facts, plan } = planRealVaultMigration(payloadJson);
  if (!plan.applicable) {
    return {
      ok: false,
      facts,
      from: plan.from,
      to: plan.from,
      entries: 0,
      payloadBytes: 0,
      reason: plan.reason ?? "not-applicable",
    };
  }
  try {
    const result = await withDevHybridWriteFlag(() =>
      applyVaultEnvelopeMigration(vaultJson, JSON.parse(payloadJson) as MobileWrittenPayload, passwordKey, {
        dryRun: true,
      }),
    );
    if (!result.changed || !result.payload) {
      return {
        ok: false,
        facts,
        from: result.from,
        to: result.to,
        entries: 0,
        payloadBytes: 0,
        reason: result.reason ?? "not-applicable",
      };
    }
    const candidatePayloadJson = JSON.stringify(result.payload);
    const reopened = parseVault(openCandidatePayload(result.payload, passwordKey));
    return {
      ok: true,
      facts,
      from: result.from,
      to: result.to,
      entries: reopened.entries.length,
      payloadBytes: candidatePayloadJson.length,
      candidatePayloadJson,
    };
  } catch (error) {
    return {
      ok: false,
      facts,
      from: plan.from,
      to: plan.from,
      entries: 0,
      payloadBytes: 0,
      reason: error instanceof Error ? error.message : "dry-run-failed",
    };
  }
}

export type MigrationRefusal =
  | "dev-build-required"
  | "not-applicable"
  | "backend-unknown"
  | "backup-missing"
  | "backup-mismatch"
  | "backup-not-persisted"
  | "confirmation-mismatch"
  | "pointer-moved"
  | "remote-newer";

export interface ApplyInput {
  /** Current stored payload, the one the plan saw. */
  payloadJson: string;
  /** Decrypted vault JSON, so the migration never needs to guess. */
  vaultJson: string;
  passwordKey: Uint8Array;
  /** Target backend host, shown to the operator before the apply. */
  backendHost: string;
  /** What the operator typed. Compared to `confirmationToken(backendHost)`. */
  typedConfirmation: string;
  /** Backend state observed when the plan was made. */
  expected: { cid: string | null; updatedAt?: number | null };
  /** Backend state read again right before the write. */
  current: { cid: string | null; updatedAt?: number | null };
  /** True once the previous payload has been written to persistent storage. */
  backupPersisted: boolean;
  /** The previous payload, exactly as read before the apply. */
  backupPayloadJson: string;
  now?: Date;
}

export interface ApplyOutcome {
  ok: boolean;
  refusal?: MigrationRefusal;
  detail?: string;
  payloadJson?: string;
  facts?: VaultFacts;
  backup?: MigrationBackupFile;
  log: string[];
}

/**
 * Step 3: the guarded write. Every refusal is explicit, and nothing is written
 * until all of them pass.
 */
export function applyRealVaultMigration(input: ApplyInput): ApplyOutcome {
  const log: string[] = [];
  const refuse = (refusal: MigrationRefusal, detail: string): ApplyOutcome => {
    log.push(
      migrationLog({
        step: "apply",
        outcome: "refused",
        backendHost: input.backendHost,
        detail: refusal,
      }),
    );
    return { ok: false, refusal, detail, log };
  };

  if (!isHybridWriteBuildAllowed()) {
    return refuse("dev-build-required", "Hybrid writes are refused in a release build");
  }
  if (!input.backendHost || !input.backendHost.trim()) {
    return refuse("backend-unknown", "No target backend");
  }

  const { facts, plan } = planRealVaultMigration(input.payloadJson);
  if (!plan.applicable) {
    return refuse("not-applicable", plan.reason ?? "not-applicable");
  }

  if (!input.backupPayloadJson) {
    return refuse("backup-missing", "No saved previous payload");
  }
  if (input.backupPayloadJson !== input.payloadJson) {
    return refuse("backup-mismatch", "The saved payload is not the current one");
  }
  if (!input.backupPersisted) {
    return refuse("backup-not-persisted", "The previous payload was not written to storage");
  }

  if (input.typedConfirmation.trim() !== confirmationToken(input.backendHost)) {
    return refuse("confirmation-mismatch", "Typed confirmation does not match the backend");
  }

  if ((input.expected.cid ?? null) !== (input.current.cid ?? null)) {
    return refuse("pointer-moved", "The remote pointer moved since the plan");
  }
  const expectedAt = input.expected.updatedAt ?? null;
  const currentAt = input.current.updatedAt ?? null;
  if (expectedAt !== null && currentAt !== null && currentAt > expectedAt) {
    return refuse("remote-newer", "The remote payload is newer than the plan");
  }

  let result;
  try {
    // The flag is raised for this synchronous seal only, and always restored.
    result = withTemporaryHybridFlag(() =>
      applyVaultEnvelopeMigration(
        input.vaultJson,
        JSON.parse(input.payloadJson) as MobileWrittenPayload,
        input.passwordKey,
        { dryRun: false, now: input.now },
      ),
    );
  } catch (error) {
    log.push(
      migrationLog({ step: "apply", outcome: "error", backendHost: input.backendHost, detail: "seal-failed" }),
    );
    return {
      ok: false,
      refusal: "not-applicable",
      detail: error instanceof Error ? error.message : "seal-failed",
      log,
    };
  }

  if (!result.changed || !result.payload) {
    return refuse("not-applicable", result.reason ?? "not-applicable");
  }

  // Keep the storage-only fields of the client payload (`saltHex`, `updatedAt`)
  // and replace the envelope fields: the write must stay a drop-in for the
  // storage slot that held the previous construction.
  const payloadJson = JSON.stringify({
    ...(JSON.parse(input.payloadJson) as Record<string, unknown>),
    ...(result.payload as unknown as Record<string, unknown>),
  });
  const backup: MigrationBackupFile = {
    format: MIGRATION_BACKUP_FORMAT,
    version: MIGRATION_BACKUP_VERSION,
    createdAt: (input.now ?? new Date()).toISOString(),
    backendHost: input.backendHost.trim().toLowerCase(),
    construction: facts.construction,
    payloadVersion: facts.payloadVersion,
    payload: JSON.parse(input.backupPayloadJson) as MobileWrittenPayload,
  };

  log.push(
    migrationLog({
      step: "apply",
      outcome: "ok",
      payloadVersion: result.payload.version,
      construction: result.to,
      payloadBytes: payloadJson.length,
      backendHost: input.backendHost,
      expectedCid: input.expected.cid,
      currentCid: input.current.cid,
    }),
  );

  return { ok: true, payloadJson, facts, backup, log };
}

export interface RollbackOutcome {
  ok: boolean;
  payloadJson?: string;
  facts?: VaultFacts;
  detail?: string;
  log: string[];
}

/**
 * Step 4: restores the saved payload. The file is the source of truth, so a
 * restore works after the one-hour in-memory window (that window only bounds a
 * restore from memory, `rollbackVaultEnvelopeMigration`).
 */
export function rollbackRealVaultMigration(backupJson: string): RollbackOutcome {
  const log: string[] = [];
  let backup: MigrationBackupFile;
  try {
    backup = JSON.parse(backupJson) as MigrationBackupFile;
  } catch {
    return { ok: false, detail: "backup-unreadable", log };
  }
  if (backup?.format !== MIGRATION_BACKUP_FORMAT || !backup.payload) {
    return { ok: false, detail: "backup-unreadable", log };
  }
  const payloadJson = JSON.stringify(backup.payload);
  const facts = describeVaultPayload(payloadJson);
  log.push(
    migrationLog({
      step: "rollback",
      outcome: "ok",
      payloadVersion: facts.payloadVersion,
      construction: facts.construction,
      payloadBytes: payloadJson.length,
      backendHost: backup.backendHost,
      detail: "restored from saved file",
    }),
  );
  return { ok: true, payloadJson, facts, log };
}

/** In-memory restore, bounded by the migration window. Used by tests. */
export function rollbackWithinWindow(
  rollback: { previous: MobileWrittenPayload; expiresAt: string },
  now: Date = new Date(),
): string {
  return JSON.stringify(rollbackVaultEnvelopeMigration(rollback, now));
}

/** Synchronous twin of `withDevHybridWriteFlag`, for the guarded apply. */
function withTemporaryHybridFlag<T>(fn: () => T): T {
  const previous = isPqHybridWriteEnabled();
  setPqHybridWriteEnabled(true);
  try {
    return fn();
  } finally {
    setPqHybridWriteEnabled(previous);
  }
}

/**
 * Raises the hybrid write flag for one dev-only operation and restores the
 * previous state even when the operation throws. Refuses outside a dev build,
 * so shipping code cannot reach a hybrid write through the tool.
 */
export async function withDevHybridWriteFlag<T>(fn: () => Promise<T> | T): Promise<T> {
  if (!isHybridWriteBuildAllowed()) {
    throw new Error("PQ migration tool is dev-only");
  }
  const previous = isPqHybridWriteEnabled();
  setPqHybridWriteEnabled(true);
  try {
    return await fn();
  } finally {
    setPqHybridWriteEnabled(previous);
  }
}
