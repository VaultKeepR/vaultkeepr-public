import { describe, expect, it } from "vitest";

(globalThis as any).__DEV__ = true;

import hybridFixture from "./__fixtures__/pqHybridPayload.cli.json";
import secpFixture from "./__fixtures__/pqSecp256k1Payload.cli.json";
import {
  PQ_FIXTURE_PASSWORD,
  buildExtensionHybridFixture,
  openFixture,
  parseFixture,
  serializeFixture
} from "./pqFixtures";

describe("pqFixtures", () => {
  it("builds the payload an extension popup would store, and reopens it", async () => {
    const fixture = buildExtensionHybridFixture();

    expect(fixture.password).toBe(PQ_FIXTURE_PASSWORD);
    expect(fixture.payload.version).toBe(5);
    expect(fixture.saltHex).toMatch(/^[0-9a-f]{32}$/);

    const opened = await openFixture(fixture);
    expect(opened.entries).toBe(1);
    expect(opened.algorithm).toBe("x25519-ml-kem-768-hkdf-sha256");
    expect(opened.version).toBe(5);
  }, 120000);

  it("round-trips through the portable JSON document", async () => {
    const text = serializeFixture(buildExtensionHybridFixture());
    const parsed = parseFixture(text);
    const opened = await openFixture(parsed);
    expect(opened.entries).toBe(1);
  }, 120000);

  it("opens fixtures written by the CLI / core, in both constructions", async () => {
    const hybrid = await openFixture(parseFixture(JSON.stringify(hybridFixture)));
    expect(hybrid.algorithm).toBe("x25519-ml-kem-768-hkdf-sha256");
    expect(hybrid.entries).toBe(1);

    const secp = await openFixture(parseFixture(JSON.stringify(secpFixture)));
    expect(secp.algorithm).toBe("secp256k1-ecdh-hkdf-sha256-xchacha20poly1305");
    expect(secp.entries).toBe(1);
  }, 120000);

  it("refuses a document that is not a fixture, with a readable reason", () => {
    expect(() => parseFixture("not json")).toThrow(/not json/i);
    expect(() => parseFixture("[]")).toThrow(/json object/i);
    expect(() => parseFixture(JSON.stringify({ saltHex: "abcd", payload: {} }))).toThrow(
      /disposable password/i
    );
    expect(() =>
    parseFixture(JSON.stringify({ password: "x", saltHex: "zz", payload: {} }))
    ).toThrow(/hexadecimal salt/i);
    expect(() =>
    parseFixture(JSON.stringify({ password: "x", saltHex: "abcd", payload: {} }))
    ).toThrow(/ciphertext or nonce/i);
  });

  it("refuses to build a fixture outside a development build", () => {
    (globalThis as any).__DEV__ = false;
    try {
      expect(() => buildExtensionHybridFixture()).toThrow(/only runs in a development build/);
    } finally {
      (globalThis as any).__DEV__ = true;
    }
  });
});
