/**
 * Hybrid key agreement X25519 + ML-KEM-768 (FIPS 203), shared by the five
 * platforms through this package.
 *
 * The construction is the one proven in the post-quantum spike, unchanged:
 *
 *   ikm  = ss(X25519) || ss(ML-KEM-768)
 *   info = label || pkX || pkK || ciphertext
 *   key  = HKDF-SHA256(ikm, salt = undefined, info, 32)
 *
 * The transcript in `info` binds both shared secrets to both public keys and to
 * the KEM ciphertext, so a replayed, swapped or truncated component derives a
 * different key instead of a usable one.
 *
 * X25519 is not there for extra strength against a quantum adversary, it is
 * there so that a break of either primitive alone never yields the key.
 */
import { x25519 } from "@noble/curves/ed25519.js";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { concatBytes } from "@noble/hashes/utils.js";

/** Domain separation label of the combiner. Never reuse it elsewhere. */
export const PQ_HYBRID_LABEL = "vaultkeepr-pq-hybrid-x25519-mlkem768-v1";

const LABEL_BYTES = new TextEncoder().encode(PQ_HYBRID_LABEL);

export const X25519_PUBLIC_KEY_LENGTH = 32;
export const MLKEM768_PUBLIC_KEY_LENGTH = 1184;
export const MLKEM768_SECRET_KEY_LENGTH = 2400;
export const MLKEM768_CIPHERTEXT_LENGTH = 1088;
export const MLKEM768_SEED_LENGTH = 64;
export const X25519_SECRET_KEY_LENGTH = 32;

/** Recipient hybrid public key: x25519 public (32) || ml-kem-768 ek (1184). */
export const HYBRID_PUBLIC_KEY_LENGTH =
X25519_PUBLIC_KEY_LENGTH + MLKEM768_PUBLIC_KEY_LENGTH;

/** Sender hybrid ciphertext: x25519 ephemeral public (32) || ml-kem-768 ct (1088). */
export const HYBRID_CIPHERTEXT_LENGTH =
X25519_PUBLIC_KEY_LENGTH + MLKEM768_CIPHERTEXT_LENGTH;

/** Recipient hybrid secret key: x25519 secret (32) || ml-kem-768 dk (2400). */
export const HYBRID_SECRET_KEY_LENGTH =
X25519_SECRET_KEY_LENGTH + MLKEM768_SECRET_KEY_LENGTH;

export interface HybridKeypair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export interface HybridKeygenOptions {
  /** Fixed X25519 secret, for frozen vectors only. */
  xSeed?: Uint8Array;
  /** Fixed ML-KEM-768 seed (d || z, 64 bytes), for frozen vectors only. */
  kemSeed?: Uint8Array;
}

function assertLength(value: Uint8Array, expected: number, what: string): void {
  if (!(value instanceof Uint8Array) || value.length !== expected) {
    throw new Error(`Invalid ${what}: expected ${expected} bytes`);
  }
}

export function hybridKeygen(opts: HybridKeygenOptions = {}): HybridKeypair {
  const xSecret = opts.xSeed ?? x25519.utils.randomSecretKey();
  assertLength(xSecret, X25519_SECRET_KEY_LENGTH, "X25519 secret key");

  const kemSeed = opts.kemSeed ?? new Uint8Array(MLKEM768_SEED_LENGTH);
  assertLength(kemSeed, MLKEM768_SEED_LENGTH, "ML-KEM-768 seed");

  const kem =
  opts.kemSeed === undefined ?
  ml_kem768.keygen() :
  ml_kem768.keygen(kemSeed);

  return {
    publicKey: concatBytes(x25519.getPublicKey(xSecret), kem.publicKey),
    secretKey: concatBytes(xSecret, kem.secretKey)
  };
}

function combine(
ssX: Uint8Array,
ssKem: Uint8Array,
recipientPublicKey: Uint8Array,
cipherText: Uint8Array)
: Uint8Array {
  const info = concatBytes(
    LABEL_BYTES,
    recipientPublicKey.slice(0, X25519_PUBLIC_KEY_LENGTH),
    recipientPublicKey.slice(X25519_PUBLIC_KEY_LENGTH),
    cipherText
  );
  return hkdf(sha256, concatBytes(ssX, ssKem), undefined, info, 32);
}

export interface HybridEncapsOptions {
  /** Fixed ephemeral X25519 secret, for frozen vectors only. */
  ephSeed?: Uint8Array;
  /** Fixed ML-KEM-768 encapsulation message, for frozen vectors only. */
  msg?: Uint8Array;
}

export interface HybridEncapsulation {
  cipherText: Uint8Array;
  sharedSecret: Uint8Array;
}

export function hybridEncapsulate(
recipientPublicKey: Uint8Array,
opts: HybridEncapsOptions = {})
: HybridEncapsulation {
  assertLength(recipientPublicKey, HYBRID_PUBLIC_KEY_LENGTH, "hybrid public key");

  const pkX = recipientPublicKey.slice(0, X25519_PUBLIC_KEY_LENGTH);
  const pkK = recipientPublicKey.slice(X25519_PUBLIC_KEY_LENGTH);

  const ephSeed = opts.ephSeed ?? x25519.utils.randomSecretKey();
  assertLength(ephSeed, X25519_SECRET_KEY_LENGTH, "X25519 ephemeral secret");
  const ephPublic = x25519.getPublicKey(ephSeed);

  const kem =
  opts.msg === undefined ?
  ml_kem768.encapsulate(pkK) :
  ml_kem768.encapsulate(pkK, opts.msg);

  const ssX = x25519.getSharedSecret(ephSeed, pkX);
  const cipherText = concatBytes(ephPublic, kem.cipherText);
  const sharedSecret = combine(ssX, kem.sharedSecret, recipientPublicKey, cipherText);

  return { cipherText, sharedSecret };
}

export function hybridDecapsulate(
secretKey: Uint8Array,
cipherText: Uint8Array,
recipientPublicKey: Uint8Array)
: Uint8Array {
  assertLength(secretKey, HYBRID_SECRET_KEY_LENGTH, "hybrid secret key");
  assertLength(cipherText, HYBRID_CIPHERTEXT_LENGTH, "hybrid ciphertext");
  assertLength(recipientPublicKey, HYBRID_PUBLIC_KEY_LENGTH, "hybrid public key");

  const skX = secretKey.slice(0, X25519_SECRET_KEY_LENGTH);
  const skK = secretKey.slice(X25519_SECRET_KEY_LENGTH);
  const ephPublic = cipherText.slice(0, X25519_PUBLIC_KEY_LENGTH);
  const ctKem = cipherText.slice(X25519_PUBLIC_KEY_LENGTH);

  const ssX = x25519.getSharedSecret(skX, ephPublic);
  const ssKem = ml_kem768.decapsulate(ctKem, skK);

  return combine(ssX, ssKem, recipientPublicKey, cipherText);
}

/**
 * Derives the hybrid identity from the same secret material that already seals
 * the vault today (the password-derived key or the wallet private key), so no
 * new key has to be stored or synced.
 *
 * Domain separation: the two labels below differ from every other label used in
 * the vault, so the derived secrets are unrelated to the secp256k1 key and to
 * each other.
 *
 * Risk, documented in the step-1 report: the hybrid identity inherits the
 * lifetime of the master material, so it cannot be rotated independently yet.
 */
export const PQ_HYBRID_X25519_KEY_LABEL =
"vaultkeepr-pq-hybrid-x25519-static-key-v1";
export const PQ_HYBRID_MLKEM_SEED_LABEL =
"vaultkeepr-pq-hybrid-mlkem768-seed-v1";

export function deriveHybridIdentity(masterMaterial: Uint8Array): HybridKeypair {
  if (!(masterMaterial instanceof Uint8Array) || masterMaterial.length < 16) {
    throw new Error("Invalid master material for hybrid identity");
  }

  const xSecret = hkdf(
    sha256,
    masterMaterial,
    undefined,
    new TextEncoder().encode(PQ_HYBRID_X25519_KEY_LABEL),
    X25519_SECRET_KEY_LENGTH
  );
  const kemSeed = hkdf(
    sha256,
    masterMaterial,
    undefined,
    new TextEncoder().encode(PQ_HYBRID_MLKEM_SEED_LABEL),
    MLKEM768_SEED_LENGTH
  );

  return hybridKeygen({ xSeed: xSecret, kemSeed });
}
