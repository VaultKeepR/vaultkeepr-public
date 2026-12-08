import type { VaultPayload } from "./types";
import { encryptVault, generateMasterKey } from "./crypto";
import { createKeyEnvelope } from "./envelope";
import { ENVELOPE_ALG_HYBRID, resolveEnvelopeAlgorithm } from "./cryptoAgility";
import { PAYLOAD_VERSION_V5 } from "./payloadVersion";

export function createVaultPayload(
vaultJson: string,
walletPublicKeyHex: string)
: {payload: VaultPayload;masterKey: Uint8Array;} {
  const masterKey = generateMasterKey();
  const encrypted = encryptVault(vaultJson, masterKey, { wipeKeyAfterUse: false });
  const envelope = createKeyEnvelope(masterKey, walletPublicKeyHex);

  return {
    payload: {
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      envelope,
      version: 1
    },
    masterKey
  };
}

/**
 * Reads a payload on the way in. The envelope header is resolved here so an
 * unknown construction is refused at the boundary, before any unlock code
 * runs, and a v5 payload is required to carry the hybrid envelope it promises.
 */
export function parseVaultPayload(json: string): VaultPayload {
  const parsed = JSON.parse(json);
  if (!parsed.ciphertext || !parsed.envelope) {
    throw new Error("Invalid vault payload format");
  }

  const algorithm = resolveEnvelopeAlgorithm(parsed.envelope);
  const version = typeof parsed.version === "number" ? parsed.version : 1;

  if (version === PAYLOAD_VERSION_V5 && algorithm !== ENVELOPE_ALG_HYBRID) {
    throw new Error("Invalid vault payload: v5 requires a hybrid envelope");
  }

  return { ...(parsed as VaultPayload), version };
}