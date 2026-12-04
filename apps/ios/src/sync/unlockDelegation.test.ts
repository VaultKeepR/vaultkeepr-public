





import { describe, it, expect, vi, beforeEach } from "vitest";

(globalThis as any).__DEV__ = false;

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() }
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios", Version: "17.0" } }));

import {
  getUnlockDelegationSignMessage,
  getUnlockDelegationHours,
  setUnlockDelegationHours,
  getDeviceId,
  __resetDeviceIdForTests,
  DEFAULT_UNLOCK_DELEGATION_HOURS,
  UNLOCK_DELEGATION_OPTIONS } from
"../sync/unlockDelegation";

describe("IOS unlockDelegation module", () => {
  beforeEach(() => {vi.clearAllMocks();__resetDeviceIdForTests();});

  describe("Sign message format", () => {
    it("includes PREFIX, deviceId, and expiryTimestamp", () => {
      const msg = getUnlockDelegationSignMessage("uuid-abc", 1700000000);
      expect(msg).toContain("uuid-abc");
      expect(msg).toContain("1700000000");
      expect(msg).toContain("VaultKeepR");
    });
    it("is deterministic for same inputs", () => {
      expect(getUnlockDelegationSignMessage("x", 1)).toBe(getUnlockDelegationSignMessage("x", 1));
    });
    it("changes when deviceId or expiry changes", () => {
      const a = getUnlockDelegationSignMessage("uuid-1", 1700000000);
      const b = getUnlockDelegationSignMessage("uuid-2", 1700000000);
      const c = getUnlockDelegationSignMessage("uuid-1", 1800000000);
      expect(a).not.toBe(b);
      expect(a).not.toBe(c);
    });
    it("contains french prefix text", () => {
      expect(getUnlockDelegationSignMessage("u", 1)).toContain("déchiffrement délégué");
    });
  });

  describe("Delegation hours configuration", () => {
    it("DEFAULT_UNLOCK_DELEGATION_HOURS is 168", () => expect(DEFAULT_UNLOCK_DELEGATION_HOURS).toBe(168));
    it("UNLOCK_DELEGATION_OPTIONS has 4 options", () => expect(UNLOCK_DELEGATION_OPTIONS).toHaveLength(4));
    it("options are 24, 168, 336, 720", () => {
      expect(UNLOCK_DELEGATION_OPTIONS.map((o) => o.value)).toEqual([24, 168, 336, 720]);
    });
    it("default hours is 168", async () => expect(await getUnlockDelegationHours()).toBe(168));
    it("all options have required fields", () => {
      for (const o of UNLOCK_DELEGATION_OPTIONS) {
        expect(o).toHaveProperty("value");
        expect(o).toHaveProperty("labelKey");
      }
    });
  });

  describe("Device ID generation (P1-5 regression guard)", () => {
    it("generates UUID v4 format", async () => {
      expect(await getDeviceId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    });
    it("returns cached ID on repeated calls", async () => {
      const a = await getDeviceId();
      expect(await getDeviceId()).toBe(a);
    });
    it("is not Platform-dependent string (P1-5 regression)", async () => {
      const id = await getDeviceId();
      expect(id).not.toBe("ios-17.0");
      expect(id).not.toBe("ios-ios");
    });
    it("has RFC 4122 v4 version bits", async () => {
      const parts = (await getDeviceId()).split("-");
      expect(parts[2][0]).toBe("4");
      expect("89ab".includes(parts[3][0])).toBe(true);
    });
  });
});