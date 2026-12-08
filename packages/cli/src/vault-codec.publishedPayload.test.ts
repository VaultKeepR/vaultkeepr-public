import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The shared published payload fixtures (`packages/core/src/pq/__fixtures__`).
 * Every reader in the fleet opens the same file, so a client that accepts or
 * refuses something else fails here, next to its own code.
 */
function fixturesPath(): string {
  // The suite runs from the package directory or from the repo root; walk up
  // until the shared fixtures are found so both entry points work.
  let dir = process.cwd();
  for (let depth = 0; depth < 6; depth += 1) {
    const candidate = join(dir, "packages", "core", "src", "pq", "__fixtures__", "publishedPayload.json");
    if (existsSync(candidate)) return candidate;
    dir = join(dir, "..");
  }
  throw new Error("published payload fixtures not found");
}

const fixtures = JSON.parse(readFileSync(fixturesPath(), "utf8")) as {
  cases: {
    name: string;
    blob: unknown;
    expect: { ok: boolean; version?: number; family?: string; algorithm?: string; hasSalt?: boolean; code?: string };
  }[];
};
import { MAX_PUBLISHED_PAYLOAD_VERSION, parseEnvelope } from "./vault-codec";

/**
 * The CLI keeps a typed refusal whose `code` is the core one and whose
 * `payloadVersion` is the announced version, so an agent run can log
 * `downgrade-attempt` without parsing the message.
 */

/** The client's own read door, as the app calls it. */
function read(blob: unknown) {
  return parseEnvelope(JSON.stringify(blob));
}

function codeOf(fn: () => unknown): { code?: string; payloadVersion?: number; message: string } | null {
  try {
    fn();
  } catch (error) {
    const e = error as Error & { code?: string; payloadVersion?: number };
    return { code: e.code, payloadVersion: e.payloadVersion, message: e.message };
  }
  return null;
}

describe("published payload fixtures", () => {
  it("holds every fixture to this reader's contract", () => {
    for (const fixture of fixtures.cases) {
      const futureForThisClient =
        fixture.expect.ok &&
        fixture.expect.version !== undefined &&
        fixture.expect.version > MAX_PUBLISHED_PAYLOAD_VERSION;
      if (futureForThisClient) {
        // A version this build does not read yet: an update request, never a
        // "corrupt vault" or a wrong password.
        const failure = codeOf(() => read(fixture.blob));
        expect(failure, fixture.name).not.toBeNull();
        expect(failure!.code, fixture.name).toBe("version-too-new");
        expect(failure!.payloadVersion, fixture.name).toBe(fixture.expect.version);
        continue;
      }
      if (fixture.expect.ok && !fixture.expect.hasSalt) {
        // A legacy payload with no salt: the CLI opens payloads with the
        // Argon2id salt alone, so it must say so instead of guessing.
        const failure = codeOf(() => read(fixture.blob));
        expect(failure, fixture.name).not.toBeNull();
        expect(failure!.message, fixture.name).toContain("incomplete envelope");
        continue;
      }
      if (fixture.expect.ok) {
        const parsed = read(fixture.blob);
        expect(parsed.version, fixture.name).toBe(fixture.expect.version);
        expect(Boolean(parsed.salt), fixture.name).toBe(fixture.expect.hasSalt);
        // The CLI envelope carries the wire fields only; the family and the
        // algorithm are the readers' business.
        continue;
      }
      const failure = codeOf(() => read(fixture.blob));
      expect(failure, fixture.name).not.toBeNull();
      // A reader below the blob's version stops at the version: it cannot see
      // far enough to judge the envelope, so an update request is the answer.
      const expectedCode =
        fixture.expect.version !== undefined && fixture.expect.version > MAX_PUBLISHED_PAYLOAD_VERSION ?
        "version-too-new" :
        fixture.expect.code;
      expect(failure!.code, fixture.name).toBe(expectedCode);
    }
  });

  it("refuses a version one step above what it reads, with the version attached", () => {
    const blob = { ciphertext: "a".repeat(64), nonce: "b".repeat(48), salt: "c".repeat(32), version: MAX_PUBLISHED_PAYLOAD_VERSION + 1 };
    const failure = codeOf(() => read(blob));
    expect(failure!.code).toBe("version-too-new");
    expect(failure!.payloadVersion).toBe(MAX_PUBLISHED_PAYLOAD_VERSION + 1);
  });
});
