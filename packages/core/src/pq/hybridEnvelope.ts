/**
 * Hybrid key envelope: the secp256k1 envelope's post-quantum counterpart.
 *
 * Wire shape, compact on purpose (a JSON with four hex fields would be 2.5 KB
 * for the same content):
 *
 *   { v: 2, alg: "x25519-ml-kem-768-hkdf-sha256", b: "<base64>" }
 *
 * and the decoded `b`:
 *
 *   [format 0x01][x25519 ephemeral public 32][ml-kem-768 ciphertext 1088]
 *   [nonce 24][xchacha20-poly1305 wrapped master key]
 *
 * 1193 bytes, 1592 base64 characters, against 326 bytes of JSON for the
 * secp256k1 envelope: the price of an ML-KEM-768 ciphertext and a public key.
 * The 1024-byte cap of `VaultKeeperFragments` stays untouched because this
 * envelope is off-chain only.
 */
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { randomBytes } from "@noble/ciphers/utils.js";
import { concatBytes } from "@noble/hashes/utils.js";

import type { HybridKeyEnvelope } from "../types";
import {
  ENVELOPE_ALG_HYBRID,
  ENVELOPE_VERSION_AGILE,
  resolveEnvelopeAlgorithm
} from "../cryptoAgility";
import { bytesToBase64, base64ToBytes } from "./base64";
import {
  HYBRID_CIPHERTEXT_LENGTH,
  MLKEM768_CIPHERTEXT_LENGTH,
  HYBRID_PUBLIC_KEY_LENGTH,
  X25519_PUBLIC_KEY_LENGTH,
  hybridDecapsulate,
  hybridEncapsulate
} from "./hybrid";

/** First byte of the decoded payload. A new layout gets the next value. */
export const HYBRID_ENVELOPE_FORMAT = 0x01;

export const ENVELOPE_NONCE_LENGTH = 24;
const TAG_LENGTH = 16;
const MIN_WRAPPED_LENGTH = 16 + TAG_LENGTH;

const HYBRID_PREFIX_LENGTH =
1 + X25519_PUBLIC_KEY_LENGTH + MLKEM768_CIPHERTEXT_LENGTH + ENVELOPE_NONCE_LENGTH;

export interface CreateHybridEnvelopeOptions {
  /** Fixed ephemeral X25519 secret, for frozen vectors only. */
  ephSeed?: Uint8Array;
  /** Fixed ML-KEM-768 message, for frozen vectors only. */
  msg?: Uint8Array;
  /** Fixed nonce, for frozen vectors only. */
  nonce?: Uint8Array;
}

/** Seals `masterKey` for the holder of `hybridPublicKey`. */
export function createHybridEnvelope(
masterKey: Uint8Array,
hybridPublicKey: Uint8Array,
opts: CreateHybridEnvelopeOptions = {})
: HybridKeyEnvelope {
  if (!(masterKey instanceof Uint8Array) || masterKey.length < 16) {
    throw new Error("Invalid master key for hybrid envelope");
  }

  const { cipherText, sharedSecret } = hybridEncapsulate(hybridPublicKey, {
    ephSeed: opts.ephSeed,
    msg: opts.msg
  });

  const nonce = opts.nonce ?? randomBytes(ENVELOPE_NONCE_LENGTH);
  if (nonce.length !== ENVELOPE_NONCE_LENGTH) {
    throw new Error("Invalid nonce for hybrid envelope");
  }

  const wrapped = xchacha20poly1305(sharedSecret, nonce).encrypt(masterKey);
  const body = concatBytes(
    new Uint8Array([HYBRID_ENVELOPE_FORMAT]),
    cipherText,
    nonce,
    wrapped
  );

  return {
    v: ENVELOPE_VERSION_AGILE,
    alg: ENVELOPE_ALG_HYBRID,
    b: bytesToBase64(body)
  };
}

/** Opens a hybrid envelope with the holder's hybrid secret key. */
export function decryptHybridEnvelope(
envelope: HybridKeyEnvelope,
hybridSecretKey: Uint8Array,
hybridPublicKey: Uint8Array)
: Uint8Array {
  const algorithm = resolveEnvelopeAlgorithm(envelope);
  if (algorithm !== ENVELOPE_ALG_HYBRID) {
    throw new Error(`Not a hybrid envelope: ${algorithm}`);
  }

  if (typeof envelope.b !== "string") {
    throw new Error("Invalid hybrid envelope: missing payload");
  }

  const body = base64ToBytes(envelope.b);
  if (body.length < HYBRID_PREFIX_LENGTH + MIN_WRAPPED_LENGTH) {
    throw new Error("Invalid hybrid envelope: too short");
  }
  if (body[0] !== HYBRID_ENVELOPE_FORMAT) {
    throw new Error(`Unsupported hybrid envelope format: ${body[0]}`);
  }

  const cipherText = body.slice(1, 1 + HYBRID_CIPHERTEXT_LENGTH);
  const nonce = body.slice(
    1 + HYBRID_CIPHERTEXT_LENGTH,
    1 + HYBRID_CIPHERTEXT_LENGTH + ENVELOPE_NONCE_LENGTH
  );
  const wrapped = body.slice(1 + HYBRID_CIPHERTEXT_LENGTH + ENVELOPE_NONCE_LENGTH);

  if (hybridPublicKey.length !== HYBRID_PUBLIC_KEY_LENGTH) {
    throw new Error("Invalid hybrid public key");
  }

  const sharedSecret = hybridDecapsulate(
    hybridSecretKey,
    cipherText,
    hybridPublicKey
  );

  return xchacha20poly1305(sharedSecret, nonce).decrypt(wrapped);
}

/** Byte size of the decoded hybrid envelope, for the size report. */
export function hybridEnvelopeEncodedLength(masterKeyLength: number): number {
  return HYBRID_PREFIX_LENGTH + masterKeyLength + TAG_LENGTH;
}
