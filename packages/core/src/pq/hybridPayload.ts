/**
 * v5 vault payload: same ciphertext as v4, but the master key is sealed by the
 * hybrid envelope (`packages/core/src/pq/hybridEnvelope.ts`) instead of the
 * secp256k1 one.
 *
 * Nothing else changes, so a v5 payload still holds `{ciphertext, nonce,
 * envelope, version}` and every reader that already reads `envelope` keeps
 * working once it knows the hybrid label.
 */
import { encryptVault, generateMasterKey } from "../crypto";
import { PAYLOAD_VERSION_V5 } from "../payloadVersion";
import type { VaultPayload } from "../types";
import { createHybridEnvelope } from "./hybridEnvelope";
import { deriveHybridIdentity } from "./hybrid";
import { isPqHybridWriteEnabled } from "./flags";

export interface CreateHybridVaultPayloadOptions {
  /**
   * Secret material the hybrid identity is derived from. In the web client it
   * is the password-derived key material that already seals the secp256k1
   * envelope, so no extra secret has to be stored or synced.
   */
  masterMaterial: Uint8Array;
  /** Envelope nonce / seeds, for frozen vectors only. */
  envelopeOptions?: Parameters<typeof createHybridEnvelope>[2];
}

export interface HybridVaultPayloadResult {
  payload: VaultPayload;
  masterKey: Uint8Array;
}

/**
 * Seals a vault as a v5 payload.
 *
 * Refused unless the write flag is on: publishing v5 before the whole fleet
 * reads it would strand every older client on an unopenable payload.
 */
export function createHybridVaultPayload(
vaultJson: string,
opts: CreateHybridVaultPayloadOptions)
: HybridVaultPayloadResult {
  if (!isPqHybridWriteEnabled()) {
    throw new Error(
      "Hybrid payload writes are disabled (VK_PQ_HYBRID_WRITE=1 or " +
      "setPqHybridWriteEnabled(true) is required)"
    );
  }

  const masterKey = generateMasterKey();
  const encrypted = encryptVault(vaultJson, masterKey, { wipeKeyAfterUse: false });
  const identity = deriveHybridIdentity(opts.masterMaterial);
  const envelope = createHybridEnvelope(
    masterKey,
    identity.publicKey,
    opts.envelopeOptions
  );

  return {
    payload: {
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      envelope,
      commitment: encrypted.commitment,
      version: PAYLOAD_VERSION_V5
    },
    masterKey
  };
}
