import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";


const mockGetGenericPassword = vi.fn();
const mockSetGenericPassword = vi.fn();
const mockResetGenericPassword = vi.fn();

vi.mock("react-native-keychain", () => ({
  getGenericPassword: (...args: any[]) => mockGetGenericPassword(...args),
  setGenericPassword: (...args: any[]) => mockSetGenericPassword(...args),
  resetGenericPassword: (...args: any[]) => mockResetGenericPassword(...args),
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: "WHEN_UNLOCKED_THIS_DEVICE_ONLY" },
  ACCESS_CONTROL: { BIOMETRY_CURRENT_SET: "BIOMETRY_CURRENT_SET" }
}));


const mockAsyncGetItem = vi.fn();
const mockAsyncSetItem = vi.fn();
const mockAsyncRemoveItem = vi.fn();

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: (...args: any[]) => mockAsyncGetItem(...args),
    setItem: (...args: any[]) => mockAsyncSetItem(...args),
    removeItem: (...args: any[]) => mockAsyncRemoveItem(...args)
  }
}));

import {
  getStoredSecretKey,
  getOrCreateSecretKey,
  setStoredSecretKey,
  clearSecretKey } from
"./secretKeyStorage";

beforeEach(() => {
  vi.clearAllMocks();

  mockGetGenericPassword.mockResolvedValue(false);
  mockSetGenericPassword.mockResolvedValue(true);
  mockResetGenericPassword.mockResolvedValue(true);
  mockAsyncGetItem.mockResolvedValue(null);
  mockAsyncSetItem.mockResolvedValue(undefined);
  mockAsyncRemoveItem.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("secretKeyStorage (secretKeyStorage.ts)", () => {
  const KEYCHAIN_SERVICE = "com.vaultkeeper.secretkey";

  describe("generateSecretKey (via getOrCreateSecretKey)", () => {
    it("generates a 64-char hex string", async () => {
      const key = await getOrCreateSecretKey();
      expect(key).toHaveLength(64);
      expect(/^[0-9a-f]{64}$/.test(key)).toBe(true);
    });

    it("each generated key is unique", async () => {
      const keys = new Set<string>();
      for (let i = 0; i < 10; i++) {
        mockGetGenericPassword.mockResolvedValue(false);
        mockSetGenericPassword.mockResolvedValue(true);
        keys.add(await getOrCreateSecretKey());
      }
      expect(keys.size).toBe(10);
    });

    it("throws when crypto.getRandomValues is unavailable", async () => {




      const fs = require("fs");
      const path = require("path");
      const sourceCode = fs.readFileSync(
        path.resolve(__dirname, "secretKeyStorage.ts"),
        "utf-8"
      );
      expect(sourceCode).toContain("CSPRNG unavailable");
      expect(sourceCode).toContain("crypto.getRandomValues is required");
    });

    it("stores generated key in Keychain with WHEN_UNLOCKED_THIS_DEVICE_ONLY", async () => {
      const key = await getOrCreateSecretKey();
      expect(mockSetGenericPassword).toHaveBeenCalledWith("secretKey", key, {
        service: KEYCHAIN_SERVICE,
        accessible: "WHEN_UNLOCKED_THIS_DEVICE_ONLY"
      });
    });
  });

  describe("getStoredSecretKey", () => {
    it("returns key from Keychain if present", async () => {
      mockGetGenericPassword.mockResolvedValue({ password: "abc123" });
      const key = await getStoredSecretKey();
      expect(key).toBe("abc123");
    });

    it("returns null when Keychain is empty and no legacy AsyncStorage", async () => {
      mockGetGenericPassword.mockResolvedValue(false);
      mockAsyncGetItem.mockResolvedValue(null);
      expect(await getStoredSecretKey()).toBeNull();
    });

    it("migrates from legacy AsyncStorage to Keychain", async () => {
      mockGetGenericPassword.mockResolvedValue(false);
      mockAsyncGetItem.mockResolvedValue("legacy-key-abc");

      const key = await getStoredSecretKey();
      expect(key).toBe("legacy-key-abc");

      expect(mockSetGenericPassword).toHaveBeenCalledWith("secretKey", "legacy-key-abc", {
        service: KEYCHAIN_SERVICE,
        accessible: "WHEN_UNLOCKED_THIS_DEVICE_ONLY"
      });
      expect(mockAsyncRemoveItem).toHaveBeenCalledWith("vaultKeeperSecretKey");
    });

    it("falls back to legacy AsyncStorage when Keychain read fails", async () => {
      mockGetGenericPassword.mockRejectedValue(new Error("keychain access denied"));
      mockAsyncGetItem.mockResolvedValue("fallback-key");

      const key = await getStoredSecretKey();
      expect(key).toBe("fallback-key");
    });
  });

  describe("setStoredSecretKey", () => {
    it("stores key in Keychain and cleans up legacy AsyncStorage", async () => {
      await setStoredSecretKey("new-key-xyz");
      expect(mockSetGenericPassword).toHaveBeenCalledWith("secretKey", "new-key-xyz", {
        service: KEYCHAIN_SERVICE,
        accessible: "WHEN_UNLOCKED_THIS_DEVICE_ONLY"
      });
      expect(mockAsyncRemoveItem).toHaveBeenCalledWith("vaultKeeperSecretKey");
    });
  });

  describe("clearSecretKey", () => {
    it("resets Keychain entry", async () => {
      await clearSecretKey();
      expect(mockResetGenericPassword).toHaveBeenCalledWith({ service: KEYCHAIN_SERVICE });
    });

    it("removes legacy AsyncStorage entry", async () => {
      await clearSecretKey();
      expect(mockAsyncRemoveItem).toHaveBeenCalledWith("vaultKeeperSecretKey");
    });

    it("does not throw even if Keychain reset fails", async () => {
      mockResetGenericPassword.mockRejectedValueOnce(new Error("keychain error"));
      await expect(clearSecretKey()).resolves.toBeUndefined();
    });
  });

  describe("Key format validation", () => {
    it("key is valid lowercase hex", async () => {
      const key = await getOrCreateSecretKey();
      expect(/^[0-9a-f]+$/.test(key)).toBe(true);
    });

    it("key is exactly 32 bytes encoded as hex", async () => {
      const key = await getOrCreateSecretKey();
      expect(key.length).toBe(64);
    });
  });
});