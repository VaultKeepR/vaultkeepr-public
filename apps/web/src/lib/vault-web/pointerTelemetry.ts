import { logger, redactAddress } from "@vaultkeepr/logger";

/**
 * A writer announced a payload version below the one the pointer already holds.
 * The comparison is done against the pointer, never against the writer's claim alone,
 * so a replayed or stale client cannot pull the fleet back to an older format.
 */
export type PointerDowngradeAttempt = {
  wallet: string;
  announcedPayloadVersion: number;
  announcedClientVersion: string | null;
  storedPayloadVersion: number;
  storedMinReaderVersion: string | null;
};

/**
 * Journalises the attempt. Called *before* the 409 is returned: an unlogged
 * refusal would hide the very signal this lot exists to collect.
 * Logged at `error` level because that is the level production keeps enabled.
 */
export function logPointerDowngradeAttempt(attempt: PointerDowngradeAttempt): void {
  logger.error("[pq-pointer] downgrade-attempt refused", {
    event: "pq_pointer_downgrade_attempt",
    wallet: redactAddress(attempt.wallet),
    announcedPayloadVersion: attempt.announcedPayloadVersion,
    announcedClientVersion: attempt.announcedClientVersion,
    storedPayloadVersion: attempt.storedPayloadVersion,
    versionDelta: attempt.announcedPayloadVersion - attempt.storedPayloadVersion,
    minReaderVersion: attempt.storedMinReaderVersion
  });
}
