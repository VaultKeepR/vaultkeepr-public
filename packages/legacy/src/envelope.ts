














import { secp256k1 } from "@noble/curves/secp256k1.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { randomBytes } from "@noble/ciphers/utils.js";
import { utf8ToBytes, bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import type {
  LegacyEnvelope,
  LegacyEnvelopeBundle,
  LegacyPayload,
  BeneficiaryInfo } from
"./types";
import { HKDF_LEGACY_INFO, LEGACY_VERSION } from "./types";
import type { Address } from "viem";
import { isAddress } from "viem";

const NONCE_LENGTH = 24;
const KEY_LENGTH = 32;







function deriveEnvelopeKey(
privateKeyHex: string,
otherPublicKeyHex: string)
: Uint8Array {

  const privateKey = hexToBytes(privateKeyHex.replace(/^0x/, ""));
  const otherPublicKey = hexToBytes(otherPublicKeyHex.replace(/^0x/, ""));
  const sharedPoint = secp256k1.getSharedSecret(privateKey, otherPublicKey);


  const info = utf8ToBytes(HKDF_LEGACY_INFO);
  return hkdf(sha256, sharedPoint, undefined, info, KEY_LENGTH);
}












export function createEnvelope(
ownerPrivateKey: string,
ownerPublicKey: string,
beneficiaryPublicKey: string,
masterKey: string,
vaultCid: string,
vaultSecretKey?: string)
: LegacyEnvelope {
  const envelopeKey = deriveEnvelopeKey(ownerPrivateKey, beneficiaryPublicKey);
  const nonce = randomBytes(NONCE_LENGTH);


  const payload: LegacyPayload = vaultSecretKey ? { masterKey, vaultCid, vaultSecretKey } : { masterKey, vaultCid };
  const plaintext = utf8ToBytes(JSON.stringify(payload));

  const cipher = xchacha20poly1305(envelopeKey, nonce);
  const ciphertext = cipher.encrypt(plaintext);

  return {
    version: LEGACY_VERSION,
    ownerPublicKey: ownerPublicKey.replace(/^0x/, ""),
    beneficiaryPublicKey: beneficiaryPublicKey.replace(/^0x/, ""),
    ciphertext: bytesToHex(ciphertext),
    nonce: bytesToHex(nonce)
  };
}











export function decryptEnvelope(
beneficiaryPrivateKey: string,
envelope: LegacyEnvelope)
: LegacyPayload {
  const envelopeKey = deriveEnvelopeKey(
    beneficiaryPrivateKey,
    envelope.ownerPublicKey
  );
  const nonce = hexToBytes(envelope.nonce);
  const ciphertext = hexToBytes(envelope.ciphertext);

  const cipher = xchacha20poly1305(envelopeKey, nonce);
  const plaintext = cipher.decrypt(ciphertext);

  const json = new TextDecoder().decode(plaintext);
  const payload = JSON.parse(json) as LegacyPayload;

  if (!payload.masterKey || !payload.vaultCid) {
    throw new Error("Invalid legacy payload: missing masterKey or vaultCid");
  }
  if (payload.vaultSecretKey !== undefined && (typeof payload.vaultSecretKey !== "string" || !payload.vaultSecretKey)) {
    throw new Error("Invalid legacy payload: invalid vaultSecretKey");
  }

  return payload;
}













export function createEnvelopeBundle(
ownerPrivateKey: string,
beneficiaries: BeneficiaryInfo[],
masterKey: string,
vaultCid: string,
ownerAddress: Address,
vaultSecretKey?: string)
: LegacyEnvelopeBundle {

  const ownerPubKey = bytesToHex(
    secp256k1.getPublicKey(hexToBytes(ownerPrivateKey.replace(/^0x/, "")), true)
  );

  const envelopeEntries: Array<[string, LegacyEnvelope]> = [];
  for (const b of beneficiaries) {
    envelopeEntries.push([
      b.address.toLowerCase(),
      createEnvelope(
        ownerPrivateKey,
        ownerPubKey,
        b.publicKey,
        masterKey,
        vaultCid,
        vaultSecretKey
      )
    ]);
  }

  return {
    version: LEGACY_VERSION,
    owner: ownerAddress,
    envelopes: Object.fromEntries(envelopeEntries),
    createdAt: Date.now()
  };
}




export function decryptFromBundle(
beneficiaryPrivateKey: string,
beneficiaryAddress: Address,
bundle: LegacyEnvelopeBundle)
: LegacyPayload {
  const envelope = bundle.envelopes[beneficiaryAddress.toLowerCase()];
  if (!envelope) {
    throw new Error(`No envelope found for beneficiary ${beneficiaryAddress}`);
  }
  return decryptEnvelope(beneficiaryPrivateKey, envelope);
}







export function hashEnvelopeBundle(bundle: LegacyEnvelopeBundle): string {
  const json = JSON.stringify(bundle);
  const hash = sha256(utf8ToBytes(json));
  return bytesToHex(hash);
}

/**
 * Content identifier of an envelope bundle: the hash of its own bytes, prefixed so a reader can tell the format.
 * The same value is computed by whoever publishes the bundle and by whoever checks the pointer registered on-chain.
 */
export const ENVELOPE_CID_PREFIX = "sha256-";
export const MAX_ENVELOPE_BYTES = 256 * 1024;
const MAX_ENVELOPE_BENEFICIARIES = 5;

export function envelopeCidFor(bundleJson: string): string {
  return `${ENVELOPE_CID_PREFIX}${bytesToHex(sha256(utf8ToBytes(bundleJson)))}`;
}

export function isEnvelopeCid(cid: string): boolean {
  return typeof cid === "string" && /^sha256-[0-9a-f]{64}$/.test(cid.trim());
}

/**
 * Parses and validates the JSON string an envelope route returns, so callers never pass a raw string where a bundle
 * object is expected. Throws with the reason when the bundle is not a complete, well-formed envelope for someone.
 */
export function parseEnvelopeBundleJson(raw: string): LegacyEnvelopeBundle {
  if (typeof raw !== "string" || raw.length === 0) throw new Error("bundle requis");
  if (raw.length > MAX_ENVELOPE_BYTES) throw new Error("bundle trop volumineux");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("bundle JSON invalide");
  }
  if (!parsed || typeof parsed !== "object") throw new Error("bundle JSON invalide");
  const bundle = parsed as {
    version?: unknown;
    owner?: unknown;
    envelopes?: unknown;
    createdAt?: unknown;
  };
  if (bundle.version !== LEGACY_VERSION) throw new Error("version d'enveloppe non supportee");
  if (typeof bundle.owner !== "string" || !isAddress(bundle.owner)) throw new Error("owner du bundle invalide");
  if (!bundle.envelopes || typeof bundle.envelopes !== "object" || Array.isArray(bundle.envelopes)) {
    throw new Error("enveloppes manquantes");
  }

  const entries = Object.entries(bundle.envelopes as Record<string, unknown>);
  if (entries.length === 0) throw new Error("enveloppes manquantes");
  if (entries.length > MAX_ENVELOPE_BENEFICIARIES) throw new Error("trop de beneficiaires");

  const envelopeEntries: Array<[string, LegacyEnvelope]> = [];
  for (const [beneficiary, value] of entries) {
    if (!isAddress(beneficiary)) throw new Error("adresse de beneficiaire invalide");
    if (!value || typeof value !== "object") throw new Error("enveloppe invalide");
    const envelope = value as {
      version?: unknown;
      ownerPublicKey?: unknown;
      beneficiaryPublicKey?: unknown;
      ciphertext?: unknown;
      nonce?: unknown;
    };
    if (envelope.version !== LEGACY_VERSION) throw new Error("version d'enveloppe non supportee");
    if (typeof envelope.ownerPublicKey !== "string" || !/^([0-9a-f]{66}|[0-9a-f]{130})$/i.test(envelope.ownerPublicKey)) {
      throw new Error("cle publique du proprietaire invalide");
    }
    if (
      typeof envelope.beneficiaryPublicKey !== "string" ||
      !/^([0-9a-f]{66}|[0-9a-f]{130})$/i.test(envelope.beneficiaryPublicKey)
    ) {
      throw new Error("cle publique du beneficiaire invalide");
    }
    if (typeof envelope.ciphertext !== "string" || !/^[0-9a-f]+$/i.test(envelope.ciphertext)) {
      throw new Error("chiffre invalide");
    }
    if (envelope.ciphertext.length < 64) throw new Error("chiffre invalide");
    if (typeof envelope.nonce !== "string" || !/^[0-9a-f]{48}$/i.test(envelope.nonce)) {
      throw new Error("nonce invalide");
    }
    envelopeEntries.push([
      beneficiary.toLowerCase(),
      {
        version: LEGACY_VERSION,
        ownerPublicKey: envelope.ownerPublicKey,
        beneficiaryPublicKey: envelope.beneficiaryPublicKey,
        ciphertext: envelope.ciphertext,
        nonce: envelope.nonce,
      },
    ]);
  }
  const envelopes = Object.fromEntries(envelopeEntries) as Record<string, LegacyEnvelope>;

  if (typeof bundle.createdAt !== "number" || !Number.isFinite(bundle.createdAt)) {
    throw new Error("bundle JSON invalide");
  }

  return {
    version: LEGACY_VERSION,
    owner: bundle.owner.toLowerCase() as Address,
    envelopes,
    createdAt: bundle.createdAt,
  };
}






export function getPublicKeyFromPrivate(privateKeyHex: string): string {
  const privKey = hexToBytes(privateKeyHex.replace(/^0x/, ""));
  return bytesToHex(secp256k1.getPublicKey(privKey, true));
}




export function isValidPublicKey(publicKeyHex: string): boolean {
  try {
    const hex = publicKeyHex.replace(/^0x/, "");
    if (hex.length !== 66 && hex.length !== 130) return false;

    const PointClass = (secp256k1 as any).ProjectivePoint || (secp256k1 as any).Point;
    PointClass.fromHex(hex);
    return true;
  } catch {
    return false;
  }
}