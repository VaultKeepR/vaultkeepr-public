import { describe, it, expect, vi, afterEach } from "vitest";
import { formatAutosaveDelegationMessage } from "@vaultkeepr/wallet-messages";

const { PENDING_ADAPTER } = vi.hoisted(() => ({ PENDING_ADAPTER: { read: vi.fn(), write: vi.fn(), clear: vi.fn() } }));

vi.mock("../storage/pendingKeyStorage", () => ({ pendingKeyAdapter: PENDING_ADAPTER }));
vi.mock("../storage/secretKeyStorage", () => ({ generateSecretKey: () => "b".repeat(64) }));
vi.mock("../sync/cidPointer", () => ({ API_BASE_URL: "https://app.example.test/" }));

import { createAppPassageEnv, randomHex } from "./passageEnv";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("randomHex", () => {
  it("returns 2 * bytes lowercase hex characters", () => {
    expect(randomHex(16)).toMatch(/^[0-9a-f]{32}$/);
    expect(randomHex(32)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("two calls give different values", () => {
    expect(randomHex(16)).not.toBe(randomHex(16));
  });

  it("refuses to run without a CSPRNG (no weak fallback)", () => {
    vi.stubGlobal("crypto", {});
    expect(() => randomHex(16)).toThrow(/CSPRNG unavailable/);
  });
});

describe("createAppPassageEnv", () => {
  function legacyOwner() {
    return {
      address: "0x1111111111111111111111111111111111111111" as const,
      signMessage: vi.fn(async ({ message }: { message: string }) => `0xsigned:${message}`)
    };
  }

  it("uses the legacy (password identity) address and signs with its owner", async () => {
    const owner = legacyOwner();
    const env = createAppPassageEnv({ legacyOwner: owner as any, activate: async () => {} });
    expect(env.legacyAddress).toBe(owner.address);
    expect(await env.signLegacy("hello")).toBe("0xsigned:hello");
    expect(owner.signMessage).toHaveBeenCalledWith({ message: "hello" });
  });

  it("strips the trailing slash from the API origin", () => {
    const env = createAppPassageEnv({ legacyOwner: legacyOwner() as any, activate: async () => {} });
    expect(env.apiBase).toBe("https://app.example.test");
  });

  it("formats the delegation with the autosave delegation message (wallet-messages)", () => {
    const env = createAppPassageEnv({ legacyOwner: legacyOwner() as any, activate: async () => {} });
    expect(env.formatDelegation("session-x", 1_700_000_300)).toBe(formatAutosaveDelegationMessage("session-x", 1_700_000_300));
  });

  it("the pending key storage is the pending adapter, and activate is the one given", async () => {
    const activate = vi.fn(async () => {});
    const env = createAppPassageEnv({ legacyOwner: legacyOwner() as any, activate });
    expect(env.pending).toBe(PENDING_ADAPTER);
    await env.activate("key-to-activate");
    expect(activate).toHaveBeenCalledWith("key-to-activate");
  });

  it("creates a 64-hex secret key, a 32-hex session id, and reads the clock in milliseconds", () => {
    const env = createAppPassageEnv({ legacyOwner: legacyOwner() as any, activate: async () => {} });
    expect(env.newSecretKey()).toMatch(/^[0-9a-f]{64}$/);
    expect(env.newSessionId()).toMatch(/^[0-9a-f]{32}$/);
    expect(Math.abs(env.now() - Date.now())).toBeLessThan(5_000);
  });
});
