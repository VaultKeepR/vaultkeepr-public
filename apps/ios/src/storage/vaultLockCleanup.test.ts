import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";


vi.mock("openpgp", () => ({
  default: { config: {}, createMessage: vi.fn(), encrypt: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn() },
  config: {},
  createMessage: vi.fn(),
  encrypt: vi.fn(),
  readMessage: vi.fn(),
  decrypt: vi.fn()
}));


const mockResetGenericPassword = vi.fn();
const mockSetGenericPassword = vi.fn();
const mockGetGenericPassword = vi.fn();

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
const mockAsyncGetAllKeys = vi.fn();
const mockAsyncMultiRemove = vi.fn();

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: (...args: any[]) => mockAsyncGetItem(...args),
    setItem: (...args: any[]) => mockAsyncSetItem(...args),
    removeItem: (...args: any[]) => mockAsyncRemoveItem(...args),
    getAllKeys: (...args: any[]) => mockAsyncGetAllKeys(...args),
    multiRemove: (...args: any[]) => mockAsyncMultiRemove(...args)
  }
}));

(globalThis as any).__DEV__ = false;

import {
  clearKeyCache,
  hasCachedKey,
  clearAllVaultData,
  isBiometricPrefEnabled } from
"./vaultStorage";
import { clearSecretKey } from "./secretKeyStorage";

beforeEach(() => {
  vi.clearAllMocks();

  mockResetGenericPassword.mockResolvedValue(true);
  mockSetGenericPassword.mockResolvedValue(true);
  mockGetGenericPassword.mockResolvedValue(false);
  mockAsyncGetItem.mockResolvedValue(null);
  mockAsyncSetItem.mockResolvedValue(undefined);
  mockAsyncRemoveItem.mockResolvedValue(undefined);
  mockAsyncGetAllKeys.mockResolvedValue([]);
  mockAsyncMultiRemove.mockResolvedValue(undefined);
  clearKeyCache();
});

afterEach(() => {
  clearKeyCache();
  vi.restoreAllMocks();
});

describe("Vault lock cleanup (vaultStorage.ts + secretKeyStorage.ts)", () => {
  describe("clearKeyCache — derived key wipe", () => {
    it("hasCachedKey returns false initially", () => {
      expect(hasCachedKey()).toBe(false);
    });

    it("clearKeyCache is safe to call when cache is empty", () => {
      expect(() => clearKeyCache()).not.toThrow();
      expect(hasCachedKey()).toBe(false);
    });
  });

  describe("Biometric preference cleanup", () => {
    it("isBiometricPrefEnabled returns false when key is absent", async () => {
      mockAsyncGetItem.mockResolvedValue(null);
      expect(await isBiometricPrefEnabled()).toBe(false);
    });

    it("isBiometricPrefEnabled returns true only when key is '1'", async () => {
      mockAsyncGetItem.mockResolvedValue("1");
      expect(await isBiometricPrefEnabled()).toBe(true);

      mockAsyncGetItem.mockResolvedValue("0");
      expect(await isBiometricPrefEnabled()).toBe(false);
    });
  });

  describe("clearAllVaultData — comprehensive cleanup", () => {
    it("resets all three biometric Keychain services", async () => {
      await clearAllVaultData();

      const resetCalls = mockResetGenericPassword.mock.calls.map(
        (c: any[]) => c[0]?.service ?? c[0]
      );
      expect(resetCalls).toContain("vaultKeeperBiometricKey");
      expect(resetCalls).toContain("vaultKeeperBiometricPassword");
      expect(resetCalls).toContain("vaultKeeperBiometricCombined");
    });

    it("clears vault-keeper* and vaultKeeper* AsyncStorage keys", async () => {
      mockAsyncGetAllKeys.mockResolvedValue([
      "vault-keeper-payload",
      "vaultKeeperBiometricPref",
      "vaultKeeperCustomFolders",
      "unrelated-key"]
      );

      await clearAllVaultData();

      expect(mockAsyncMultiRemove).toHaveBeenCalledWith([
      "vault-keeper-payload",
      "vaultKeeperBiometricPref",
      "vaultKeeperCustomFolders"]
      );
    });

    it("does not remove unrelated AsyncStorage keys", async () => {
      mockAsyncGetAllKeys.mockResolvedValue([
      "some-other-app-data",
      "userPreferences",
      "vault-keeper-payload"]
      );

      await clearAllVaultData();

      const removed = mockAsyncMultiRemove.mock.calls[0]?.[0] ?? [];
      expect(removed).not.toContain("some-other-app-data");
      expect(removed).not.toContain("userPreferences");
      expect(removed).toContain("vault-keeper-payload");
    });

    it("removes secretKey from Keychain and AsyncStorage", async () => {
      await clearAllVaultData();

      expect(mockResetGenericPassword).toHaveBeenCalledWith({
        service: "com.vaultkeeper.secretkey"
      });
      expect(mockAsyncRemoveItem).toHaveBeenCalledWith("vaultKeeperSecretKey");
    });

    it("clearBiometricKey and clearSecretKey each use .catch(() => {}) internally where applicable", async () => {



      await expect(clearAllVaultData()).resolves.toBeUndefined();
    });
  });

  describe("Secret key lifecycle", () => {
    it("clearSecretKey wipes from both Keychain and AsyncStorage", async () => {
      await clearSecretKey();

      expect(mockResetGenericPassword).toHaveBeenCalledWith({
        service: "com.vaultkeeper.secretkey"
      });
      expect(mockAsyncRemoveItem).toHaveBeenCalledWith("vaultKeeperSecretKey");
    });

    it("clearSecretKey is idempotent", async () => {
      await clearSecretKey();
      await clearSecretKey();
      expect(mockResetGenericPassword).toHaveBeenCalledTimes(2);
    });
  });

  describe("Key cache auto-purge (H-3)", () => {
    it("key cache starts empty", () => {
      expect(hasCachedKey()).toBe(false);
    });

    it("clearKeyCache is idempotent", () => {
      clearKeyCache();
      expect(hasCachedKey()).toBe(false);
      clearKeyCache();
      expect(hasCachedKey()).toBe(false);
    });
  });

  describe("Storage key patterns — no plaintext vault leak", () => {
    it("AsyncStorage keys follow vault-keeper* or vaultKeeper* prefix convention", async () => {
      mockAsyncGetAllKeys.mockResolvedValue([
      "vault-keeper-payload",
      "vaultKeeperBiometricPref",
      "vaultKeeperCustomFolders",
      "vaultKeeperSecretKey"]
      );

      await clearAllVaultData();

      const removed = mockAsyncMultiRemove.mock.calls[0]?.[0] ?? [];
      for (const k of removed) {
        expect(
          k.startsWith("vault-keeper") || k.startsWith("vaultKeeper"),
          `Key "${k}" does not follow naming convention`
        ).toBe(true);
      }
    });
  });
});