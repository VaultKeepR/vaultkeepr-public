import { describe, expect, it } from "vitest";
import { bytesToHex } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { generateMasterKey } from "../crypto";
import { createKeyEnvelope } from "../envelope";
import { ENVELOPE_ALG_HYBRID, ENVELOPE_ALG_SECP256K1 } from "../cryptoAgility";
import {
  PAYLOAD_VERSION_V1,
  PAYLOAD_VERSION_V2,
  PAYLOAD_VERSION_V3,
  PAYLOAD_VERSION_V4,
  PAYLOAD_VERSION_V5
} from "../payloadVersion";
import {
  PUBLISHED_MIN_SALT_HEX_LENGTH,
  PublishedPayloadError,
  assertPublishedPayload,
  isPublishedPayloadReadable,
  parsePublishedPayload,
  publishedPayloadRequiresSalt,
  readPublishedPayloadVersion
} from "./publishedPayload";

const HEX64 = "a".repeat(64);
const HEX48 = "b".repeat(48);
const SALT = "c".repeat(PUBLISHED_MIN_SALT_HEX_LENGTH);

const wallet = bytesToHex(secp256k1.getPublicKey(generateMasterKey(), false));
const secpEnvelope = createKeyEnvelope(generateMasterKey(), wallet);

const hybridEnvelope = {
  v: 2 as const,
  alg: ENVELOPE_ALG_HYBRID,
  b: "aGVsbG8="
};

function payload(over: Record<string, unknown> = {}, envelope: unknown = secpEnvelope) {
  return {
    ciphertext: HEX64,
    nonce: HEX48,
    envelope,
    version: PAYLOAD_VERSION_V4,
    ...over
  };
}

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(PublishedPayloadError);
    return (error as PublishedPayloadError).code;
  }
  throw new Error("expected a PublishedPayloadError");
}

describe("the published payload contract", () => {
  it("accepts a v4 payload with salt and a secp256k1 envelope", () => {
    const parsed = parsePublishedPayload(payload({ salt: SALT }));
    expect(parsed.version).toBe(PAYLOAD_VERSION_V4);
    expect(parsed.algorithm).toBe(ENVELOPE_ALG_SECP256K1);
    expect(parsed.salt).toBe(SALT);
  });

  it("accepts a v5 payload with salt and the hybrid envelope", () => {
    const parsed = parsePublishedPayload(
      payload({ version: PAYLOAD_VERSION_V5, salt: SALT }, hybridEnvelope)
    );
    expect(parsed.version).toBe(PAYLOAD_VERSION_V5);
    expect(parsed.algorithm).toBe(ENVELOPE_ALG_HYBRID);
  });

  it("accepts a legacy v2 payload that has no salt at all", () => {
    const parsed = parsePublishedPayload(payload({ version: PAYLOAD_VERSION_V2 }));
    expect(parsed.version).toBe(PAYLOAD_VERSION_V2);
    expect(parsed.salt).toBeUndefined();
  });

  it("accepts an unlabelled legacy envelope as secp256k1", () => {
    const legacy = {
      ephemeralPublicKey: (secpEnvelope as any).ephemeralPublicKey,
      ciphertext: (secpEnvelope as any).ciphertext,
      nonce: (secpEnvelope as any).nonce
    };
    const parsed = parsePublishedPayload(payload({ salt: SALT }, legacy));
    expect(parsed.algorithm).toBe(ENVELOPE_ALG_SECP256K1);
  });

  it("refuses a v5 payload whose envelope is not hybrid", () => {
    expect(
      codeOf(() => parsePublishedPayload(payload({ version: PAYLOAD_VERSION_V5, salt: SALT })))
    ).toBe("alg-version-mismatch");
  });

  it("refuses a hybrid envelope on a pre-v5 version", () => {
    expect(
      codeOf(() => parsePublishedPayload(payload({ salt: SALT }, hybridEnvelope)))
    ).toBe("alg-version-mismatch");
  });

  it("refuses an envelope algorithm this build does not implement", () => {
    const future = { v: 2, alg: "dilithium5-only", b: "aGVsbG8=" };
    expect(
      codeOf(() => parsePublishedPayload(payload({ salt: SALT }, future)))
    ).toBe("unknown-alg");
  });

  it("refuses an unknown envelope version", () => {
    const future = { ...(secpEnvelope as any), v: 7 };
    expect(
      codeOf(() => parsePublishedPayload(payload({ salt: SALT }, future)))
    ).toBe("unknown-alg");
  });

  it("refuses a v4 or v5 payload with no salt", () => {
    expect(codeOf(() => parsePublishedPayload(payload()))).toBe("no-salt");
    expect(
      codeOf(() =>
        parsePublishedPayload(payload({ version: PAYLOAD_VERSION_V5 }, hybridEnvelope))
      )
    ).toBe("no-salt");
  });

  it("refuses a salt shorter than the upload rule allows", () => {
    expect(
      codeOf(() => parsePublishedPayload(payload({ salt: "c".repeat(31) })))
    ).toBe("no-salt");
  });

  it("never accepts the local-storage alias saltHex as a published salt", () => {
    const alias = payload({ saltHex: SALT });
    delete (alias as any).salt;
    expect(codeOf(() => parsePublishedPayload(alias))).toBe("no-salt");
  });

  it("still accepts the alias when the published field is present too", () => {
    const both = payload({ salt: SALT, saltHex: SALT });
    expect(parsePublishedPayload(both).salt).toBe(SALT);
  });

  it("refuses a version newer than the reader implements, with the version attached", () => {
    let error: PublishedPayloadError | undefined;
    try {
      parsePublishedPayload(
        payload({ version: PAYLOAD_VERSION_V5, salt: SALT }, hybridEnvelope),
        { maxVersion: PAYLOAD_VERSION_V4 }
      );
    } catch (e) {
      error = e as PublishedPayloadError;
    }
    expect(error?.code).toBe("version-too-new");
    expect(error?.version).toBe(PAYLOAD_VERSION_V5);
  });

  it("refuses a version above anything the fleet writes", () => {
    expect(
      codeOf(() =>
        parsePublishedPayload(payload({ version: 9, salt: SALT }, hybridEnvelope))
      )
    ).toBe("version-too-new");
  });

  it.each([
    ["not JSON", "{ not json"],
    ["not an object", "[1,2,3]"],
    ["short ciphertext", payload({ salt: SALT, ciphertext: HEX64.slice(0, 63) })],
    ["non-hex ciphertext", payload({ salt: SALT, ciphertext: "z".repeat(64) })],
    ["short nonce", payload({ salt: SALT, nonce: HEX48.slice(0, 47) })],
    ["an envelope that is not an object", payload({ salt: SALT, envelope: "x" })],
    ["zero version", payload({ salt: SALT, version: 0 })],
    ["fractional version", payload({ salt: SALT, version: 4.5 })]
  ])("refuses %s as malformed", (_label, blob) => {
    expect(codeOf(() => parsePublishedPayload(blob))).toBe("malformed");
  });

  it("accepts the password family, which has no envelope", () => {
    const parsed = parsePublishedPayload(payload({ salt: SALT, envelope: undefined }));
    expect(parsed.family).toBe("password");
    expect(parsed.envelope).toBeUndefined();
    expect(parsed.algorithm).toBeNull();
    expect(parsed.version).toBe(PAYLOAD_VERSION_V4);
  });

  it("reports the envelope family when a key envelope is present", () => {
    const parsed = parsePublishedPayload(payload({ salt: SALT }));
    expect(parsed.family).toBe("envelope");
    expect(parsed.algorithm).toBe(ENVELOPE_ALG_SECP256K1);
  });

  it("refuses a v5 payload with no envelope at all", () => {
    expect(
      codeOf(() =>
        parsePublishedPayload(
          payload({ version: PAYLOAD_VERSION_V5, salt: SALT, envelope: undefined })
        )
      )
    ).toBe("alg-version-mismatch");
  });

  it("treats a payload without a version as v1", () => {
    const legacy = payload({ salt: undefined });
    delete (legacy as any).version;
    expect(readPublishedPayloadVersion(legacy)).toBe(PAYLOAD_VERSION_V1);
    expect(parsePublishedPayload(legacy).version).toBe(PAYLOAD_VERSION_V1);
  });

  it("reads the announced version without validating the body", () => {
    expect(readPublishedPayloadVersion({ version: 5 })).toBe(PAYLOAD_VERSION_V5);
    expect(readPublishedPayloadVersion(JSON.stringify({ version: 3 }))).toBe(
      PAYLOAD_VERSION_V3
    );
  });

  it("states from which version the salt is required", () => {
    expect(publishedPayloadRequiresSalt(PAYLOAD_VERSION_V2)).toBe(false);
    expect(publishedPayloadRequiresSalt(PAYLOAD_VERSION_V3)).toBe(true);
    expect(publishedPayloadRequiresSalt(PAYLOAD_VERSION_V4)).toBe(true);
    expect(publishedPayloadRequiresSalt(PAYLOAD_VERSION_V5)).toBe(true);
  });

  it("gives the writer side the same refusal as the reader side", () => {
    expect(codeOf(() => assertPublishedPayload(payload()))).toBe("no-salt");
    expect(assertPublishedPayload(payload({ salt: SALT })).version).toBe(
      PAYLOAD_VERSION_V4
    );
  });

  it("offers a boolean form that never throws", () => {
    expect(isPublishedPayloadReadable(payload({ salt: SALT }))).toBe(true);
    expect(isPublishedPayloadReadable(payload())).toBe(false);
    expect(isPublishedPayloadReadable("{ not json")).toBe(false);
  });
});
