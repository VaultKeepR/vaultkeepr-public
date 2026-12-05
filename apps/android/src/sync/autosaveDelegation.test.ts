





import { describe, it, expect, vi, beforeEach } from "vitest";

(globalThis as any).__DEV__ = false;

const mockStore: Record<string, string> = {};

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn((key: string) => Promise.resolve(mockStore[key] ?? null)),
    setItem: vi.fn((key: string, value: string) => {mockStore[key] = value;return Promise.resolve();}),
    removeItem: vi.fn((key: string) => {delete mockStore[key];return Promise.resolve();})
  }
}));

vi.mock("@vaultkeepr/wallet-messages", () => ({
  formatAutosaveDelegationMessage: (sessionId: string, expiry: number) =>
  `Autosave delegation\n${sessionId}\n${expiry}`
}));

import {
  getStoredAutosaveDelegation,
  setStoredAutosaveDelegation,
  clearStoredAutosaveDelegation,
  getAutosaveDelegationSignMessage,
  DELEGATION_HOURS } from
"../sync/autosaveDelegation";

describe("Android autosaveDelegation module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  });

  describe("Sign message format", () => {
    it("includes sessionId and expiryTimestamp", () => {
      const msg = getAutosaveDelegationSignMessage("session-1", 1700000000);
      expect(msg).toContain("session-1");
      expect(msg).toContain("1700000000");
    });
  });

  describe("Delegation storage", () => {
    it("stores and retrieves delegation per address", async () => {
      const d = { signature: "sig", sessionId: "s1", expiryTimestamp: Math.floor(Date.now() / 1000) + 86400, address: "0xABC" };
      await setStoredAutosaveDelegation("0xABC", d);
      const result = await getStoredAutosaveDelegation("0xABC");
      expect(result).not.toBeNull();
      expect(result?.signature).toBe("sig");
    });

    it("returns null when nothing stored", async () => {
      expect(await getStoredAutosaveDelegation("0xABC")).toBeNull();
    });

    it("returns null when expired", async () => {
      const d = { signature: "sig", sessionId: "s1", expiryTimestamp: Math.floor(Date.now() / 1000) - 3600, address: "0xABC" };
      await setStoredAutosaveDelegation("0xABC", d);
      expect(await getStoredAutosaveDelegation("0xABC")).toBeNull();
    });

    it("returns null when missing fields", async () => {
      await setStoredAutosaveDelegation("0xABC", { signature: "sig" } as any);
      expect(await getStoredAutosaveDelegation("0xABC")).toBeNull();
    });

    it("enforces address match (case-insensitive)", async () => {
      const d = { signature: "sig", sessionId: "s1", expiryTimestamp: Math.floor(Date.now() / 1000) + 86400, address: "0xABC" };
      await setStoredAutosaveDelegation("0xABC", d);
      expect(await getStoredAutosaveDelegation("0xabc")).not.toBeNull();
      expect(await getStoredAutosaveDelegation("0xDEF")).toBeNull();
    });

    it("isolates delegations per address", async () => {
      const d1 = { signature: "sig1", sessionId: "s1", expiryTimestamp: Math.floor(Date.now() / 1000) + 86400, address: "0xAAA" };
      const d2 = { signature: "sig2", sessionId: "s2", expiryTimestamp: Math.floor(Date.now() / 1000) + 86400, address: "0xBBB" };
      await setStoredAutosaveDelegation("0xAAA", d1);
      await setStoredAutosaveDelegation("0xBBB", d2);
      expect((await getStoredAutosaveDelegation("0xAAA"))?.signature).toBe("sig1");
      expect((await getStoredAutosaveDelegation("0xBBB"))?.signature).toBe("sig2");
    });

    it("clear removes only the specified address delegation", async () => {
      const d1 = { signature: "sig1", sessionId: "s1", expiryTimestamp: Math.floor(Date.now() / 1000) + 86400, address: "0xAAA" };
      const d2 = { signature: "sig2", sessionId: "s2", expiryTimestamp: Math.floor(Date.now() / 1000) + 86400, address: "0xBBB" };
      await setStoredAutosaveDelegation("0xAAA", d1);
      await setStoredAutosaveDelegation("0xBBB", d2);
      await clearStoredAutosaveDelegation("0xAAA");
      expect(await getStoredAutosaveDelegation("0xAAA")).toBeNull();
      expect(await getStoredAutosaveDelegation("0xBBB")).not.toBeNull();
    });
  });

  describe("Delegation constants", () => {
    it("DELEGATION_HOURS is 168 (7 days)", () => {
      expect(DELEGATION_HOURS).toBe(168);
    });
  });
});