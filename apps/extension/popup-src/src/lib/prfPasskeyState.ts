/**
 * Local, non-secret state model for the PRF passkey UI.
 *
 * WebAuthn cannot enumerate platform credentials without prompting, and Chrome
 * reports a cancelled/timed-out picker and "no matching credential" as the same
 * NotAllowedError. A failed attempt therefore never proves a credential is absent:
 * `unavailableAt` is a legacy non-secret marker ignored for eligibility. Canonical-RP
 * credentials remain attemptable, legacy records without rpId are unverified, and
 * only a malformed record or a mismatched rpId is stale.
 */

export interface PrfCredentialLike {
  credentialId: string;
  rpId?: string | null;
  createdAt?: string | null;
  lastUsedAt?: string | null;
  unavailableAt?: string | null;
  deviceName?: string;
  prfSalt?: string;
  authenticatorType?: string;
  passwordHash?: string;
  origin?: string;
}

export type PrfCredentialHealth = "usable" | "unverified" | "stale" | "unavailable";

export interface PrfCredentialSummary {
  total: number;
  usable: number;
  unverified: number;
  stale: number;
  unavailable: number;
  canAttempt: boolean;
}

export function classifyPrfCredential(
  cred: PrfCredentialLike,
  canonicalRpId: string | undefined
): PrfCredentialHealth {
  if (!cred || typeof cred.credentialId !== "string" || !cred.credentialId) {
    return "stale";
  }
  if (!cred.rpId) {
    return "unverified";
  }
  if (!canonicalRpId || cred.rpId !== canonicalRpId) {
    return "stale";
  }
  return "usable";
}

export function summarizePrfCredentials(
  creds: PrfCredentialLike[] | undefined,
  canonicalRpId: string | undefined
): PrfCredentialSummary {
  const list = Array.isArray(creds) ? creds : [];
  const summary: PrfCredentialSummary = {
    total: list.length,
    usable: 0,
    unverified: 0,
    stale: 0,
    unavailable: 0,
    canAttempt: false
  };
  for (const cred of list) {
    const health = classifyPrfCredential(cred, canonicalRpId);
    summary[health] += 1;
  }
  // Stale or unavailable credentials are not sent to WebAuthn: asking Chrome for a
  // descriptor it cannot find only produces the hybrid QR dialog. An unverified legacy
  // record may still work under the canonical default, so it can be attempted
  // explicitly with the local-device hint.
  summary.canAttempt = summary.usable > 0 || summary.unverified > 0;
  return summary;
}

export function selectPrfUnlockCredentials(
  creds: PrfCredentialLike[] | undefined,
  canonicalRpId: string | undefined
): PrfCredentialLike[] {
  const list = Array.isArray(creds) ? creds : [];
  return list.filter((cred) => {
    const health = classifyPrfCredential(cred, canonicalRpId);
    return health === "usable" || health === "unverified";
  });
}

export type PrfUnlockErrorMapping =
  | { kind: "ambiguous"; statusKey: "passkey.unlockCancelledOrUnavailable" }
  | { kind: "error"; message: string | null };

/**
 * NotAllowedError is the generic WebAuthn rejection for user cancellation, timeout,
 * or no matching local credential. Keep those causes distinct from a confirmed absence.
 */
export function mapPrfUnlockError(error: unknown): PrfUnlockErrorMapping {
  const err = error as { name?: string; message?: string } | null | undefined;
  if (err?.name === "NotAllowedError") {
    return { kind: "ambiguous", statusKey: "passkey.unlockCancelledOrUnavailable" };
  }
  return { kind: "error", message: err?.message || null };
}

export function credentialHealthLabelKey(health: PrfCredentialHealth): string {
  switch (health) {
    case "usable":
      return "passkey.statusUsable";
    case "unverified":
      return "passkey.statusUnverified";
    case "stale":
      return "passkey.statusStale";
    default:
      return "passkey.statusUnavailable";
  }
}
