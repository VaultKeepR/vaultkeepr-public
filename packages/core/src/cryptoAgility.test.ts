import { describe, expect, it } from "vitest";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import {
  ENVELOPE_ALG_SECP256K1,
  ENVELOPE_VERSION_AGILE,
  ENVELOPE_VERSION_LEGACY,
  isUnsupportedEnvelopeHeader,
  resolveEnvelopeAlgorithm
} from "./cryptoAgility";
import { createKeyEnvelope, decryptKeyEnvelope } from "./envelope";
import type { KeyEnvelope } from "./types";

// Frozen inputs. Changing these invalidates every vector below on purpose: a
// format change must break this file loudly rather than drift silently.
const RECIPIENT_PRIVATE =
"1111111111111111111111111111111111111111111111111111111111111111";
const RECIPIENT_PUBLIC =
"044f355bdcb7cc0af728ef3cceb9615d90684bb5b2ca5f859ab0f0b704075871aa385b6b1b8ead809ca67454d9683fcf2ba03456d6fe2c4abe2b07f0fbdbb2f1c1";
const EPHEMERAL_PRIVATE =
"2222222222222222222222222222222222222222222222222222222222222222";
const EPHEMERAL_PUBLIC =
"04466d7fcae563e5cb09a0d1870bb580344804617879a14949cf22285f1bae3f276728176c3c6431f8eeda4538dc37c865e2784f3a9e77d044f33e407797e1278a";
const NONCE_HEX = "000102030405060708090a0b0c0d0e0f1011121314151617";
const MASTER_KEY_HEX =
"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const CIPHERTEXT_HEX =
"f8ebfff3c001ca79423caaafbd9db9bcc6a3885a4297ab6cf116caeb7790da2637dffeb54af9840b182c87b354ca231f";

const frozenEnvelope: KeyEnvelope = {
  v: ENVELOPE_VERSION_AGILE,
  alg: ENVELOPE_ALG_SECP256K1,
  ephemeralPublicKey: EPHEMERAL_PUBLIC,
  ciphertext: CIPHERTEXT_HEX,
  nonce: NONCE_HEX

  // Frozen envelope vectors: the format written today must stay readable, and
  // an envelope that declares an algorithm this build cannot run must fail
  // with a clear message instead of reaching ECDH.
};describe("envelope agility", () => {
  it("writes a v2 envelope that matches the frozen vector byte for byte", () => {
    const envelope = createKeyEnvelope(
      hexToBytes(MASTER_KEY_HEX),
      RECIPIENT_PUBLIC,
      {
        ephemeralSecretKey: hexToBytes(EPHEMERAL_PRIVATE),
        nonce: hexToBytes(NONCE_HEX)
      }
    );

    expect(envelope).toEqual(frozenEnvelope);
  });

  it("opens the frozen v2 envelope", () => {
    expect(bytesToHex(decryptKeyEnvelope(frozenEnvelope, RECIPIENT_PRIVATE))).toBe(
      MASTER_KEY_HEX
    );
  });

  it("opens the same envelope without a header, as written before agility", () => {
    const legacy: KeyEnvelope = {
      ephemeralPublicKey: frozenEnvelope.ephemeralPublicKey,
      ciphertext: frozenEnvelope.ciphertext,
      nonce: frozenEnvelope.nonce
    };

    expect(bytesToHex(decryptKeyEnvelope(legacy, RECIPIENT_PRIVATE))).toBe(
      MASTER_KEY_HEX
    );
    expect(resolveEnvelopeAlgorithm(legacy)).toBe(ENVELOPE_ALG_SECP256K1);
  });

  it("refuses an unknown algorithm before any key agreement", () => {
    const unknown: KeyEnvelope = {
      ...frozenEnvelope,
      alg: "x448-ml-kem-1024-hkdf-sha256"
    };

    expect(() => decryptKeyEnvelope(unknown, RECIPIENT_PRIVATE)).toThrow(
      /Unsupported envelope algorithm: x448-ml-kem-1024-hkdf-sha256/
    );
    expect(isUnsupportedEnvelopeHeader(unknown)).toBe(true);
  });

  it("refuses to open a hybrid envelope with the secp256k1 path", () => {
    const hybrid: KeyEnvelope = {
      ...frozenEnvelope,
      alg: "x25519-ml-kem-768-hkdf-sha256"
    };

    // Known algorithm, wrong construction: the refusal must point at the
    // dedicated opener instead of failing inside key agreement.
    expect(isUnsupportedEnvelopeHeader(hybrid)).toBe(false);
    expect(() => decryptKeyEnvelope(hybrid, RECIPIENT_PRIVATE)).toThrow(
      /Not a secp256k1 envelope/
    );
  });

  it("refuses an unknown or malformed version", () => {
    expect(resolveEnvelopeAlgorithm({ v: ENVELOPE_VERSION_LEGACY })).toBe(
      ENVELOPE_ALG_SECP256K1
    );
    expect(() => resolveEnvelopeAlgorithm({ v: 3 })).toThrow(
      /Unsupported envelope version: 3/
    );
    expect(() => resolveEnvelopeAlgorithm({ v: 1.5 })).toThrow(
      /Unsupported envelope version: not an integer/
    );
    expect(() => resolveEnvelopeAlgorithm({ v: "2" as unknown as number })).toThrow(
      /not an integer/
    );
    expect(() => resolveEnvelopeAlgorithm({ alg: 42 as unknown as string })).toThrow(
      /not a string/
    );
  });

  it("refuses an envelope missing a field", () => {
    const truncated = { ...frozenEnvelope, nonce: undefined } as unknown as KeyEnvelope;
    expect(() => decryptKeyEnvelope(truncated, RECIPIENT_PRIVATE)).toThrow(
      /Invalid key envelope: missing field/
    );
  });
});

describe("parser fuzz", () => {
  const randomHex = (length: number): string => {
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return bytesToHex(bytes);
  };

  it("never accepts a random envelope header", () => {
    for (let i = 0; i < 300; i++) {
      const envelope = {
        v: Math.floor(Math.random() * 5),
        alg: Math.random() < 0.5 ? undefined : randomHex(4),
        ephemeralPublicKey: randomHex(65),
        ciphertext: randomHex(48),
        nonce: randomHex(24)
      } as KeyEnvelope;

      try {
        decryptKeyEnvelope(envelope, RECIPIENT_PRIVATE);
        throw new Error("random envelope was accepted");
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).not.toBe("random envelope was accepted");
      }
    }
  });

});
