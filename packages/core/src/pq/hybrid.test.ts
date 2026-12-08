import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, concatBytes } from "@noble/hashes/utils.js";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";

import {
  HYBRID_PUBLIC_KEY_LENGTH,
  HYBRID_CIPHERTEXT_LENGTH,
  HYBRID_SECRET_KEY_LENGTH,
  MLKEM768_CIPHERTEXT_LENGTH,
  PQ_HYBRID_LABEL,
  deriveHybridIdentity,
  hybridDecapsulate,
  hybridEncapsulate,
  hybridKeygen
} from "./hybrid";
import {
  createHybridEnvelope,
  decryptHybridEnvelope,
  hybridEnvelopeEncodedLength
} from "./hybridEnvelope";
import { bytesToBase64, base64ToBytes } from "./base64";
import { createHybridVaultPayload } from "./hybridPayload";
import {
  isPqHybridWriteEnabled,
  setPqHybridWriteEnabled,
  allPqHybridReadersReady
} from "./flags";
import { openKeyEnvelope, openVaultPayloadMasterKey } from "./unlock";
import { createKeyEnvelope, decryptKeyEnvelope } from "../envelope";
import { parseVaultPayload } from "../payload";
import { decryptVault } from "../crypto";
import { parseVault, serializeVault, createEmptyVault } from "../vault";
import {
  ENVELOPE_ALG_HYBRID,
  ENVELOPE_ALG_SECP256K1,
  resolveEnvelopeAlgorithm
} from "../cryptoAgility";
import { PAYLOAD_VERSION_V4, PAYLOAD_VERSION_V5 } from "../payloadVersion";
import type {
  HybridKeyEnvelope,
  KeyEnvelope,
  Secp256k1KeyEnvelope
} from "../types";

interface KatFile {
  keygen: { tcId: number; d: string; z: string; ek: string; dk: string }[];
  encap: { tcId: number; ek: string; m: string; c: string; k: string }[];
  decap: { tcId: number; c: string; dk: string; k: string }[];
}

const kat: KatFile = JSON.parse(
  readFileSync(join(__dirname, "__fixtures__", "mlkem768-kat.json"), "utf8")
);

describe("pq/hybrid — FIPS 203 ACVP known answers", () => {
  it("keygen matches the NIST vectors", () => {
    for (const t of kat.keygen) {
      const { publicKey, secretKey } = ml_kem768.keygen(
        concatBytes(hexToBytes(t.d), hexToBytes(t.z))
      );
      expect(bytesToHex(publicKey)).toBe(t.ek.toLowerCase());
      expect(bytesToHex(secretKey)).toBe(t.dk.toLowerCase());
    }
  });

  it("encapsulation matches the NIST vectors", () => {
    for (const t of kat.encap) {
      const { cipherText, sharedSecret } = ml_kem768.encapsulate(
        hexToBytes(t.ek),
        hexToBytes(t.m)
      );
      expect(bytesToHex(cipherText)).toBe(t.c.toLowerCase());
      expect(bytesToHex(sharedSecret)).toBe(t.k.toLowerCase());
    }
  });

  it("decapsulation matches the NIST vectors", () => {
    for (const t of kat.decap) {
      const ss = ml_kem768.decapsulate(hexToBytes(t.c), hexToBytes(t.dk));
      expect(bytesToHex(ss)).toBe(t.k.toLowerCase());
    }
  });
});

describe("pq/hybrid — key sizes and round trip", () => {
  const alice = hybridKeygen({
    xSeed: new Uint8Array(32).fill(11),
    kemSeed: new Uint8Array(64).fill(13)
  });

  it("uses the documented sizes", () => {
    expect(alice.publicKey.length).toBe(HYBRID_PUBLIC_KEY_LENGTH);
    expect(alice.publicKey.length).toBe(32 + 1184);
    expect(alice.secretKey.length).toBe(HYBRID_SECRET_KEY_LENGTH);
    expect(alice.secretKey.length).toBe(32 + 2400);
  });

  it("agrees on the same key from both sides", () => {
    const enc = hybridEncapsulate(alice.publicKey, {
      ephSeed: new Uint8Array(32).fill(17),
      msg: new Uint8Array(32).fill(19)
    });
    expect(enc.cipherText.length).toBe(HYBRID_CIPHERTEXT_LENGTH);
    expect(enc.cipherText.length).toBe(32 + MLKEM768_CIPHERTEXT_LENGTH);

    const dec = hybridDecapsulate(alice.secretKey, enc.cipherText, alice.publicKey);
    expect(bytesToHex(dec)).toBe(bytesToHex(enc.sharedSecret));
    expect(dec.length).toBe(32);
  });

  it("binds the transcript: another recipient key gives another key", () => {
    const bob = hybridKeygen({
      xSeed: new Uint8Array(32).fill(21),
      kemSeed: new Uint8Array(64).fill(23)
    });
    const enc = hybridEncapsulate(alice.publicKey, {
      ephSeed: new Uint8Array(32).fill(17),
      msg: new Uint8Array(32).fill(19)
    });
    const withWrongTranscript = hybridDecapsulate(
      alice.secretKey,
      enc.cipherText,
      bob.publicKey
    );
    expect(bytesToHex(withWrongTranscript)).not.toBe(bytesToHex(enc.sharedSecret));
  });

  it("keeps the combiner label stable", () => {
    expect(PQ_HYBRID_LABEL).toBe("vaultkeepr-pq-hybrid-x25519-mlkem768-v1");
  });

  it("derives a stable identity from master material", () => {
    const material = new Uint8Array(32).fill(5);
    const first = deriveHybridIdentity(material);
    const second = deriveHybridIdentity(material);
    expect(bytesToHex(first.publicKey)).toBe(bytesToHex(second.publicKey));
    expect(first.publicKey.length).toBe(HYBRID_PUBLIC_KEY_LENGTH);

    const other = deriveHybridIdentity(new Uint8Array(32).fill(6));
    expect(bytesToHex(other.publicKey)).not.toBe(bytesToHex(first.publicKey));
  });
});

describe("pq/hybridEnvelope — encoding, frozen vector, tampering", () => {
  const identity = deriveHybridIdentity(new Uint8Array(32).fill(9));
  const masterKey = new Uint8Array(32).fill(3);
  const opts = {
    ephSeed: new Uint8Array(32).fill(17),
    msg: new Uint8Array(32).fill(19),
    nonce: new Uint8Array(24).fill(23)
  };

  it("freezes the v2 hybrid envelope", () => {
    const env = createHybridEnvelope(masterKey, identity.publicKey, opts);
    expect(env.v).toBe(2);
    expect(env.alg).toBe(ENVELOPE_ALG_HYBRID);
    expect(env.alg).toBe("x25519-ml-kem-768-hkdf-sha256");

    const body = base64ToBytes(env.b);
    expect(body.length).toBe(hybridEnvelopeEncodedLength(masterKey.length));
    expect(body.length).toBe(1193);
    expect(env.b.length).toBe(1592);
    expect(body[0]).toBe(1);

    // Frozen: the whole envelope is deterministic given the seeds above.
    expect(bytesToHex(sha256(new TextEncoder().encode(env.b)))).toBe(
      "b5830bff6379cee990e157ab4e1afeec71566552127e87eea19f32fc0a0c63d9"
    );
  });

  it("opens what it sealed", () => {
    const env = createHybridEnvelope(masterKey, identity.publicKey, opts);
    const opened = decryptHybridEnvelope(env, identity.secretKey, identity.publicKey);
    expect(bytesToHex(opened)).toBe(bytesToHex(masterKey));
  });

  it("refuses another secret key", () => {
    const env = createHybridEnvelope(masterKey, identity.publicKey, opts);
    const other = deriveHybridIdentity(new Uint8Array(32).fill(10));
    expect(() =>
    decryptHybridEnvelope(env, other.secretKey, other.publicKey)
    ).toThrow();
  });

  it("refuses a flipped ciphertext byte", () => {
    const env = createHybridEnvelope(masterKey, identity.publicKey, opts);
    const body = base64ToBytes(env.b);
    body[1 + 32 + 10] ^= 0xff;
    const tampered: HybridKeyEnvelope = { ...env, b: bytesToBase64(body) };
    expect(() =>
    decryptHybridEnvelope(tampered, identity.secretKey, identity.publicKey)
    ).toThrow();
  });

  it("refuses an unknown inner format and a truncated body", () => {
    const env = createHybridEnvelope(masterKey, identity.publicKey, opts);
    const body = base64ToBytes(env.b);

    const unknownFormat = Uint8Array.from(body);
    unknownFormat[0] = 9;
    expect(() =>
    decryptHybridEnvelope(
      { ...env, b: bytesToBase64(unknownFormat) },
      identity.secretKey,
      identity.publicKey
    )
    ).toThrow(/Unsupported hybrid envelope format: 9/);

    expect(() =>
    decryptHybridEnvelope(
      { ...env, b: bytesToBase64(body.slice(0, 100)) },
      identity.secretKey,
      identity.publicKey
    )
    ).toThrow(/too short/);
  });

  it("refuses a declared algorithm it cannot open", () => {
    const env = createHybridEnvelope(masterKey, identity.publicKey, opts);
    const spoofed = { ...env, alg: "x25519-only" } as unknown as HybridKeyEnvelope;
    expect(() =>
    decryptHybridEnvelope(spoofed, identity.secretKey, identity.publicKey)
    ).toThrow(/Unsupported envelope algorithm/);
  });
});

describe("pq/base64", () => {
  it("round trips every length modulo 3", () => {
    for (let length = 1; length <= 64; length++) {
      const input = new Uint8Array(length);
      for (let i = 0; i < length; i++) input[i] = (length * 7 + i * 31) & 0xff;
      expect(bytesToHex(base64ToBytes(bytesToBase64(input)))).toBe(bytesToHex(input));
    }
  });

  it("matches known base64 pairs", () => {
    expect(bytesToBase64(new Uint8Array([]))).toBe("");
    expect(bytesToBase64(new TextEncoder().encode("f"))).toBe("Zg==");
    expect(bytesToBase64(new TextEncoder().encode("fo"))).toBe("Zm8=");
    expect(bytesToBase64(new TextEncoder().encode("foo"))).toBe("Zm9v");
    expect(bytesToBase64(new TextEncoder().encode("foobar"))).toBe("Zm9vYmFy");
  });

  it("refuses invalid input instead of guessing", () => {
    expect(() => base64ToBytes("abc")).toThrow(/bad length/);
    expect(() => base64ToBytes("a===")).toThrow(/bad padding/);
    expect(() => base64ToBytes("ab*d")).toThrow(/bad character/);
    expect(() => base64ToBytes("")).toThrow(/empty/);
    expect(() => base64ToBytes(42 as unknown as string)).toThrow(/not a string/);
  });
});

describe("pq — interop matrix across the four blob generations", () => {
  const passwordMaterial = new Uint8Array(32).fill(0x42);
  const identity = deriveHybridIdentity(passwordMaterial);

  const legacyPrivateKey = "11".repeat(32);
  const legacyPublic = bytesToHex(
    secp256k1.getPublicKey(hexToBytes(legacyPrivateKey), false)
  );

  it("v1 legacy envelope (no header) still decrypts with secp256k1", () => {
    const masterKey = new Uint8Array(32).fill(7);
    const envelope = createKeyEnvelope(masterKey, legacyPublic, {
      ephemeralSecretKey: hexToBytes("22".repeat(32)),
      nonce: new Uint8Array(24).fill(1)
    });
    const sealed = envelope as Secp256k1KeyEnvelope;
    const legacy: KeyEnvelope = {
      ephemeralPublicKey: sealed.ephemeralPublicKey,
      ciphertext: sealed.ciphertext,
      nonce: sealed.nonce
    };

    expect(resolveEnvelopeAlgorithm(legacy)).toBe(ENVELOPE_ALG_SECP256K1);
    expect(bytesToHex(decryptKeyEnvelope(legacy, legacyPrivateKey))).toBe(
      bytesToHex(masterKey)
    );
    expect(
      bytesToHex(openKeyEnvelope(legacy, { secp256k1PrivateKeyHex: legacyPrivateKey }))
    ).toBe(bytesToHex(masterKey));
  });

  it("v2 secp256k1 envelope stays readable and is not sent to the hybrid path", () => {
    const masterKey = new Uint8Array(32).fill(8);
    const envelope = createKeyEnvelope(masterKey, legacyPublic);
    expect(resolveEnvelopeAlgorithm(envelope)).toBe(ENVELOPE_ALG_SECP256K1);

    expect(
      bytesToHex(
        openKeyEnvelope(envelope, {
          secp256k1PrivateKeyHex: legacyPrivateKey,
          hybridMasterMaterial: passwordMaterial
        })
      )
    ).toBe(bytesToHex(masterKey));
  });

  it("v2 hybrid envelope opens only through the hybrid path", () => {
    const masterKey = new Uint8Array(32).fill(9);
    const envelope = createHybridEnvelope(masterKey, identity.publicKey);

    expect(
      bytesToHex(
        openKeyEnvelope(envelope, {
          secp256k1PrivateKeyHex: legacyPrivateKey,
          hybridMasterMaterial: passwordMaterial
        })
      )
    ).toBe(bytesToHex(masterKey));

    expect(() => decryptKeyEnvelope(envelope, legacyPrivateKey)).toThrow(
      /Not a secp256k1 envelope/
    );
    expect(() =>
    openKeyEnvelope(envelope, { secp256k1PrivateKeyHex: legacyPrivateKey })
    ).toThrow(/Missing hybrid key material/);
  });
});

const legacyPublicForPayload = bytesToHex(
  secp256k1.getPublicKey(hexToBytes("11".repeat(32)), false)
);

describe("pq — v5 payload behind the write flag", () => {
  afterEach(() => setPqHybridWriteEnabled(null));

  const material = new Uint8Array(32).fill(0x55);
  const vault = createEmptyVault();
  const vaultJson = serializeVault(vault);

  it("is off by default", () => {
    expect(isPqHybridWriteEnabled()).toBe(false);
    expect(() =>
    createHybridVaultPayload(vaultJson, { masterMaterial: material })
    ).toThrow(/disabled/);
  });

  it("writes and reads a v5 payload once the flag is on", () => {
    setPqHybridWriteEnabled(true);
    const { payload, masterKey } = createHybridVaultPayload(vaultJson, {
      masterMaterial: material
    });

    expect(payload.version).toBe(PAYLOAD_VERSION_V5);
    expect(payload.version).not.toBe(PAYLOAD_VERSION_V4);
    expect((payload.envelope as HybridKeyEnvelope).alg).toBe(ENVELOPE_ALG_HYBRID);

    // The wire payload is compact: base64 blob, not four hex fields.
    const json = JSON.stringify(payload);
    expect(json).toContain('"b":"');
    expect(json).not.toContain('"ephemeralPublicKey"');
    expect((payload.envelope as HybridKeyEnvelope).b.length).toBe(1592);

    const parsed = parseVaultPayload(json);
    const opened = openVaultPayloadMasterKey(parsed, {
      hybridMasterMaterial: material
    });
    expect(bytesToHex(opened)).toBe(bytesToHex(masterKey));

    const plaintext = decryptVault(
      {
        ciphertext: parsed.ciphertext,
        nonce: parsed.nonce,
        commitment: parsed.commitment,
        version: parsed.version
      },
      opened,
      { wipeKeyAfterUse: false }
    ) as string;
    expect(parseVault(plaintext).entries.length).toBe(vault.entries.length);
  });

  it("refuses a v5 payload that carries a secp256k1 envelope", () => {
    setPqHybridWriteEnabled(true);
    const { payload } = createHybridVaultPayload(vaultJson, { masterMaterial: material });
    const mislabelled = {
      ...payload,
      version: PAYLOAD_VERSION_V5,
      envelope: createKeyEnvelope(new Uint8Array(32).fill(1), legacyPublicForPayload)
    };
    expect(() => parseVaultPayload(JSON.stringify(mislabelled))).toThrow(
      /v5 requires a hybrid envelope/
    );
  });

  it("declares the fleet readiness it actually has", () => {
    // The write gate is meant to be impossible to open while a platform cannot
    // read the format. Today the mobile envelope path cannot, so this stays
    // false and the report records it as the Step 2 prerequisite.
    expect(allPqHybridReadersReady()).toBe(false);
  });
});
