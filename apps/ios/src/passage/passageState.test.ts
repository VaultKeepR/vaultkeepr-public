import { describe, it, expect, vi, beforeEach } from "vitest";
import type { PassageEnv } from "@vaultkeepr/smart-account";
import { pointerFromLegacy, refreshKeylessPassageState } from "./passageState";
import { getCachedPointerState, setCachedPointerState } from "../sync/passageWriteGuard";

const LEGACY = "0x1111111111111111111111111111111111111111";

function fakeEnv(fetchImpl: typeof fetch): PassageEnv {
  const neverCalled = async () => {
    throw new Error("a pointer read must not reach this");
  };
  return {
    apiBase: "https://api.example.test",
    fetch: fetchImpl,
    legacyAddress: LEGACY,
    signLegacy: async () => "0xlegacy-signature",
    signWithKey: neverCalled,
    smartAccountOf: neverCalled,
    formatDelegation: (sessionId, expiryTimestamp) => `delegation ${sessionId} ${expiryTimestamp}`,
    newSecretKey: () => {
      throw new Error("a pointer read must not create a key");
    },
    newSessionId: () => "session-1",
    now: () => 1_700_000_000_000,
    pending: { read: neverCalled, write: neverCalled, clear: neverCalled },
    activate: neverCalled
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => setCachedPointerState(null));

describe("pointerFromLegacy", () => {
  it("no pointer is none", () => {
    expect(pointerFromLegacy({ cid: null, moved: false })).toBe("none");
  });

  it("a pointer with a cid that has not moved is active", () => {
    expect(pointerFromLegacy({ cid: "bafy-test", moved: false })).toBe("active");
  });

  it("a moved pointer is moved, whether or not it still carries a cid", () => {
    expect(pointerFromLegacy({ cid: "bafy-test", moved: true })).toBe("moved");
    expect(pointerFromLegacy({ cid: null, moved: true })).toBe("moved");
  });
});

describe("refreshKeylessPassageState (read-only, caches the pointer for the write guard)", () => {
  it("an active pointer gives pass_to_key and caches active", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ cid: "bafy-test", moved: false }));
    const state = await refreshKeylessPassageState(fakeEnv(fetchMock as unknown as typeof fetch));
    expect(state).toEqual({ kind: "pass_to_key" });
    expect(getCachedPointerState()).toBe("active");
  });

  it("a moved pointer gives pair_required and caches moved", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ cid: "bafy-old", moved: true, movedTo: "0x2222222222222222222222222222222222222222" }));
    const state = await refreshKeylessPassageState(fakeEnv(fetchMock as unknown as typeof fetch));
    expect(state).toEqual({ kind: "pair_required" });
    expect(getCachedPointerState()).toBe("moved");
  });

  it("no pointer gives join_or_create and caches none", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ cid: null }));
    const state = await refreshKeylessPassageState(fakeEnv(fetchMock as unknown as typeof fetch));
    expect(state).toEqual({ kind: "join_or_create" });
    expect(getCachedPointerState()).toBe("none");
  });

  it("the read is a GET that carries the delegation and the legacy address", async () => {
    const fetchMock = vi.fn(async (_url: string) => jsonResponse({ cid: null }));
    await refreshKeylessPassageState(fakeEnv(fetchMock as unknown as typeof fetch));
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url.startsWith("https://api.example.test/api/vault-cid?")).toBe(true);
    expect(url).toContain(`wallet=${LEGACY}`);
    expect(url).toContain("delegationSignature=");
    expect(fetchMock.mock.calls[0].length).toBe(1);
  });

  it("a failed read throws and leaves the cache unknown", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ error: "boom" }, 500));
    await expect(refreshKeylessPassageState(fakeEnv(fetchMock as unknown as typeof fetch))).rejects.toThrow();
    expect(getCachedPointerState()).toBeNull();
  });

  it("a previous pointer does not survive a failed read", async () => {
    setCachedPointerState("active");
    const fetchMock = vi.fn(async () => jsonResponse({ error: "boom" }, 500));
    await expect(refreshKeylessPassageState(fakeEnv(fetchMock as unknown as typeof fetch))).rejects.toThrow();
    expect(getCachedPointerState()).toBeNull();
  });
});
