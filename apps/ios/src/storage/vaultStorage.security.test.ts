import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";


vi.mock("react-native-keychain", () => ({
  default: {
    ACCESS_CONTROL: { BIOMETRY_CURRENT_SET: "BiometryCurrentSet" },
    ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: "WhenPasscodeSetThisDeviceOnly" },
    setGenericPassword: vi.fn().mockResolvedValue(true),
    getGenericPassword: vi.fn().mockResolvedValue(false),
    resetGenericPassword: vi.fn().mockResolvedValue(true)
  },
  ACCESS_CONTROL: { BIOMETRY_CURRENT_SET: "BiometryCurrentSet" },
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: "WhenPasscodeSetThisDeviceOnly" },
  setGenericPassword: vi.fn().mockResolvedValue(true),
  getGenericPassword: vi.fn().mockResolvedValue(false),
  resetGenericPassword: vi.fn().mockResolvedValue(true)
}));


const mockStore: Record<string, string> = {};
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn((key: string) => Promise.resolve(mockStore[key] ?? null)),
    setItem: vi.fn((key: string, value: string) => {mockStore[key] = value;return Promise.resolve();}),
    removeItem: vi.fn((key: string) => {delete mockStore[key];return Promise.resolve();}),
    getAllKeys: vi.fn(() => Promise.resolve(Object.keys(mockStore))),
    multiRemove: vi.fn((keys: string[]) => {keys.forEach((k) => delete mockStore[k]);return Promise.resolve();})
  }
}));


vi.mock("openpgp", () => ({
  default: { config: {} },
  config: {}
}));


const mockEncryptVault = vi.fn();
const mockDecryptVault = vi.fn();
const mockDeriveKey = vi.fn();
const derive = (password: string, salt: Uint8Array) => mockDeriveKey(password, salt);
const mockGenerateSalt = vi.fn();
const mockParseVault = vi.fn();
const mockSerializeVault = vi.fn();
const mockCreateEmptyVault = vi.fn();

vi.mock("@vaultkeepr/core", () => ({
  encryptVault: (...args: any[]) => mockEncryptVault(...args),
  decryptVault: (...args: any[]) => mockDecryptVault(...args),
  deriveKeyFromPasswordArgon2: (...args: any[]) => mockDeriveKey(...args),
  generateSaltArgon2: (...args: any[]) => mockGenerateSalt(...args),
  parseVault: (...args: any[]) => mockParseVault(...args),
  serializeVault: (...args: any[]) => mockSerializeVault(...args),
  createEmptyVault: (...args: any[]) => mockCreateEmptyVault(...args),
  // Envelope read path: these tests exercise the Argon2id payload shape, so the
  // envelope branch must stay off, and a hybrid save must not happen in-process.
  payloadUsesEnvelope: () => false,
  openVaultPayloadOnMobile: () => {
    throw new Error("unexpected envelope read in an Argon2id payload test");
  },
  openVaultPayloadMasterKey: () => {
    throw new Error("unexpected envelope read in an Argon2id payload test");
  },
  resealVaultPayloadForMobile: () => {
    throw new Error("unexpected envelope save in an Argon2id payload test");
  },
  // A brand new vault is created through this single entry point. These tests
  // cover the Argon2id payload shape, so it must seal exactly like the previous
  // inline encryption: with the password key, no envelope, version 2.
  createVaultPayloadForMobile: (vaultJson: string, key: Uint8Array) => {
    const encrypted = mockEncryptVault(vaultJson, key, {
      wipeKeyAfterUse: false
    });
    return {
      construction: "password-key",
      masterKey: key,
      payload: {
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        commitment: encrypted.commitment,
        version: 2
      }
    };
  }
}));

import {
  clearKeyCache,
  hasCachedKey,
  saveVault,
  loadVault,
  loadVaultWithKey,
  StoredPayload } from
"../storage/vaultStorage";

describe("Vault storage security (vaultStorage.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
    clearKeyCache();
    mockGenerateSalt.mockReturnValue(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]));
  });

  describe("Key cache security", () => {
    it("hasCachedKey returns false initially", () => {
      expect(hasCachedKey()).toBe(false);
    });

    it("clearKeyCache wipes the cached key", async () => {

      mockDeriveKey.mockResolvedValue(new Uint8Array(32));
      mockEncryptVault.mockReturnValue({
        ciphertext: "abc", nonce: "def", commitment: "ghi", version: 3
      });
      mockSerializeVault.mockReturnValue("{}");

      await saveVault({ version: 1, entries: [], folders: [] } as any, "password", derive);


      expect(hasCachedKey()).toBe(true);


      clearKeyCache();


      expect(hasCachedKey()).toBe(false);
    });

    it("clearKeyCache fills key buffer with zeros before nulling", async () => {
      const keyBuffer = new Uint8Array([10, 20, 30, 40]);
      mockDeriveKey.mockResolvedValue(keyBuffer);
      mockEncryptVault.mockReturnValue({
        ciphertext: "abc", nonce: "def", commitment: "ghi", version: 3
      });
      mockSerializeVault.mockReturnValue("{}");

      await saveVault({ version: 1, entries: [], folders: [] } as any, "password", derive);


      expect(keyBuffer[0]).toBe(10);

      clearKeyCache();


      expect(keyBuffer.every((b) => b === 0)).toBe(true);
    });
  });

  describe("Salt reuse (key consistency)", () => {
    it("saveVault reuses existing salt from stored payload", async () => {
      const existingSalt = "aabbccdd";
      mockStore["vault-keeper-payload"] = JSON.stringify({
        ciphertext: "old", nonce: "old", saltHex: existingSalt, version: 2
      });

      mockDeriveKey.mockResolvedValue(new Uint8Array(32));
      mockEncryptVault.mockReturnValue({
        ciphertext: "new", nonce: "new", commitment: "new", version: 3
      });
      mockSerializeVault.mockReturnValue("{}");

      await saveVault({ version: 1, entries: [], folders: [] } as any, "password", derive);


      const callArgs = mockDeriveKey.mock.calls[0];
      expect(callArgs[1]).toEqual(new Uint8Array([0xaa, 0xbb, 0xcc, 0xdd]));
    });

    it("saveVault generates fresh salt on first save (no existing payload)", async () => {

      mockDeriveKey.mockResolvedValue(new Uint8Array(32));
      mockEncryptVault.mockReturnValue({
        ciphertext: "new", nonce: "new", commitment: "new", version: 3
      });
      mockSerializeVault.mockReturnValue("{}");

      await saveVault({ version: 1, entries: [], folders: [] } as any, "password", derive);


      expect(mockGenerateSalt).toHaveBeenCalled();
    });
  });

  describe("Stored payload format", () => {
    it("saveVault stores correct payload structure", async () => {
      mockDeriveKey.mockResolvedValue(new Uint8Array(32));
      mockEncryptVault.mockReturnValue({
        ciphertext: "ct_data", nonce: "nonce_data", commitment: "commit_data", version: 3
      });
      mockSerializeVault.mockReturnValue('{"entries":[]}');

      await saveVault({ version: 1, entries: [], folders: [] } as any, "password", derive);

      const stored = JSON.parse(mockStore["vault-keeper-payload"]);
      expect(stored.ciphertext).toBe("ct_data");
      expect(stored.nonce).toBe("nonce_data");
      expect(stored.saltHex).toBeDefined();
      expect(stored.commitment).toBe("commit_data");
      expect(stored.version).toBe(2);
    });

    it("loadVault rejects payload without ciphertext", async () => {
      mockStore["vault-keeper-payload"] = JSON.stringify({
        nonce: "abc", saltHex: "def"
      });

      await expect(loadVault("password", derive)).rejects.toThrow("Invalid vault format");
    });

    it("loadVault rejects payload without nonce", async () => {
      mockStore["vault-keeper-payload"] = JSON.stringify({
        ciphertext: "abc", saltHex: "def"
      });

      await expect(loadVault("password", derive)).rejects.toThrow("Invalid vault format");
    });

    it("loadVault rejects payload without saltHex", async () => {
      mockStore["vault-keeper-payload"] = JSON.stringify({
        ciphertext: "abc", nonce: "def"
      });

      await expect(loadVault("password", derive)).rejects.toThrow("Invalid vault format");
    });
  });

  describe("Plaintext leak prevention", () => {
    it("stored payload does not contain master password", async () => {
      const masterPassword = "SuperSecret123!@#";
      mockDeriveKey.mockResolvedValue(new Uint8Array(32));
      mockEncryptVault.mockReturnValue({
        ciphertext: "encrypted_data", nonce: "nonce", commitment: "commit", version: 3
      });
      mockSerializeVault.mockReturnValue("{}");

      await saveVault({ version: 1, entries: [], folders: [] } as any, masterPassword, derive);

      const stored = mockStore["vault-keeper-payload"];
      expect(stored).not.toContain(masterPassword);
      expect(stored).not.toContain("SuperSecret");
    });

    it("stored payload does not contain vault entries in plaintext", async () => {
      const vault = {
        version: 1,
        entries: [
        { id: "1", url: "https://bank.com", username: "john@bank.com", password: "BankP@ss!" }],

        folders: []
      };
      mockDeriveKey.mockResolvedValue(new Uint8Array(32));
      mockEncryptVault.mockReturnValue({
        ciphertext: "encrypted", nonce: "nonce", commitment: "commit", version: 3
      });
      mockSerializeVault.mockReturnValue(JSON.stringify(vault));

      await saveVault(vault as any, "password", derive);

      const stored = mockStore["vault-keeper-payload"];
      expect(stored).not.toContain("BankP@ss!");
      expect(stored).not.toContain("john@bank.com");
      expect(stored).not.toContain("bank.com");
    });
  });

  describe("loadVaultWithKey", () => {
    it("decrypts vault with raw key (biometric path)", async () => {
      const rawKey = new Uint8Array(32);
      mockStore["vault-keeper-payload"] = JSON.stringify({
        ciphertext: "ct", nonce: "nc", saltHex: "aa", commitment: "cm", version: 2
      });
      mockDecryptVault.mockReturnValue('{"version":1,"entries":[],"folders":[]}');
      mockParseVault.mockReturnValue({ version: 1, entries: [], folders: [] });

      const vault = await loadVaultWithKey(rawKey);

      expect(mockDecryptVault).toHaveBeenCalled();
      expect(vault.entries).toEqual([]);
    });
  });
});