/**
 * One place that decides which construction opens an envelope, so the five
 * platforms cannot drift apart on the rule.
 *
 * Read rule: the algorithm label decides. Unknown labels are refused by
 * `resolveEnvelopeAlgorithm` before any key is touched; a hybrid envelope is
 * never fed to secp256k1 ECDH, and the reverse.
 *
 * A hybrid envelope is also refused outright while the read kill switch is
 * armed (`isPqHybridReadEnabled()` false), so the fleet can go back to "v4
 * only" without publishing a new build. The refusal happens before any key
 * derivation or decapsulation.
 */
import type {
  HybridKeyEnvelope,
  KeyEnvelope,
  Secp256k1KeyEnvelope,
  VaultPayload
} from "../types";
import {
  ENVELOPE_ALG_HYBRID,
  ENVELOPE_ALG_SECP256K1,
  resolveEnvelopeAlgorithm
} from "../cryptoAgility";
import { decryptKeyEnvelope } from "../envelope";
import { decryptHybridEnvelope } from "./hybridEnvelope";
import { deriveHybridIdentity } from "./hybrid";
import { isPqHybridReadEnabled } from "./flags";

export const PQ_HYBRID_READ_DISABLED =
"Hybrid payload reads are disabled by the kill switch (VK_PQ_HYBRID_READ=0): " +
"this build refuses v5 payloads instead of opening them";

export interface OpenEnvelopeKeys {
  /** secp256k1 private key, hex, as used by the v1/v2 envelopes. */
  secp256k1PrivateKeyHex?: string;
  /**
   * Secret material the hybrid identity is derived from (password-derived key
   * material, wallet private key bytes). Same material as the secp256k1 key in
   * the clients that seal to themselves.
   */
  hybridMasterMaterial?: Uint8Array;
}

/**
 * Opens any envelope this build supports, with the matching key.
 *
 * `secp256k1PrivateKeyHex` is only read for secp256k1 envelopes and
 * `hybridMasterMaterial` only for hybrid ones, so passing both is safe and is
 * what a client that does not know the format yet should do.
 */
export function openKeyEnvelope(
envelope: KeyEnvelope,
keys: OpenEnvelopeKeys)
: Uint8Array {
  const algorithm = resolveEnvelopeAlgorithm(envelope);

  if (algorithm === ENVELOPE_ALG_SECP256K1) {
    if (!keys.secp256k1PrivateKeyHex) {
      throw new Error("Missing secp256k1 private key for this envelope");
    }
    return decryptKeyEnvelope(
      envelope as Secp256k1KeyEnvelope,
      keys.secp256k1PrivateKeyHex
    );
  }

  if (algorithm === ENVELOPE_ALG_HYBRID) {
    if (!isPqHybridReadEnabled()) {
      throw new Error(PQ_HYBRID_READ_DISABLED);
    }
    if (!keys.hybridMasterMaterial) {
      throw new Error("Missing hybrid key material for this envelope");
    }
    const identity = deriveHybridIdentity(keys.hybridMasterMaterial);
    return decryptHybridEnvelope(
      envelope as HybridKeyEnvelope,
      identity.secretKey,
      identity.publicKey
    );
  }

  throw new Error(`Unsupported envelope algorithm: ${algorithm}`);
}

/** Convenience wrapper for the whole payload shape. */
export function openVaultPayloadMasterKey(
payload: VaultPayload,
keys: OpenEnvelopeKeys)
: Uint8Array {
  if (!payload?.envelope) {
    throw new Error("Invalid vault payload: missing envelope");
  }
  return openKeyEnvelope(payload.envelope, keys);
}
