import { describe, it, expect, vi, beforeEach } from "vitest";

const { readPassageStateMock, ownerRef } = vi.hoisted(() => ({
  readPassageStateMock: vi.fn(),
  ownerRef: { current: null as null | { address: string; signMessage: (a: { message: string }) => Promise<string> } },
}));

vi.mock("@vaultkeepr/smart-account", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vaultkeepr/smart-account")>()),
  getIdentityOwner: () => ownerRef.current,
  readPassageState: (...args: unknown[]) => readPassageStateMock(...args),
}));

vi.mock("./passageEnv", () => ({ buildPassageEnv: () => ({ stub: true }) }));

import { refreshKeylessPassageState } from "./passageState";
import { canWriteNow, setCachedPointerState } from "./writeGate";

const owner = {
  address: "0x1111111111111111111111111111111111111111",
  signMessage: async () => "0xsig",
};

describe("key-less passage state", () => {
  beforeEach(() => {
    readPassageStateMock.mockReset();
    ownerRef.current = owner;
    setCachedPointerState(undefined);
  });

  it("caches an active pointer and lets a key-less device write", async () => {
    readPassageStateMock.mockResolvedValue({ kind: "pass_to_key" });
    expect((await refreshKeylessPassageState())?.kind).toBe("pass_to_key");
    expect(canWriteNow(false)).toBe(true);
  });

  it("caches a moved pointer and refuses writes", async () => {
    readPassageStateMock.mockResolvedValue({ kind: "pair_required" });
    await refreshKeylessPassageState();
    expect(canWriteNow(false)).toBe(false);
  });

  it("caches a missing pointer and refuses writes", async () => {
    readPassageStateMock.mockResolvedValue({ kind: "join_or_create" });
    await refreshKeylessPassageState();
    expect(canWriteNow(false)).toBe(false);
  });

  it("keeps the state unknown when the read fails, and refuses writes", async () => {
    setCachedPointerState("active");
    readPassageStateMock.mockRejectedValue(new Error("network"));
    expect(await refreshKeylessPassageState()).toBeNull();
    expect(canWriteNow(false)).toBe(false);
  });

  it("keeps the state unknown when no identity is loaded", async () => {
    ownerRef.current = null;
    expect(await refreshKeylessPassageState()).toBeNull();
    expect(readPassageStateMock).not.toHaveBeenCalled();
    expect(canWriteNow(false)).toBe(false);
  });
});
