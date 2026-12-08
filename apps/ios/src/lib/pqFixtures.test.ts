import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  deriveKeyFromPasswordArgon2,
  openVaultPayloadOnMobile,
  type DerivePasswordKeyFn
} from "@vaultkeepr/core";

import extensionHybrid from "./__fixtures__/pqHybridPayload.extension.json";
import cliHybrid from "./__fixtures__/pqHybridPayload.cli.json";
import {
  PQ_FIXTURE_PASSWORD,
  buildFixtureVaultJson,
  formatOpenedFixture,
  openFixture,
  parseFixture,
  serializeFixture
} from "./pqFixtures";

/**
 * The fixture bridge is dev-only code, so the write path cannot run under
 * vitest (no `__DEV__`). Two things are still worth pinning here: the document
 * reader accepts what the other clients hand out, and the iOS module keeps the
 * same contract as the extension one — same password, same shape, same
 * refusal of a malformed document.
 */
const deriveKey: DerivePasswordKeyFn = async (password, salt) =>
  deriveKeyFromPasswordArgon2(password, salt);

describe("iOS fixture bridge", () => {
  it("opens the extension's hybrid fixture and summarises it", async () => {
    const fixture = parseFixture(JSON.stringify(extensionHybrid));
    const opened = await openFixture(fixture, deriveKey);

    expect(opened.version).toBe(5);
    expect(opened.algorithm).toBe("x25519-ml-kem-768-hkdf-sha256");
    expect(formatOpenedFixture(opened)).toBe(
      "Opened: v5, x25519-ml-kem-768-hkdf-sha256, 1 entry"
    );
  }, 120000);

  it("opens the CLI hybrid fixture through the same path", async () => {
    const opened = await openFixture(parseFixture(JSON.stringify(cliHybrid)), deriveKey);

    expect(opened.entries).toBe(1);
    expect(opened.algorithm).toBe("x25519-ml-kem-768-hkdf-sha256");
  }, 120000);

  it("refuses a fixture opened under another password", async () => {
    const fixture = parseFixture(JSON.stringify(extensionHybrid));
    await expect(
      openFixture({ ...fixture, password: "not-the-fixture-password" }, deriveKey)
    ).rejects.toThrow();
  }, 120000);

  it("round-trips the document through serialize and parse", () => {
    const fixture = parseFixture(JSON.stringify(extensionHybrid));
    const again = parseFixture(serializeFixture(fixture));

    expect(again.saltHex).toBe(fixture.saltHex);
    expect(again.password).toBe(PQ_FIXTURE_PASSWORD);
    expect(again.payload).toEqual(fixture.payload);
  });

  it("rejects malformed documents with a readable message", () => {
    expect(() => parseFixture("not json")).toThrow(/Not JSON/);
    expect(() => parseFixture("[]")).toThrow(/not a JSON object/);
    expect(() => parseFixture(JSON.stringify({ saltHex: "aa", payload: {} }))).toThrow(
      /no disposable password/
    );
    expect(() =>
    parseFixture(JSON.stringify({ password: "x", saltHex: "zz", payload: {} }))
    ).toThrow(/hexadecimal salt/);
    expect(() =>
    parseFixture(JSON.stringify({ password: "x", saltHex: "aa", payload: "nope" }))
    ).toThrow(/no payload object/);
  });

  it("carries the disposable interop vault, not a user vault", () => {
    const vault = JSON.parse(buildFixtureVaultJson()) as {
      entries: { title: string; url: string }[];
    };
    expect(vault.entries).toHaveLength(1);
    expect(vault.entries[0].url).toBe("https://self-test.vaultkeepr.xyz");
  });

  it("keeps the same disposable password and document shape as the extension", () => {
    const extensionModule = readFileSync(
      resolve(import.meta.dirname, "../../../extension/popup-src/src/lib/pqFixtures.ts"),
      "utf-8"
    );
    const password = /PQ_FIXTURE_PASSWORD = "([^"]+)"/.exec(extensionModule)?.[1];

    expect(password).toBe(PQ_FIXTURE_PASSWORD);
    expect(Object.keys(parseFixture(JSON.stringify(extensionHybrid)))).toEqual([
      "note",
      "origin",
      "password",
      "saltHex",
      "payload"
    ]);
  });

  it("keeps the open call on the app's own unlock path", async () => {
    const fixture = parseFixture(JSON.stringify(extensionHybrid));
    const direct = await openVaultPayloadOnMobile(
      JSON.stringify({ ...fixture.payload, saltHex: fixture.saltHex }),
      fixture.password,
      fixture.saltHex,
      deriveKey
    );
    const opened = await openFixture(fixture, deriveKey);

    expect(opened.version).toBe(direct.version);
    expect(opened.entries).toBe(direct.vault.entries.length);
  }, 120000);
});
