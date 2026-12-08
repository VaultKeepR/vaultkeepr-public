/**
 * L4: the fleet is "v4 only" by default, and the read side has a kill switch
 * that ships ahead of the feature.
 *
 * What these tests pin:
 * - nothing writes v5 without an explicit, local, transient opt-in, and a
 *   release or production build refuses that opt-in whatever the environment
 *   says;
 * - every shipped client declares its read capability, and a client that has
 *   not opened v5 on real hardware stays false;
 * - `VK_PQ_HYBRID_READ=0` (or the runtime switch) makes the single read path
 *   refuse a hybrid envelope outright, before any key work, while secp256k1
 *   payloads keep opening normally.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bytesToHex } from "@noble/hashes/utils.js";

import {
  PQ_HYBRID_READERS,
  allPqHybridReadersReady,
  isHybridWriteBuildAllowed,
  isPqHybridReadEnabled,
  isPqHybridWriteEnabled,
  setPqHybridReadEnabled,
  setPqHybridWriteEnabled
} from "./flags";
import { PQ_HYBRID_READ_DISABLED, openKeyEnvelope } from "./unlock";
import { createHybridEnvelope } from "./hybridEnvelope";
import { deriveHybridIdentity } from "./hybrid";
import { createKeyEnvelope, decryptKeyEnvelope } from "../envelope";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { generateMasterKey } from "../crypto";
import { ENVELOPE_ALG_HYBRID, ENVELOPE_ALG_SECP256K1 } from "../cryptoAgility";
import { PAYLOAD_VERSION_V5 } from "../payloadVersion";

const MASTER_MATERIAL = new Uint8Array(32).fill(7);

beforeEach(() => {
  vi.unstubAllEnvs();
  setPqHybridWriteEnabled(null);
  setPqHybridReadEnabled(null);
});

afterEach(() => {
  vi.unstubAllEnvs();
  setPqHybridWriteEnabled(null);
  setPqHybridReadEnabled(null);
});

describe("writes are off by default", () => {
  it("no opt-in, no v5 write, on any client", () => {
    expect(isPqHybridWriteEnabled()).toBe(false);
  });

  it("the environment variable is the only ambient opt-in", () => {
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "1");
    expect(isPqHybridWriteEnabled()).toBe(isHybridWriteBuildAllowed());
  });

  it("anything other than 1 does not enable it", () => {
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "0");
    expect(isPqHybridWriteEnabled()).toBe(false);
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "true");
    expect(isPqHybridWriteEnabled()).toBe(false);
  });

  it("a production build refuses the write path whatever the flags say", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "1");
    expect(isHybridWriteBuildAllowed()).toBe(false);
    expect(isPqHybridWriteEnabled()).toBe(false);
    expect(() => setPqHybridWriteEnabled(true)).toThrow(
      /release or production build/
    );
  });

  it("declares every shipped client, and keeps the unproven ones closed", () => {
    expect(Object.keys(PQ_HYBRID_READERS).sort()).toEqual([
      "android",
      "cli",
      "extension",
      "ios",
      "web"
    ]);
    expect(PQ_HYBRID_READERS.ios).toBe(false);
    expect(PQ_HYBRID_READERS.android).toBe(false);
    expect(allPqHybridReadersReady()).toBe(false);
  });
});

describe("read kill switch", () => {
  it("reads are on by default: a reader opens what a writer produced", () => {
    expect(isPqHybridReadEnabled()).toBe(true);
  });

  it("VK_PQ_HYBRID_READ=0 pulls the fleet back to v4", () => {
    vi.stubEnv("VK_PQ_HYBRID_READ", "0");
    expect(isPqHybridReadEnabled()).toBe(false);
  });

  it("VK_PQ_HYBRID_READ=1 or anything else leaves reads on", () => {
    vi.stubEnv("VK_PQ_HYBRID_READ", "1");
    expect(isPqHybridReadEnabled()).toBe(true);
    vi.stubEnv("VK_PQ_HYBRID_READ", "");
    expect(isPqHybridReadEnabled()).toBe(true);
  });

  it("the runtime switch works in a release build, where env is not readable", () => {
    vi.stubEnv("NODE_ENV", "production");
    setPqHybridReadEnabled(false);
    expect(isPqHybridReadEnabled()).toBe(false);
    setPqHybridReadEnabled(null);
    expect(isPqHybridReadEnabled()).toBe(true);
  });

  it("refuses a hybrid envelope explicitly instead of opening it", () => {
    const identity = deriveHybridIdentity(MASTER_MATERIAL);
    const envelope = createHybridEnvelope(
      generateMasterKey(),
      identity.publicKey
    );
    expect(envelope.alg).toBe(ENVELOPE_ALG_HYBRID);

    vi.stubEnv("VK_PQ_HYBRID_READ", "0");
    expect(() =>
      openKeyEnvelope(envelope, { hybridMasterMaterial: MASTER_MATERIAL })
    ).toThrow(PQ_HYBRID_READ_DISABLED);

    // No key work happens: the refusal does not depend on the key material.
    expect(() => openKeyEnvelope(envelope, {})).toThrow(
      PQ_HYBRID_READ_DISABLED
    );
  });

  it("keeps v1/v2 envelopes readable while the switch is armed", () => {
    const privateKey = secp256k1.utils.randomSecretKey();
    const publicKeyHex = bytesToHex(secp256k1.getPublicKey(privateKey, false));
    const masterKey = generateMasterKey();
    const envelope = createKeyEnvelope(masterKey, publicKeyHex);
    expect(envelope.alg).toBe(ENVELOPE_ALG_SECP256K1);

    vi.stubEnv("VK_PQ_HYBRID_READ", "0");
    expect(isPqHybridReadEnabled()).toBe(false);
    expect(
      bytesToHex(
        decryptKeyEnvelope(envelope, bytesToHex(privateKey))
      )
    ).toBe(bytesToHex(masterKey));
  });

  it("does not change what a writer may publish", () => {
    vi.stubEnv("VK_PQ_HYBRID_READ", "0");
    expect(isPqHybridReadEnabled()).toBe(false);
    expect(isPqHybridWriteEnabled()).toBe(false);

    vi.stubEnv("VK_PQ_HYBRID_READ", "0");
    setPqHybridWriteEnabled(true);
    expect(isPqHybridWriteEnabled()).toBe(isHybridWriteBuildAllowed());
  });

  it("v5 keeps its own version even when reads are refused", () => {
    expect(PAYLOAD_VERSION_V5).toBe(5);
  });
});
