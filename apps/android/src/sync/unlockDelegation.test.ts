







import { describe, it, expect, vi, beforeEach } from "vitest";

(globalThis as any).__DEV__ = false;

const mockAsyncStore: Record<string, string> = {};

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn((key: string) => Promise.resolve(mockAsyncStore[key] ?? null)),
    setItem: vi.fn((key: string, value: string) => {mockAsyncStore[key] = value;return Promise.resolve();}),
    removeItem: vi.fn((key: string) => {delete mockAsyncStore[key];return Promise.resolve();})
  }
}));

vi.mock("react-native", () => ({
  Platform: { OS: "android", Version: "34" }
}));

import {
  getUnlockDelegationSignMessage,
  getStoredUnlockDelegation,
  setStoredUnlockDelegation,
  clearStoredUnlockDelegation,
  getUnlockDelegationHours,
  setUnlockDelegationHours,
  getDeviceId,
  __resetDeviceIdForTests,
  DEFAULT_UNLOCK_DELEGATION_HOURS,
  UNLOCK_DELEGATION_OPTIONS } from
"../sync/unlockDelegation";

describe("Android unlockDelegation module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockAsyncStore).forEach((k) => delete mockAsyncStore[k]);
    __resetDeviceIdForTests();
  });

  describe("Sign message format", () => {
    it("includes PREFIX, deviceId, and expiryTimestamp", () => {
      const msg = getUnlockDelegationSignMessage("uuid-abc", 1700000000);
      expect(msg).toContain("uuid-abc");
      expect(msg).toContain("1700000000");
      expect(msg).toContain("VaultKeepR");
    });

    it("is deterministic", () => {
      expect(getUnlockDelegationSignMessage("x", 1)).toBe(getUnlockDelegationSignMessage("x", 1));
    });
  });

  describe("Delegation storage", () => {
    it("stores and retrieves delegation", async () => {
      const d = { signature: "sig", deviceId: "uuid", expiryTimestamp: Math.floor(Date.now() / 1000) + 86400 };
      await setStoredUnlockDelegation("0xABC", d);
      const result = await getStoredUnlockDelegation("0xABC");
      expect(result).not.toBeNull();
      expect(result?.signature).toBe("sig");
    });

    it("returns null when nothing stored", async () => {
      expect(await getStoredUnlockDelegation("0xABC")).toBeNull();
    });

    it("returns null when expired", async () => {
      const d = { signature: "sig", deviceId: "uuid", expiryTimestamp: Math.floor(Date.now() / 1000) - 3600 };
      await setStoredUnlockDelegation("0xABC", d);
      expect(await getStoredUnlockDelegation("0xABC")).toBeNull();
    });

    it("returns null when address is empty", async () => {
      expect(await getStoredUnlockDelegation("")).toBeNull();
    });

    it("returns null when fields missing", async () => {
      await setStoredUnlockDelegation("0xABC", { signature: "sig" } as any);
      expect(await getStoredUnlockDelegation("0xABC")).toBeNull();
    });

    it("clear removes delegation", async () => {
      const d = { signature: "sig", deviceId: "uuid", expiryTimestamp: Math.floor(Date.now() / 1000) + 86400 };
      await setStoredUnlockDelegation("0xABC", d);
      await clearStoredUnlockDelegation("0xABC");
      expect(await getStoredUnlockDelegation("0xABC")).toBeNull();
    });
  });

  describe("Device ID generation (P1-5 regression guard)", () => {
    it("generates UUID v4 format", async () => {
      const id = await getDeviceId();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    });

    it("persists and reuses device ID", async () => {
      const a = await getDeviceId();
      __resetDeviceIdForTests();
      const b = await getDeviceId();
      expect(a).toBe(b);
    });

    it("is not equal to Platform-based string (P1-5 regression)", async () => {
      const id = await getDeviceId();
      expect(id).not.toBe("android-34");
    });
  });

  describe("Hours configuration", () => {
    it("default is 168", () => {
      expect(DEFAULT_UNLOCK_DELEGATION_HOURS).toBe(168);
    });

    it("options are 24, 168, 336, 720", () => {
      expect(UNLOCK_DELEGATION_OPTIONS.map((o) => o.value)).toEqual([24, 168, 336, 720]);
    });
  });
});