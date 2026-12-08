/**
 * The frozen published payload fixtures, and the contract every reader shares.
 *
 * The same JSON file is opened by the extension, iOS, Android, web and CLI test
 * suites. Each of them asserts it accepts and refuses exactly what this file
 * says, so a reader that drifts from the fleet contract fails on its own side
 * instead of only in core.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PAYLOAD_VERSION_V1, PAYLOAD_VERSION_V5 } from "../payloadVersion";
import {
  PUBLISHED_MAX_PAYLOAD_VERSION,
  PublishedPayloadError,
  parsePublishedPayload
} from "./publishedPayload";

interface FixtureExpect {
  ok: boolean;
  version?: number;
  family?: "envelope" | "password";
  algorithm?: string;
  hasSalt?: boolean;
  code?: string;
}

interface FixtureCase {
  name: string;
  why?: string;
  blob: unknown;
  expect: FixtureExpect;
}

interface FixtureFile {
  format: string;
  version: number;
  cases: FixtureCase[];
}

const fixtures: FixtureFile = JSON.parse(
  readFileSync(join(__dirname, "__fixtures__", "publishedPayload.json"), "utf8")
);

describe("the frozen published payload fixtures", () => {
  it("is the file this suite thinks it is", () => {
    expect(fixtures.format).toBe("published-payload-fixtures");
    expect(fixtures.cases.length).toBeGreaterThan(10);
    expect(new Set(fixtures.cases.map((c) => c.name)).size).toBe(fixtures.cases.length);
  });

  it("covers every version the fleet writes, plus one it must refuse", () => {
    const accepted = fixtures.cases
      .filter((c) => c.expect.ok)
      .map((c) => c.expect.version);
    for (let version = PAYLOAD_VERSION_V1; version <= PAYLOAD_VERSION_V5; version += 1) {
      expect(accepted).toContain(version);
    }
    const refused = fixtures.cases.filter((c) => !c.expect.ok);
    expect(refused.some((c) => c.expect.code === "version-too-new")).toBe(true);
    expect(refused.some((c) => c.expect.code === "no-salt")).toBe(true);
    expect(refused.some((c) => c.expect.code === "alg-version-mismatch")).toBe(true);
    expect(refused.some((c) => c.expect.code === "unknown-alg")).toBe(true);
    expect(refused.some((c) => c.expect.code === "malformed")).toBe(true);
  });

  it("covers both published families", () => {
    const families = new Set(
      fixtures.cases.filter((c) => c.expect.ok).map((c) => c.expect.family)
    );
    expect(families).toEqual(new Set(["password", "envelope"]));
  });

  it.each(fixtures.cases.map((c) => [c.name, c] as const))(
    "matches the expected outcome for %s",
    (_name, fixture) => {
      if (fixture.expect.ok) {
        const parsed = parsePublishedPayload(fixture.blob);
        expect(parsed.version).toBe(fixture.expect.version);
        expect(parsed.family).toBe(fixture.expect.family);
        expect(Boolean(parsed.salt)).toBe(fixture.expect.hasSalt);
        if (fixture.expect.algorithm) {
          expect(parsed.algorithm).toBe(fixture.expect.algorithm);
        } else {
          expect(parsed.algorithm).toBeNull();
        }
        return;
      }
      let error: PublishedPayloadError | undefined;
      try {
        parsePublishedPayload(fixture.blob);
      } catch (caught) {
        expect(caught).toBeInstanceOf(PublishedPayloadError);
        error = caught as PublishedPayloadError;
      }
      expect(error, "expected a typed refusal").toBeDefined();
      expect(error!.code).toBe(fixture.expect.code);
      if (fixture.expect.version !== undefined) {
        expect(error!.version).toBe(fixture.expect.version);
      }
    }
  );

  it("refuses the future version one step above what this build writes", () => {
    const future = {
      ciphertext: "a".repeat(64),
      nonce: "b".repeat(48),
      salt: "c".repeat(32),
      version: PUBLISHED_MAX_PAYLOAD_VERSION + 1
    };
    expect(() => parsePublishedPayload(future)).toThrowError(PublishedPayloadError);
  });
});
