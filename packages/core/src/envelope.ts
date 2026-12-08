import { secp256k1 } from "@noble/curves/secp256k1.js";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { randomBytes } from "@noble/ciphers/utils.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import type { KeyEnvelope, Secp256k1KeyEnvelope } from "./types";
import {
  ENVELOPE_ALG_SECP256K1,
  ENVELOPE_VERSION_AGILE,
  resolveEnvelopeAlgorithm
} from "./cryptoAgility";

const NONCE_LENGTH = 24;
const KEY_LENGTH = 32;

const HKDF_INFO = new TextEncoder().encode("vaultkeepr-v3-envelope-encryption");

function deriveEncryptionKey(sharedSecret: Uint8Array): Uint8Array {
  return hkdf(sha256, sharedSecret, undefined, HKDF_INFO, KEY_LENGTH);
}

export interface CreateKeyEnvelopeOptions {
  /**
   * Fixed ephemeral secret, used to freeze test vectors. Production callers
   * must leave it undefined so each envelope gets a fresh key.
   */
  ephemeralSecretKey?: Uint8Array;
  /**
   * Fixed nonce, used to freeze test vectors. Production callers must leave it
   * undefined so each envelope gets a fresh nonce.
   */
  nonce?: Uint8Array;
}

/**
 * Seals `masterKey` for the recipient.
 *
 * The written envelope declares `v: 2` and its algorithm label. Readers that
 * predate the label simply ignore the two extra fields, so writing them keeps
 * old clients able to open new envelopes.
 */
export function createKeyEnvelope(
masterKey: Uint8Array,
recipientPublicKeyHex: string,
opts: CreateKeyEnvelopeOptions = {})
: KeyEnvelope {
  const recipientPub = hexToBytes(recipientPublicKeyHex.replace(/^0x/, ""));
  const ephemeralSecret =
  opts.ephemeralSecretKey ?? secp256k1.utils.randomSecretKey();
  const ephemeralPublic = secp256k1.getPublicKey(ephemeralSecret, false);

  const sharedSecret = secp256k1.getSharedSecret(
    ephemeralSecret,
    recipientPub,
    false
  );
  const sharedSecretBytes = sharedSecret.slice(1);
  const encryptionKey = deriveEncryptionKey(sharedSecretBytes);

  const nonce = opts.nonce ?? randomBytes(NONCE_LENGTH);
  const chacha = xchacha20poly1305(encryptionKey, nonce);
  const ciphertext = chacha.encrypt(masterKey);

  return {
    v: ENVELOPE_VERSION_AGILE,
    alg: ENVELOPE_ALG_SECP256K1,
    ephemeralPublicKey: bytesToHex(ephemeralPublic),
    ciphertext: bytesToHex(ciphertext),
    nonce: bytesToHex(nonce)
  };
}

/**
 * Opens an envelope with the recipient private key.
 *
 * The header is resolved before any key is read: an envelope that declares an
 * algorithm this build does not implement fails with an explicit error instead
 * of being run through secp256k1 ECDH.
 */
export function decryptKeyEnvelope(
envelope: KeyEnvelope,
recipientPrivateKeyHex: string)
: Uint8Array {
  const algorithm = resolveEnvelopeAlgorithm(envelope);
  if (algorithm !== ENVELOPE_ALG_SECP256K1) {
    throw new Error(
      `Not a secp256k1 envelope: ${algorithm}. ` +
      "Open it with decryptHybridEnvelope and its hybrid key."
    );
  }

  const fields = envelope as Secp256k1KeyEnvelope;
  if (
  typeof fields.ephemeralPublicKey !== "string" ||
  typeof fields.ciphertext !== "string" ||
  typeof fields.nonce !== "string")
  {
    throw new Error("Invalid key envelope: missing field");
  }

  const privKey = hexToBytes(recipientPrivateKeyHex.replace(/^0x/, ""));
  const ephemeralPub = hexToBytes(
    fields.ephemeralPublicKey.replace(/^0x/, "")
  );

  const sharedSecret = secp256k1.getSharedSecret(privKey, ephemeralPub, false);
  const sharedSecretBytes = sharedSecret.slice(1);
  const encryptionKey = deriveEncryptionKey(sharedSecretBytes);

  const nonce = hexToBytes(fields.nonce);
  const ciphertext = hexToBytes(fields.ciphertext);
  const chacha = xchacha20poly1305(encryptionKey, nonce);
  return chacha.decrypt(ciphertext);
}
