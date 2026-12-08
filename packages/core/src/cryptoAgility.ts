/**
 * Cryptographic agility for the key envelopes, shares, mandates and pair
 * payloads: every format carries a version and an algorithm label, so a
 * future post-quantum construction can be introduced without guessing what
 * an old blob was encrypted with.
 *
 * Rules, shared by all callers:
 * - A missing version or algorithm means the historical secp256k1 / P-256
 *   construction (legacy blobs written before this module existed).
 * - A declared algorithm this build does not implement is refused with an
 *   explicit error, before any key material is touched. A reader must never
 *   run one construction on a key of another type.
 * - A missing declaration is never upgraded silently on read: the parser
 *   reports what it found and the caller decides.
 */

/** Envelope v1: historical, unlabelled secp256k1 ECDH + HKDF-SHA256 + XChaCha20-Poly1305. */
export const ENVELOPE_VERSION_LEGACY = 1;

/** Envelope v2: same construction, but the algorithm is written down. */
export const ENVELOPE_VERSION_AGILE = 2;

export const ENVELOPE_ALG_SECP256K1 =
"secp256k1-ecdh-hkdf-sha256-xchacha20poly1305" as const;

/**
 * Envelope v2 with the hybrid construction: X25519 + ML-KEM-768, combined by
 * HKDF-SHA256 with a transcript binding. The payload is a compact base64 blob
 * (`b`), not hex fields, because the ML-KEM-768 ciphertext alone is 1088 bytes.
 */
export const ENVELOPE_ALG_HYBRID =
"x25519-ml-kem-768-hkdf-sha256" as const;

export type EnvelopeAlgorithm =
typeof ENVELOPE_ALG_SECP256K1 |
typeof ENVELOPE_ALG_HYBRID;

/** Algorithm labels this build can actually open today. */
const SUPPORTED_ENVELOPE_ALGORITHMS: readonly string[] = [
ENVELOPE_ALG_SECP256K1,
ENVELOPE_ALG_HYBRID];



export interface EnvelopeHeader {
  /**
   * Encoded payload of a hybrid envelope (base64). Only hybrid envelopes use
   * it; the secp256k1 envelope keeps its three hex fields.
   */
  b?: string;
  /** Absent on envelopes written before the algorithm was declared. */
  v?: number;
  /** Absent on envelopes written before the algorithm was declared. */
  alg?: string;
}

/**
 * Reads the `v`/`alg` header of an envelope and returns the construction to
 * use. Throws on any header this build cannot honour.
 */
export function resolveEnvelopeAlgorithm(envelope: EnvelopeHeader): EnvelopeAlgorithm {
  const rawVersion = envelope?.v;
  const rawAlgorithm = envelope?.alg;

  if (
  rawVersion !== undefined &&
  (typeof rawVersion !== "number" || !Number.isInteger(rawVersion)))
  {
    throw new Error("Unsupported envelope version: not an integer");
  }

  if (rawAlgorithm !== undefined && typeof rawAlgorithm !== "string") {
    throw new Error("Unsupported envelope algorithm: not a string");
  }

  const version =
  rawVersion === undefined ? ENVELOPE_VERSION_LEGACY : rawVersion;

  if (
  version !== ENVELOPE_VERSION_LEGACY &&
  version !== ENVELOPE_VERSION_AGILE)
  {
    throw new Error(`Unsupported envelope version: ${version}`);
  }

  if (rawAlgorithm === undefined) {
    return ENVELOPE_ALG_SECP256K1;
  }

  if (!SUPPORTED_ENVELOPE_ALGORITHMS.includes(rawAlgorithm)) {
    throw new Error(
      `Unsupported envelope algorithm: ${rawAlgorithm} (envelope v${version}). ` +
      `This build only implements ${SUPPORTED_ENVELOPE_ALGORITHMS.join(", ")}.`
    );
  }

  return rawAlgorithm as EnvelopeAlgorithm;
}

/**
 * True when the envelope is a hybrid one. Used by callers that must pick the
 * matching private key before opening anything.
 */
export function isHybridEnvelope(
envelope: EnvelopeHeader | null | undefined)
: boolean {
  return (
    !!envelope &&
    typeof envelope === "object" &&
    envelope.alg === ENVELOPE_ALG_HYBRID);

}

/**
 * True when the header declares a construction this build does not know.
 * Callers that only inspect blobs can use it instead of catching.
 */
export function isUnsupportedEnvelopeHeader(envelope: EnvelopeHeader): boolean {
  try {
    resolveEnvelopeAlgorithm(envelope);
    return false;
  } catch {
    return true;
  }
}
