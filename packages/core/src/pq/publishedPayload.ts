/**
 * The published form of a vault payload: what a client is allowed to upload,
 * and what every reader must therefore be able to open.
 *
 * Until this module existed, the same blob meant different things depending
 * on which client wrote it: `salt` on web, `saltHex` in mobile storage, no
 * salt at all in older uploads. Readers inferred the shape from the file they
 * happened to read, and the upload route enforced a rule (`version >= 3`
 * requires a hex `salt` of at least 32 characters) that no writer shared with
 * it. That is how a published v5 payload could end up impossible to open.
 *
 * The rule, stated once and used by every writer and every reader:
 *
 * 1. `version` is the only discriminant. A blob without one is v1 (legacy
 *    envelope, unlabelled secp256k1) — never upgraded silently.
 * 2. From v3 on, a published payload carries `salt`: the Argon2id salt, hex,
 *    at least 32 characters. The local-storage spelling `saltHex` is an alias
 *    for a file on disk, never a published field; a published blob that only
 *    has `saltHex` is refused as `no-salt`.
 * 3. Two families share this envelope of fields. A payload with a key
 *    `envelope` is the wallet/owner-proof family; one without is the password
 *    family, whose key comes from the Argon2id salt alone (the web sync
 *    payload and the older uploads). The family is reported, never inferred
 *    from the absence of a field later on.
 * 4. v5 carries the hybrid envelope (`x25519-ml-kem-768-hkdf-sha256`) and v4
 *    and below carry the secp256k1 one. A mismatch is refused instead of
 *    failing later inside a key-derivation routine. A v5 payload without an
 *    envelope is refused too: no writer of this fleet can seal v5 that way.
 * 5. A version above what the reader implements is refused as
 *    `version-too-new`, so the caller can ask for an update instead of
 *    showing a corrupt-vault error.
 *
 * Refusals are typed (`PublishedPayloadError.code`) and carry the version the
 * blob announced: that pair is what the downgrade telemetry records.
 */
import type { EnvelopeAlgorithm } from "../cryptoAgility";
import {
  ENVELOPE_ALG_HYBRID,
  resolveEnvelopeAlgorithm
} from "../cryptoAgility";
import type { KeyEnvelope } from "../types";
import {
  PAYLOAD_VERSION_V1,
  PAYLOAD_VERSION_V3,
  PAYLOAD_VERSION_V5
} from "../payloadVersion";

/** Minimum hex length of the Argon2id salt, same rule as the upload route. */
export const PUBLISHED_MIN_SALT_HEX_LENGTH = 32;
/** Minimum hex length of the encrypted vault body, same rule as the route. */
export const PUBLISHED_MIN_CIPHERTEXT_HEX_LENGTH = 64;
/** Minimum hex length of the nonce, same rule as the route. */
export const PUBLISHED_MIN_NONCE_HEX_LENGTH = 48;

/** Highest payload version any build of this fleet writes. */
export const PUBLISHED_MAX_PAYLOAD_VERSION = PAYLOAD_VERSION_V5;

export type PublishedPayloadRefusal =
"malformed" |
"version-too-new" |
"no-salt" |
"unknown-alg" |
"alg-version-mismatch";

/** A published payload this build refuses to accept. */
export class PublishedPayloadError extends Error {
  readonly code: PublishedPayloadRefusal;
  /** Payload version the blob announced, when it announced a usable one. */
  readonly version?: number;

  constructor(code: PublishedPayloadRefusal, message: string, version?: number) {
    super(message);
    this.name = "PublishedPayloadError";
    this.code = code;
    if (version !== undefined) this.version = version;
  }
}

/** Which published family the blob belongs to, see rule 3 above. */
export type PublishedPayloadFamily = "envelope" | "password";

/** The parsed, still-encrypted published payload. */
export interface PublishedPayload {
  ciphertext: string;
  nonce: string;
  /** Argon2id salt, hex. Required from v3 on. */
  salt?: string;
  commitment?: string;
  /** Present on the wallet family only; v5 always carries one. */
  envelope?: KeyEnvelope;
  version: number;
  /** `null` on the password family: there is no envelope to open. */
  algorithm: EnvelopeAlgorithm | null;
  family: PublishedPayloadFamily;
}

export interface ParsePublishedPayloadOptions {
  /**
   * Highest version this reader implements. Defaults to the highest version
   * this build knows; a client pinned to v4 passes
   * `PAYLOAD_VERSION_V4` to surface `version-too-new` instead of failing
   * later on an envelope it cannot open.
   */
  maxVersion?: number;
}

/** True from the first version whose key material comes from the salt. */
export function publishedPayloadRequiresSalt(version: number): boolean {
  return version >= PAYLOAD_VERSION_V3;
}

const HEX_RE = /^[0-9a-fA-F]+$/;

function isHex(value: unknown, minLength: number): value is string {
  return (
    typeof value === "string" &&
    value.length >= minLength &&
    HEX_RE.test(value));

}

function malformed(message: string, version?: number): PublishedPayloadError {
  return new PublishedPayloadError("malformed", message, version);
}

function asObject(json: unknown): Record<string, unknown> {
  if (typeof json === "string") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw malformed("Published payload is not valid JSON");
    }
    return asObject(parsed);
  }
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw malformed("Published payload is not a JSON object");
  }
  return json as Record<string, unknown>;
}

/**
 * Reads only the announced version, without touching key material. Used by
 * callers that must decide what to do before parsing (telemetry, upgrade
 * prompts, pointer comparison). A blob without a version is v1.
 */
export function readPublishedPayloadVersion(json: unknown): number {
  const raw = asObject(json);
  const declared = raw.version;
  if (declared === undefined || declared === null) return PAYLOAD_VERSION_V1;
  if (typeof declared !== "number" || !Number.isInteger(declared) || declared < 1) {
    throw malformed(`Published payload version is not a positive integer: ${String(declared)}`);
  }
  return declared;
}

/**
 * Parses and validates a published payload, or throws a typed
 * `PublishedPayloadError`. It never derives a key: this is the boundary check
 * that runs before any unlock code.
 */
export function parsePublishedPayload(
json: unknown,
options: ParsePublishedPayloadOptions = {})
: PublishedPayload {
  const raw = asObject(json);
  const maxVersion = options.maxVersion ?? PUBLISHED_MAX_PAYLOAD_VERSION;

  const version = readPublishedPayloadVersion(raw);

  if (version > maxVersion) {
    throw new PublishedPayloadError(
      "version-too-new",
      `Payload version ${version} is newer than this reader implements (${maxVersion})`,
      version
    );
  }

  if (!isHex(raw.ciphertext, PUBLISHED_MIN_CIPHERTEXT_HEX_LENGTH)) {
    throw malformed(
      `Published payload ciphertext must be at least ${PUBLISHED_MIN_CIPHERTEXT_HEX_LENGTH} hex characters`,
      version
    );
  }

  if (!isHex(raw.nonce, PUBLISHED_MIN_NONCE_HEX_LENGTH)) {
    throw malformed(
      `Published payload nonce must be at least ${PUBLISHED_MIN_NONCE_HEX_LENGTH} hex characters`,
      version
    );
  }

  const hasEnvelope = raw.envelope !== undefined && raw.envelope !== null;
  if (hasEnvelope && typeof raw.envelope !== "object") {
    throw malformed("Published payload envelope is not an object", version);
  }

  let algorithm: EnvelopeAlgorithm | null = null;
  if (hasEnvelope) {
    try {
      algorithm = resolveEnvelopeAlgorithm(raw.envelope as KeyEnvelope);
    } catch (error) {
      throw new PublishedPayloadError(
        "unknown-alg",
        `Published payload envelope cannot be opened by this build: ${(error as Error).message}`,
        version
      );
    }
  }

  const expectsHybrid = version >= PAYLOAD_VERSION_V5;
  if (expectsHybrid && !hasEnvelope) {
    throw new PublishedPayloadError(
      "alg-version-mismatch",
      `Payload v${version} must carry the hybrid envelope, found none`,
      version
    );
  }
  if (expectsHybrid && algorithm !== ENVELOPE_ALG_HYBRID) {
    throw new PublishedPayloadError(
      "alg-version-mismatch",
      `Payload v${version} must carry the hybrid envelope, found ${algorithm}`,
      version
    );
  }
  if (!expectsHybrid && algorithm === ENVELOPE_ALG_HYBRID) {
    // A hybrid envelope on a pre-v5 version is a writer bug: readers would
    // pick the secp256k1 key and fail inside an unlock routine.
    throw new PublishedPayloadError(
      "alg-version-mismatch",
      `Payload v${version} must not carry the hybrid envelope`,
      version
    );
  }

  const salt = raw.salt;
  if (publishedPayloadRequiresSalt(version)) {
    if (!isHex(salt, PUBLISHED_MIN_SALT_HEX_LENGTH)) {
      const alias = typeof raw.saltHex === "string" && (raw.saltHex as string).length > 0;
      throw new PublishedPayloadError(
        "no-salt",
        alias ?
        `Payload v${version} carries only the local-storage alias saltHex; a published payload must carry salt` :
        `Payload v${version} must carry salt (at least ${PUBLISHED_MIN_SALT_HEX_LENGTH} hex characters)`,
        version
      );
    }
  } else if (salt !== undefined && !isHex(salt, 2)) {
    throw malformed("Published payload salt is not hex", version);
  }

  const commitment = raw.commitment;
  if (commitment !== undefined && typeof commitment !== "string") {
    throw malformed("Published payload commitment is not a string", version);
  }

  return {
    ciphertext: raw.ciphertext,
    nonce: raw.nonce,
    ...(typeof salt === "string" ? { salt: salt.toLowerCase() } : {}),
    ...(typeof commitment === "string" ? { commitment } : {}),
    ...(hasEnvelope ? { envelope: raw.envelope as KeyEnvelope } : {}),
    version,
    algorithm,
    family: hasEnvelope ? "envelope" : "password"
  };
}

/** Convenience boolean form for callers that only branch on acceptability. */
export function isPublishedPayloadReadable(
json: unknown,
options: ParsePublishedPayloadOptions = {})
: boolean {
  try {
    parsePublishedPayload(json, options);
    return true;
  } catch {
    return false;
  }
}

/**
 * Writer side: the last gate before an upload. Throws `no-salt` when the blob
 * about to be published only has the local alias, so a payload that no other
 * client could open never leaves the device.
 */
export function assertPublishedPayload(json: unknown): PublishedPayload {
  return parsePublishedPayload(json, { maxVersion: PUBLISHED_MAX_PAYLOAD_VERSION });
}
