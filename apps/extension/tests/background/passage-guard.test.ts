import { describe, it, expect, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import {
  PASSAGE_READ_ONLY_ERROR,
  checkPassageWrite,
  passageWriteDecision } from
"../../background-src/passage-guard.js";
import {
  cacheSecretKeyInSession,
  clearPassageStateCache,
  setPassageStateCache } from
"../../background-src/storage.js";

const ADDR = "0x1234567890abcdef1234567890abcdef12345678";
const OTHER = "0xffffffffffffffffffffffffffffffffffffffff";
const COMMITTED = "c3".repeat(32);

const passCached = { address: ADDR.toLowerCase(), kind: "pass_to_key" };

describe("passageWriteDecision (pure rule)", () => {
  it("is the read-only error code the callers see", () => {
    expect(PASSAGE_READ_ONLY_ERROR).toBe("passage-read-only");
  });

  it("writes normally on a device that holds the account key", () => {
    expect(passageWriteDecision({ hasSecretKey: true, address: ADDR, cached: null })).toEqual({
      allowed: true,
      reason: "ready"
    });
  });

  it("allows a key-less write only while the state is pass_to_key", () => {
    expect(passageWriteDecision({ hasSecretKey: false, address: ADDR, cached: passCached })).toEqual({
      allowed: true,
      reason: "pass_to_key"
    });
  });

  it("refuses a key-less write for pair_required, join_or_create and ready", () => {
    for (const kind of ["pair_required", "join_or_create", "ready"]) {
      const d = passageWriteDecision({
        hasSecretKey: false,
        address: ADDR,
        cached: { address: ADDR.toLowerCase(), kind }
      });
      expect(d.allowed, kind).toBe(false);
      expect(d.reason, kind).toBe(kind);
    }
  });

  it("refuses when the state is unknown: no cache, or a malformed one", () => {
    expect(passageWriteDecision({ hasSecretKey: false, address: ADDR, cached: null })).toEqual({
      allowed: false,
      reason: "state-unknown"
    });
    const malformed = { address: ADDR } as unknown as { address: string; kind: string };
    expect(passageWriteDecision({ hasSecretKey: false, address: ADDR, cached: malformed }).reason).toBe(
      "state-unknown"
    );
  });

  it("refuses a state read for another account", () => {
    expect(passageWriteDecision({ hasSecretKey: false, address: OTHER, cached: passCached })).toEqual({
      allowed: false,
      reason: "other-account"
    });
    expect(
      passageWriteDecision({ hasSecretKey: false, address: undefined as unknown as string, cached: passCached })
        .reason
    ).toBe("other-account");
  });

  it("matches the account address whatever its letter case", () => {
    const upper = "0x" + ADDR.slice(2).toUpperCase();
    expect(passageWriteDecision({ hasSecretKey: false, address: upper, cached: passCached }).allowed).toBe(true);
  });
});

describe("checkPassageWrite (stored key and cached state)", () => {
  let mock: MockChrome;

  beforeEach(() => {
    mock = installChromeMock();
    resetChromeMock(mock);
  });

  it("allows a device that holds the stored key, with no cached state", async () => {
    await cacheSecretKeyInSession(COMMITTED);
    expect((await checkPassageWrite(ADDR)).allowed).toBe(true);
  });

  it("refuses a key-less device with no cached state", async () => {
    expect((await checkPassageWrite(ADDR)).reason).toBe("state-unknown");
  });

  it("allows a key-less device whose cached state is pass_to_key, for that account only", async () => {
    await setPassageStateCache({ address: ADDR, kind: "pass_to_key" });
    expect((await checkPassageWrite(ADDR)).allowed).toBe(true);
    expect((await checkPassageWrite(OTHER)).allowed).toBe(false);
  });

  it("uses the hasSecretKey argument when the caller gives it", async () => {
    await setPassageStateCache({ address: ADDR, kind: "pair_required" });
    expect((await checkPassageWrite(ADDR, true)).allowed).toBe(true);
    expect((await checkPassageWrite(ADDR, false)).allowed).toBe(false);
  });

  it("refuses again once the cached state is cleared (at lock)", async () => {
    await setPassageStateCache({ address: ADDR, kind: "pass_to_key" });
    await clearPassageStateCache();
    expect((await checkPassageWrite(ADDR)).allowed).toBe(false);
  });
});
