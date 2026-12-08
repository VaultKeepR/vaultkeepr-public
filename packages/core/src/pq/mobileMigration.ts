/**
 * Envelope migration, secp256k1 (or password-key) to hybrid.
 *
 * Migration is never implicit: an app that opens a hybrid payload keeps it
 * hybrid, an app that opens a secp256k1 payload keeps it secp256k1, and this
 * module is the only place that changes the construction. Three properties are
 * on purpose:
 *
 * - **dry run**: the re-envelope is actually computed, which proves the
 *   password key opens the vault and that the hybrid seal works, and the caller
 *   decides not to persist the result;
 * - **idempotent**: a payload that is already hybrid reports `changed: false`
 *   instead of being sealed again;
 * - **time-limited rollback**: `apply` hands back the previous payload and an
 *   expiry, so a client can restore the exact bytes it had for a bounded
 *   window. Restoring is a real state, not a double write: the old envelope
 *   replaces the new one, it never sits beside it.
 *
 * Keeping both envelopes at once would cancel the protection, because an
 * attacker attacks the weaker one. Nothing here produces that state.
 */
import type { VaultPayload } from "../types";
import {
  type MobileVaultConstruction,
  type MobileWrittenPayload,
  mobileConstructionOf,
  rewrapVaultPayloadForMobile
} from "./mobileUnlock";

/** How long a caller may restore the payload it had before the migration. */
export const MIGRATION_ROLLBACK_WINDOW_MS = 60 * 60 * 1000;

export interface MigrationPlan {
  /** True when this payload is a candidate for the hybrid envelope. */
  applicable: boolean;
  from: MobileVaultConstruction;
  to: "hybrid-envelope" | null;
  /** Why it is not applicable, when it is not. */
  reason?: string;
}

/** Dry read of the stored payload: no crypto, no flag needed. */
export function planVaultEnvelopeMigration(
  payload: MobileWrittenPayload,
): MigrationPlan {
  const from = mobileConstructionOf(payload);
  if (from === "hybrid-envelope") {
    return {
      applicable: false,
      from,
      to: null,
      reason: "already-hybrid",
    };
  }
  return { applicable: true, from, to: "hybrid-envelope" };
}

export interface MigrationOptions {
  /** Compute everything and return the payload without persisting intent. */
  dryRun?: boolean;
  /** Clock, injectable for tests. */
  now?: Date;
  rollbackWindowMs?: number;
}

export interface MigrationResult {
  /** True when a hybrid payload was produced (also true for a dry run). */
  changed: boolean;
  from: MobileVaultConstruction;
  to: MobileVaultConstruction;
  dryRun: boolean;
  reason?: string;
  /**
   * The payload the caller may persist. Absent when `changed` is false, and
   * present but not to be persisted when `dryRun` is true.
   */
  payload?: VaultPayload;
  /** Previous bytes and the moment after which restoring them is refused. */
  rollback?: { previous: MobileWrittenPayload; expiresAt: string };
}

/**
 * Re-envelopes one payload with the hybrid construction.
 *
 * Requires the write flag: a migration writes v5, and no build may publish v5
 * without it. Throws explicitly otherwise, exactly like the other writers.
 */
export function applyVaultEnvelopeMigration(
  vaultJson: string,
  payload: MobileWrittenPayload,
  passwordKey: Uint8Array,
  options: MigrationOptions = {},
): MigrationResult {
  const plan = planVaultEnvelopeMigration(payload);
  const dryRun = options.dryRun === true;

  if (!plan.applicable) {
    return {
      changed: false,
      from: plan.from,
      to: plan.from,
      dryRun,
      reason: plan.reason,
    };
  }

  const rewrapped = rewrapVaultPayloadForMobile(vaultJson, payload, passwordKey, {
    mode: "hybrid-envelope",
  });

  const windowMs = options.rollbackWindowMs ?? MIGRATION_ROLLBACK_WINDOW_MS;
  const now = options.now ?? new Date();

  return {
    changed: true,
    from: plan.from,
    to: "hybrid-envelope",
    dryRun,
    payload: rewrapped.payload as VaultPayload,
    rollback: {
      previous: payload,
      expiresAt: new Date(now.getTime() + windowMs).toISOString(),
    },
  };
}

/**
 * Returns the payload to store to undo a migration, or throws once the window
 * has passed. Restoring replaces the hybrid envelope; it never writes both.
 */
export function rollbackVaultEnvelopeMigration(
  rollback: { previous: MobileWrittenPayload; expiresAt: string },
  now: Date = new Date(),
): MobileWrittenPayload {
  const expiresAt = Date.parse(rollback.expiresAt);
  if (Number.isNaN(expiresAt)) {
    throw new Error("Invalid migration rollback window");
  }
  if (now.getTime() > expiresAt) {
    throw new Error(
      `Migration rollback window expired at ${rollback.expiresAt}`,
    );
  }
  return rollback.previous;
}
