import { isPrfEncryptedBlob } from "../../../lib/prf-password-crypto.js";
import { envelopeKid } from "../../../lib/prf-password-envelopes.js";

export interface PrfCredentialRecord {
  credentialId?: string;
  passwordHash?: string;
  deviceName?: string;
  createdAt?: string;
}

export interface PairPrfCoverageState {
  credentials: PrfCredentialRecord[];
  vaultMode: string | null;
  cachedPrfPasswordBlob: string | null;
}

export interface PairPrfCoverageInput extends PairPrfCoverageState {
  payloadAuthType: "password" | "passkey";
  payloadMasterPassword: string;
  payloadPasswordHash?: string;
}

export type PairPrfCoverageVerdict =
  | "covered-exact-password-hash"
  | "covered-plain-password-match"
  | "covered-mode-approximate"
  | "not-covered-no-records"
  | "not-covered-password-hash-mismatch"
  | "not-covered-plain-password-mismatch"
  | "not-covered-no-blob";

export interface PairPrfCoverageResult {
  covered: boolean;
  verdict: PairPrfCoverageVerdict;
  approximate: boolean;
}

/**
 * Post-import PRF coverage predicate for a pair-received vault.
 *
 * Exact predicate (requires an interactive PRF eval, therefore NOT usable here):
 * records exist AND decryptPasswordFromPrf(vaultKeeperPrfCachedPassword, prfKey) === payload.masterPassword
 * (or, in prf-only mode, prfKey === payload.masterPassword).
 *
 * Implemented approximation, in order:
 * 1. Non-blob (plain) cached password: exact string comparison.
 * 2. Encrypted blob: the enrolled record exposes passwordHash (SHA-256 of the
 *    password wrapped at enroll time, see PASSKEY_PRF_ENROLL), a NON-interactive
 *    exact check. Match -> covered; mismatch -> not covered (the blob would
 *    restore a different password). Residual caveat: the blob may have been
 *    re-encrypted after enroll with a later unlock password while passwordHash
 *    was not refreshed, which can yield a false "not covered" -> re-enroll, a
 *    safe outcome.
 * 3. Without passwordHash on the record: fall back to the approximation
 *    records exist AND the blob exists. Approximate.
 *
 * prf-only mode deliberately has NO special case: the device's cached blob
 * wraps the DEVICE-local prfKey (restorePasswordlessPrfPassword trusts
 * vaultKeeperVaultMode === "prf-only"), so a foreign prf-only vault MUST NOT be
 * assumed covered from its 64-hex key alone — that would silently lock the user
 * into the wrong vault state. Because enroll records
 * passwordHash = SHA-256(cachedPassword) and in prf-only mode the cached
 * password IS the device prfKey, the hash comparison in (2) decides exactly:
 * device key -> covered-exact-password-hash; foreign key ->
 * not-covered-password-hash-mismatch -> re-enroll CTA -> enroll re-wraps the
 * CURRENT cached password (the RECEIVED key, set by PAIR_SYNC_CACHED_PASSWORD
 * at replace-import unlock). Legacy records without passwordHash still fall
 * through to the (3) approximation.
 *
 * payloadAuthType is accepted and normalized but NOT used by the predicate.
 * The blob's own credential id selects which record is inspected. A v1 blob without a
 * kid, or records without a matching credential, fall back to "any record whose
 * passwordHash matches" so a profile with several passkeys is not judged from the
 * first entry of the list.
 */

export function evaluatePairPrfCoverage(
  input: PairPrfCoverageInput
): PairPrfCoverageResult {
  const credentials = Array.isArray(input.credentials) ? input.credentials : [];
  if (credentials.length === 0) {
    return { covered: false, verdict: "not-covered-no-records", approximate: false };
  }

  const password =
    typeof input.payloadMasterPassword === "string"
      ? input.payloadMasterPassword
      : "";

  const blob =
    typeof input.cachedPrfPasswordBlob === "string"
      ? input.cachedPrfPasswordBlob
      : "";
  if (!blob) {
    return { covered: false, verdict: "not-covered-no-blob", approximate: false };
  }

  if (!isPrfEncryptedBlob(blob)) {
    if (blob === password) {
      return {
        covered: true,
        verdict: "covered-plain-password-match",
        approximate: false
      };
    }
    return {
      covered: false,
      verdict: "not-covered-plain-password-mismatch",
      approximate: false
    };
  }

  const blobKid = envelopeKid(blob);
  const kidRecord = blobKid
    ? credentials.find((record) => record?.credentialId === blobKid)
    : undefined;
  const hashRecords = kidRecord ? [kidRecord] : credentials;
  const enrolledHashes = hashRecords
    .map((record) =>
      typeof record?.passwordHash === "string"
        ? record.passwordHash.toLowerCase()
        : ""
    )
    .filter((hash) => hash.length > 0);
  if (
    input.payloadPasswordHash &&
    enrolledHashes.includes(input.payloadPasswordHash.toLowerCase())
  ) {
    return { covered: true, verdict: "covered-exact-password-hash", approximate: false };
  }
  if (input.payloadPasswordHash && enrolledHashes.length > 0) {
    return {
      covered: false,
      verdict: "not-covered-password-hash-mismatch",
      approximate: false
    };
  }

  return { covered: true, verdict: "covered-mode-approximate", approximate: true };
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return Array.from(new Uint8Array(digest)).
  map((b) => b.toString(16).padStart(2, "0")).
  join("");
}

export async function readPairPrfCoverageState(): Promise<PairPrfCoverageState> {
  const local = await chrome.storage.local.get([
    "vaultKeeperPrfCredentials",
    "vaultKeeperVaultMode",
    "vaultKeeperPrfCachedPassword"
  ]);
  let sessionBlob: string | null = null;
  try {
    const session = await chrome.storage.session.get("vaultKeeperPrfCachedPassword");
    sessionBlob =
      typeof session?.vaultKeeperPrfCachedPassword === "string"
        ? session.vaultKeeperPrfCachedPassword
        : null;
  } catch {
    sessionBlob = null;
  }
  const localBlob =
    typeof local?.vaultKeeperPrfCachedPassword === "string"
      ? local.vaultKeeperPrfCachedPassword
      : null;
  return {
    credentials: Array.isArray(local?.vaultKeeperPrfCredentials)
      ? (local.vaultKeeperPrfCredentials as PrfCredentialRecord[])
      : [],
    vaultMode:
      typeof local?.vaultKeeperVaultMode === "string"
        ? local.vaultKeeperVaultMode
        : null,
    cachedPrfPasswordBlob: sessionBlob || localBlob
  };
}

export async function evaluatePairPrfCoverageFromStorage(payload: {
  authType?: "password" | "passkey";
  masterPassword: string;
}): Promise<PairPrfCoverageResult> {
  const state = await readPairPrfCoverageState();
  let payloadPasswordHash: string | undefined;
  try {
    payloadPasswordHash = await sha256Hex(payload.masterPassword);
  } catch {
    payloadPasswordHash = undefined;
  }
  return evaluatePairPrfCoverage({
    ...state,
    payloadAuthType: payload.authType === "passkey" ? "passkey" : "password",
    payloadMasterPassword: payload.masterPassword,
    payloadPasswordHash
  });
}
