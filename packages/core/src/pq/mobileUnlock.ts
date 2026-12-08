/**
 * Opening a vault payload on iOS and Android.
 *
 * Mobile has no envelope unlock of its own before this module: the app stored
 * its own `{ciphertext, nonce, saltHex}` blob and decrypted it with the
 * Argon2id key derived from the password. That still works, but it cannot open
 * a payload written by the web client, which seals the master key in an
 * envelope (`v1` secp256k1, `v2` secp256k1, or `v5` hybrid).
 *
 * This module is the single mobile read path for those payloads:
 *
 * 1. the password and the salt give the same key material web derives;
 * 2. the envelope label decides which construction opens the master key;
 * 3. the vault is decrypted with that master key.
 *
 * The work is staged with an explicit yield between stages, because the
 * hybrid open costs milliseconds on a phone and must not block a frame. The
 * yield is injectable so tests can see the staging without a real event loop.
 */
import type { EnvelopeAlgorithm } from "../cryptoAgility";
import {
  ENVELOPE_ALG_HYBRID,
  ENVELOPE_ALG_SECP256K1,
  resolveEnvelopeAlgorithm
} from "../cryptoAgility";
import { decryptVault, encryptVault, generateMasterKey } from "../crypto";
import { createKeyEnvelope } from "../envelope";
import { parseVault } from "../vault";
import type { KeyEnvelope, Vault, VaultPayload } from "../types";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { isPqHybridWriteEnabled } from "./flags";
import { createHybridVaultPayload } from "./hybridPayload";
import { openVaultPayloadMasterKey } from "./unlock";

/** How the app derives its key material from the password (Argon2id). */
export type DerivePasswordKeyFn = (
password: string,
salt: Uint8Array)
=> Promise<Uint8Array>;

export interface MobileUnlockOptions {
  /**
   * Called between the heavy stages so the caller can hand the frame back.
   * Defaults to a macrotask, which is what React Native needs.
   */
  yieldControl?: () => Promise<void>;
}

export interface MobileUnlockedPayload {
  vault: Vault;
  masterKey: Uint8Array;
  /**
   * Argon2id key the envelope was opened with. Storage caches it so a save
   * does not have to hash the password a second time.
   */
  passwordKey: Uint8Array;
  algorithm: EnvelopeAlgorithm;
  version: number;
}

/** First payload version whose master key travels in an envelope. */
const PAYLOAD_VERSION_SECP256K1_AGILE = 2;

const defaultYield = (): Promise<void> =>
new Promise<void>((resolve) => {
  setTimeout(resolve, 0);
});

function requireSaltHex(saltHex: string): Uint8Array {
  if (typeof saltHex !== "string" || saltHex.length === 0) {
    throw new Error(
      "Missing Argon2id salt: an envelope payload can only be opened with " +
      "the salt its owner used."
    );
  }
  return hexToBytes(saltHex.replace(/^0x/, ""));
}

/**
 * Opens a payload of any construction the fleet writes, from the password.
 *
 * Refusals are explicit and happen before any key agreement:
 * - an unknown envelope version or label raises `Unsupported envelope …`;
 * - a v5 payload without a hybrid envelope is refused by the parser;
 * - a missing salt is refused instead of silently deriving a wrong key.
 */
export async function openVaultPayloadOnMobile(
payloadJson: string,
password: string,
saltHex: string,
deriveKey: DerivePasswordKeyFn,
options: MobileUnlockOptions = {})
: Promise<MobileUnlockedPayload> {
  const yieldControl = options.yieldControl ?? defaultYield;

  const salt = requireSaltHex(saltHex);

  let payload: VaultPayload;
  try {
    payload = JSON.parse(payloadJson) as VaultPayload;
  } catch {
    throw new Error("Invalid vault payload: not JSON");
  }
  if (!payload?.ciphertext || !payload?.envelope) {
    throw new Error("Invalid vault payload: missing ciphertext or envelope");
  }

  // Resolve before deriving anything: an unknown construction must not cost a
  // password hash, let alone touch a key.
  const algorithm = resolveEnvelopeAlgorithm(payload.envelope);
  const version = typeof payload.version === "number" ? payload.version : 1;

  await yieldControl();
  const passwordKey = await deriveKey(password, salt);

  await yieldControl();
  const masterKey = openVaultPayloadMasterKey(payload, {
    secp256k1PrivateKeyHex: bytesToHex(passwordKey),
    hybridMasterMaterial: passwordKey
  });

  await yieldControl();
  const vaultJson = decryptVault(
    {
      ciphertext: payload.ciphertext,
      nonce: payload.nonce,
      commitment: payload.commitment,
      version
    },
    masterKey,
    { wipeKeyAfterUse: false }
  );

  await yieldControl();
  const vault = parseVault(vaultJson as string);

  return { vault, masterKey, passwordKey, algorithm, version };
}

export interface MobileResealResult {
  payload: VaultPayload;
  masterKey: Uint8Array;
}

/**
 * Writes a vault back in the construction the stored payload already uses.
 *
 * Mobile must never upgrade the construction on its own: a secp256k1 payload
 * stays secp256k1, and a hybrid one is refused while the write flag is off,
 * because publishing v5 before every client reads it would strand older ones.
 * Re-sealing keeps the payload readable by the client that just opened it.
 */
export function resealVaultPayloadForMobile(
vaultJson: string,
payload: VaultPayload,
passwordKey: Uint8Array)
: MobileResealResult {
  const algorithm = resolveEnvelopeAlgorithm(payload.envelope);

  if (algorithm !== ENVELOPE_ALG_SECP256K1) {
    if (!isPqHybridWriteEnabled()) {
      throw new Error(
        "This build cannot save a hybrid payload: hybrid writes are " +
        "disabled (VK_PQ_HYBRID_WRITE=1 or setPqHybridWriteEnabled(true) " +
        "is required). The vault was opened read-only."
      );
    }
    return createHybridVaultPayload(vaultJson, {
      masterMaterial: passwordKey
    });
  }

  const recipientPublicKeyHex = bytesToHex(
    secp256k1.getPublicKey(passwordKey, false)
  );
  const masterKey = generateMasterKey();
  const encrypted = encryptVault(vaultJson, masterKey, {
    wipeKeyAfterUse: false
  });
  const envelope: KeyEnvelope = createKeyEnvelope(
    masterKey,
    recipientPublicKeyHex
  );

  return {
    payload: {
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      envelope,
      commitment: encrypted.commitment,
      version: payload.version === PAYLOAD_VERSION_SECP256K1_AGILE ?
      PAYLOAD_VERSION_SECP256K1_AGILE :
      1
    },
    masterKey
  };
}

/**
 * Whether the stored payload needs the Argon2id key itself or an envelope
 * open. Storage uses it to decide which read path to take, without parsing
 * envelope internals a second time.
 */
export function payloadUsesEnvelope(payload: {
  envelope?: KeyEnvelope;
} | null | undefined)
: boolean {
  return !!payload && typeof payload === "object" && !!payload.envelope;
}

/* ------------------------------------------------------------------------- *
 * Write side (Step 2b)
 *
 * Mobile writes in three constructions:
 * - `password-key`: what the apps wrote before Step 2a, the vault is sealed
 *   with the Argon2id key itself and no envelope travels;
 * - `secp256k1-envelope`: the construction web, extension and CLI write
 *   (`{ciphertext, nonce, envelope, commitment, version}`);
 * - `hybrid-envelope`: the same payload sealed by X25519 + ML-KEM-768, v5.
 *
 * The rule is one line: a write uses the construction the stored payload
 * already has, and only a brand new vault or an explicit migration may choose
 * the hybrid one, and only while the write flag is on in a development build.
 * ------------------------------------------------------------------------- */

/** Constructions a mobile write can produce. */
export type MobileVaultConstruction =
"password-key" |
"secp256k1-envelope" |
"hybrid-envelope";

/** Payload the legacy mobile form persists: no envelope, sealed by the key. */
export interface MobilePasswordKeyPayload {
  ciphertext: string;
  nonce: string;
  commitment?: string;
  version: number;
  envelope?: undefined;
}

/** Anything a mobile write can hand back to storage. */
export type MobileWrittenPayload = VaultPayload | MobilePasswordKeyPayload;

export interface MobileWriteResult {
  payload: MobileWrittenPayload;
  masterKey: Uint8Array;
  construction: MobileVaultConstruction;
}

/**
 * - `auto` (default): hybrid when the write flag is on, otherwise the legacy
 *   password-key form the apps have always written for a new vault;
 * - `password-key`, `secp256k1-envelope`, `hybrid-envelope`: explicit, for
 *   tests and for the migration path. A hybrid request is refused when the
 *   flag is off, never downgraded silently.
 */
export type MobileWriteMode =
"auto" |
"password-key" |
"secp256k1-envelope" |
"hybrid-envelope";

function requireHybridWrite(message: string): void {
  if (!isPqHybridWriteEnabled()) {
    throw new Error(
      `${message}: hybrid writes are disabled (VK_PQ_HYBRID_WRITE=1 or ` +
      "setPqHybridWriteEnabled(true) in a development build is required)"
    );
  }
}

function sealPasswordKeyPayload(
vaultJson: string,
passwordKey: Uint8Array)
: MobileWriteResult {
  const encrypted = encryptVault(vaultJson, passwordKey, {
    wipeKeyAfterUse: false
  });
  return {
    payload: {
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      commitment: encrypted.commitment,
      version: PAYLOAD_VERSION_SECP256K1_AGILE
    },
    masterKey: passwordKey,
    construction: "password-key"
  };
}

function sealSecp256k1Payload(
vaultJson: string,
passwordKey: Uint8Array,
version: number)
: MobileWriteResult {
  const recipientPublicKeyHex = bytesToHex(
    secp256k1.getPublicKey(passwordKey, false)
  );
  const masterKey = generateMasterKey();
  const encrypted = encryptVault(vaultJson, masterKey, {
    wipeKeyAfterUse: false
  });
  return {
    payload: {
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      envelope: createKeyEnvelope(masterKey, recipientPublicKeyHex),
      commitment: encrypted.commitment,
      version
    },
    masterKey,
    construction: "secp256k1-envelope"
  };
}

function sealHybridPayload(
vaultJson: string,
passwordKey: Uint8Array)
: MobileWriteResult {
  requireHybridWrite("This build cannot write a hybrid payload");
  const { payload, masterKey } = createHybridVaultPayload(vaultJson, {
    masterMaterial: passwordKey
  });
  return { payload, masterKey, construction: "hybrid-envelope" };
}

/** The construction a stored payload was written in. */
export function mobileConstructionOf(
payload: MobileWrittenPayload | null | undefined)
: MobileVaultConstruction {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid vault payload: nothing to inspect");
  }
  if (!payload.envelope) return "password-key";
  return resolveEnvelopeAlgorithm(payload.envelope) === ENVELOPE_ALG_HYBRID ?
  "hybrid-envelope" :
  "secp256k1-envelope";
}

/**
 * Seals a brand new vault.
 *
 * `auto` writes the hybrid construction only while the write flag is on, and
 * otherwise keeps the password-key form the apps wrote before Step 2b, so a
 * dev build never changes the format of a fresh vault by accident.
 */
export function createVaultPayloadForMobile(
vaultJson: string,
passwordKey: Uint8Array,
options: { mode?: MobileWriteMode } = {})
: MobileWriteResult {
  const mode = options.mode ?? "auto";

  if (mode === "hybrid-envelope" || (mode === "auto" && isPqHybridWriteEnabled())) {
    return sealHybridPayload(vaultJson, passwordKey);
  }
  if (mode === "secp256k1-envelope") {
    return sealSecp256k1Payload(
      vaultJson,
      passwordKey,
      PAYLOAD_VERSION_SECP256K1_AGILE
    );
  }
  return sealPasswordKeyPayload(vaultJson, passwordKey);
}

/**
 * Re-seals a vault under a new password key (password change, or the last step
 * of a migration).
 *
 * `keep` (default) stays in the construction that was read: a secp256k1
 * payload stays secp256k1, a password-key payload stays password-key, and a
 * hybrid payload is refused while the write flag is off, because the app could
 * not re-seal it. `hybrid-envelope` is the explicit upgrade, and is what a
 * password change uses to rotate the hybrid identity.
 */
export function rewrapVaultPayloadForMobile(
vaultJson: string,
payload: MobileWrittenPayload,
nextPasswordKey: Uint8Array,
options: { mode?: "keep" | "hybrid-envelope" } = {})
: MobileWriteResult {
  const mode = options.mode ?? "keep";
  if (mode === "hybrid-envelope") {
    return sealHybridPayload(vaultJson, nextPasswordKey);
  }

  const construction = mobileConstructionOf(payload);

  if (construction === "password-key") {
    return sealPasswordKeyPayload(vaultJson, nextPasswordKey);
  }
  if (construction === "secp256k1-envelope") {
    const stored = payload as VaultPayload;
    const version = stored.version === PAYLOAD_VERSION_SECP256K1_AGILE ?
    PAYLOAD_VERSION_SECP256K1_AGILE :
    1;
    return sealSecp256k1Payload(vaultJson, nextPasswordKey, version);
  }

  // A hybrid payload can only stay hybrid, and only with the flag on.
  return sealHybridPayload(vaultJson, nextPasswordKey);
}
