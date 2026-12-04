import { describe, it, expect, vi, beforeEach } from "vitest";


(globalThis as any).__DEV__ = false;


const mockStore: Record<string, string> = {};
const keychainStore: Record<string, string> = {};
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn((key: string) => Promise.resolve(mockStore[key] ?? null)),
    setItem: vi.fn((key: string, value: string) => {mockStore[key] = value;return Promise.resolve();}),
    removeItem: vi.fn((key: string) => {delete mockStore[key];return Promise.resolve();})
  }
}));

vi.mock("react-native-keychain", () => {
  const keychain = {
    getGenericPassword: vi.fn((opts: { service: string }) =>
      Promise.resolve(
        keychainStore[opts.service] !== undefined
          ? { username: opts.service, password: keychainStore[opts.service] }
          : false
      )),
    setGenericPassword: vi.fn((username: string, password: string, opts: { service: string }) => {
      keychainStore[opts.service] = password;
      return Promise.resolve(true);
    }),
    resetGenericPassword: vi.fn((opts: { service: string }) => {
      delete keychainStore[opts.service];
      return Promise.resolve(true);
    }),
    ACCESSIBLE: { WHEN_UNLOCKED: "WHEN_UNLOCKED" }
  };
  return { ...keychain, default: keychain };
});


vi.mock("react-native", () => ({
  Platform: { OS: "ios", Version: "17.0" }
}));


vi.mock("openpgp", () => ({
  default: { config: {} },
  config: {}
}));


vi.mock("@vaultkeepr/wallet-messages", () => ({
  formatAutosaveDelegationMessage: (sessionId: string, expiry: number) =>
  `Autosave delegation\n${sessionId}\n${expiry}`
}));

import {
  getStoredUnlockDelegation,
  setStoredUnlockDelegation,
  clearStoredUnlockDelegation,
  getUnlockDelegationSignMessage,
  getUnlockDelegationHours,
  setUnlockDelegationHours,
  DEFAULT_UNLOCK_DELEGATION_HOURS,
  UNLOCK_DELEGATION_OPTIONS } from
"../sync/unlockDelegation";

import {
  getStoredAutosaveDelegation,
  setStoredAutosaveDelegation,
  clearStoredAutosaveDelegation,
  DELEGATION_HOURS } from
"../sync/autosaveDelegation";

describe("Unlock delegation security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
    Object.keys(keychainStore).forEach((k) => delete keychainStore[k]);
  });

  describe("Sign message format", () => {
    it("format includes PREFIX, deviceId, and expiryTimestamp", () => {
      const msg = getUnlockDelegationSignMessage("ios-17.0", 1700000000);
      expect(msg).toContain("ios-17.0");
      expect(msg).toContain("1700000000");
      expect(msg).toContain("déchiffrement délégué");
    });

    it("same inputs produce same message (deterministic)", () => {
      const msg1 = getUnlockDelegationSignMessage("ios-17.0", 1700000000);
      const msg2 = getUnlockDelegationSignMessage("ios-17.0", 1700000000);
      expect(msg1).toBe(msg2);
    });
  });

  describe("Delegation expiry enforcement", () => {
    it("expired delegation returns null", async () => {
      const expired = {
        signature: "sig",
        deviceId: "ios-17.0",
        expiryTimestamp: Math.floor(Date.now() / 1000) - 3600
      };
      keychainStore["vaultkeeper-unlock-delegation-0x123"] = JSON.stringify(expired);

      const result = await getStoredUnlockDelegation("0x123");
      expect(result).toBeNull();
    });

    it("valid delegation returns the delegation object", async () => {
      const valid = {
        signature: "sig",
        deviceId: "ios-17.0",
        expiryTimestamp: Math.floor(Date.now() / 1000) + 86400
      };
      keychainStore["vaultkeeper-unlock-delegation-0x123"] = JSON.stringify(valid);

      const result = await getStoredUnlockDelegation("0x123");
      expect(result).not.toBeNull();
      expect(result?.signature).toBe("sig");
    });

    it("delegation with missing signature returns null", async () => {
      const incomplete = {
        deviceId: "ios-17.0",
        expiryTimestamp: Math.floor(Date.now() / 1000) + 86400
      };
      keychainStore["vaultkeeper-unlock-delegation-0x123"] = JSON.stringify(incomplete);

      const result = await getStoredUnlockDelegation("0x123");
      expect(result).toBeNull();
    });

    it("delegation with missing expiryTimestamp returns null", async () => {
      const incomplete = {
        signature: "sig",
        deviceId: "ios-17.0"
      };
      keychainStore["vaultkeeper-unlock-delegation-0x123"] = JSON.stringify(incomplete);

      const result = await getStoredUnlockDelegation("0x123");
      expect(result).toBeNull();
    });
  });

  describe("Delegation hours configuration", () => {
    it("default is 168 hours (7 days)", () => {
      expect(DEFAULT_UNLOCK_DELEGATION_HOURS).toBe(168);
    });

    it("valid options are 24h, 7d, 14d, 30d", () => {
      const values = UNLOCK_DELEGATION_OPTIONS.map((o) => o.value);
      expect(values).toEqual([24, 168, 336, 720]);
    });

    it("getUnlockDelegationHours defaults to 168", async () => {
      const hours = await getUnlockDelegationHours();
      expect(hours).toBe(168);
    });

    it("setUnlockDelegationHours persists value", async () => {
      await setUnlockDelegationHours(24);
      const hours = await getUnlockDelegationHours();
      expect(hours).toBe(24);
    });
  });

  describe("Clear delegation", () => {
    it("clearStoredUnlockDelegation removes stored delegation", async () => {
      const valid = {
        signature: "sig",
        deviceId: "ios-17.0",
        expiryTimestamp: Math.floor(Date.now() / 1000) + 86400
      };
      keychainStore["vaultkeeper-unlock-delegation-0x123"] = JSON.stringify(valid);

      await clearStoredUnlockDelegation("0x123");
      const result = await getStoredUnlockDelegation("0x123");
      expect(result).toBeNull();
    });
  });
});

describe("Autosave delegation security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
    Object.keys(keychainStore).forEach((k) => delete keychainStore[k]);
  });

  describe("Delegation expiry enforcement", () => {
    it("expired autosave delegation returns null", async () => {
      const expired = {
        signature: "sig",
        sessionId: "session-1",
        expiryTimestamp: Math.floor(Date.now() / 1000) - 3600,
        address: "0xabc"
      };
      keychainStore["vaultkeeper-autosave-delegation-0xabc"] = JSON.stringify(expired);

      const result = await getStoredAutosaveDelegation("0xabc");
      expect(result).toBeNull();
    });

    it("valid autosave delegation returns the object", async () => {
      const valid = {
        signature: "sig",
        sessionId: "session-1",
        expiryTimestamp: Math.floor(Date.now() / 1000) + 86400,
        address: "0xabc"
      };
      keychainStore["vaultkeeper-autosave-delegation-0xabc"] = JSON.stringify(valid);

      const result = await getStoredAutosaveDelegation("0xabc");
      expect(result).not.toBeNull();
      expect(result?.sessionId).toBe("session-1");
    });

    it("autosave delegation with missing fields returns null", async () => {
      const incomplete = {
        signature: "sig"

      };
      keychainStore["vaultkeeper-autosave-delegation-0xabc"] = JSON.stringify(incomplete);

      const result = await getStoredAutosaveDelegation("0xabc");
      expect(result).toBeNull();
    });
  });

  describe("Address validation", () => {
    it("returns null when stored address doesn't match requested address", async () => {
      const delegation = {
        signature: "sig",
        sessionId: "session-1",
        expiryTimestamp: Math.floor(Date.now() / 1000) + 86400,
        address: "0xAAA"
      };
      keychainStore["vaultkeeper-autosave-delegation-0xaaa"] = JSON.stringify(delegation);

      const result = await getStoredAutosaveDelegation("0xBBB");
      expect(result).toBeNull();
    });

    it("returns delegation when addresses match (case-insensitive)", async () => {
      const delegation = {
        signature: "sig",
        sessionId: "session-1",
        expiryTimestamp: Math.floor(Date.now() / 1000) + 86400,
        address: "0xABC"
      };
      keychainStore["vaultkeeper-autosave-delegation-0xabc"] = JSON.stringify(delegation);

      const result = await getStoredAutosaveDelegation("0xabc");
      expect(result).not.toBeNull();
    });
  });

  describe("Storage key normalization", () => {
    it("storage key is lowercase address-prefixed", async () => {
      const delegation = {
        signature: "sig",
        sessionId: "s1",
        expiryTimestamp: Math.floor(Date.now() / 1000) + 86400,
        address: "0xABC"
      };

      await setStoredAutosaveDelegation("0xABC", delegation);


      expect(keychainStore["vaultkeeper-autosave-delegation-0xabc"]).toBeDefined();
    });
  });

  describe("Delegation lifetime", () => {
    it("DELEGATION_HOURS is 168 (7 days)", () => {
      expect(DELEGATION_HOURS).toBe(168);
    });
  });

  describe("Clear autosave delegation", () => {
    it("clearStoredAutosaveDelegation removes stored delegation", async () => {
      const valid = {
        signature: "sig",
        sessionId: "s1",
        expiryTimestamp: Math.floor(Date.now() / 1000) + 86400,
        address: "0xabc"
      };
      keychainStore["vaultkeeper-autosave-delegation-0xabc"] = JSON.stringify(valid);

      await clearStoredAutosaveDelegation("0xabc");
      const result = await getStoredAutosaveDelegation("0xabc");
      expect(result).toBeNull();
    });
  });
});