vi.mock("react-native-keychain", () => ({
  getGenericPassword: vi.fn(async () => false),
  setGenericPassword: vi.fn(async () => true),
  resetGenericPassword: vi.fn(async () => true),
  ACCESSIBLE: {WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly"},
}));
import { describe, it, expect, vi } from "vitest";


vi.mock("openpgp", () => ({
  default: { config: {}, createMessage: vi.fn(), encrypt: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn() },
  config: {},
  createMessage: vi.fn(),
  encrypt: vi.fn(),
  readMessage: vi.fn(),
  decrypt: vi.fn()
}));


(globalThis as any).__DEV__ = false;
import {
  encryptVaultPayload,
  loadFromIpfs,
  type PasswordPayload } from
"./ipfsSync";
import {
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2,
  createEmptyVault,
  createEntry,
  parseVault,
  type Vault,
  type EncryptedVault } from
"@vaultkeepr/core";
import { hexToBytes } from "@noble/hashes/utils.js";


vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromStorage: vi.fn()
}));

import { fetchFromStorage } from "@vaultkeepr/ipfs";

// The tests supply the derivation explicitly: core refuses to derive without a provider.
const jsDerive = async (pw: string, _sig: string, salt: Uint8Array) =>
deriveKeyFromPasswordArgon2(pw, salt);

describe("IPFS vault sync encryption", () => {
  it("refuses sync derivation without an explicit deriveKeyFn", async () => {
    await expect((encryptVaultPayload as any)(createEmptyVault(), "pw")).rejects.toThrow(/explicit deriveKeyFn/);
    await expect((loadFromIpfs as any)("cid", "pw", "")).rejects.toThrow(/explicit deriveKeyFn/);
  });

  describe("encryptVaultPayload roundtrip (without IPFS)", () => {
    it("produces a valid PasswordPayload JSON", async () => {
      const vault: Vault = {
        ...createEmptyVault(),
        entries: [
        createEntry({
          url: "https://example.com",
          username: "user@test.com",
          password: "s3cretP@ss"
        })]

      };

      const payloadStr = await encryptVaultPayload(vault, "masterPassword123", undefined, jsDerive);
      const payload: PasswordPayload = JSON.parse(payloadStr);

      expect(payload.ciphertext).toBeDefined();
      expect(payload.nonce).toBeDefined();
      expect(payload.salt).toBeDefined();
      expect(payload.commitment).toBeDefined();
      expect(payload.version).toBe(4);
      expect(typeof payload.updatedAt).toBe("number");
    }, 120000);

    it("decrypts with correct password", async () => {
      const vault: Vault = {
        ...createEmptyVault(),
        entries: [
        createEntry({
          url: "https://example.com",
          username: "user@test.com",
          password: "s3cretP@ss"
        })]

      };

      const password = "masterP@ssword!";
      const payloadStr = await encryptVaultPayload(vault, password, undefined, jsDerive);
      const payload: PasswordPayload = JSON.parse(payloadStr);


      const salt = hexToBytes(payload.salt);
      const key = await deriveKeyFromPasswordArgon2(password, salt);

      const encrypted: EncryptedVault = {
        ciphertext: payload.ciphertext,
        nonce: payload.nonce,
        commitment: payload.commitment,
        version: payload.commitment ? 2 : 1
      };

      const { decryptVault } = await import("@vaultkeepr/core");
      const decrypted = decryptVault(encrypted, key);
      const parsed = parseVault(decrypted as string);

      expect(parsed.entries.length).toBe(1);
      expect(parsed.entries[0].password).toBe("s3cretP@ss");
      expect(parsed.entries[0].username).toBe("user@test.com");
    }, 120000);

    it("wrong password fails to decrypt", async () => {
      const vault: Vault = {
        ...createEmptyVault(),
        entries: []
      };

      const payloadStr = await encryptVaultPayload(vault, "correct-password", undefined, jsDerive);
      const payload: PasswordPayload = JSON.parse(payloadStr);

      const wrongSalt = generateSaltArgon2();
      const wrongKey = await deriveKeyFromPasswordArgon2("wrong-password", wrongSalt);

      const encrypted: EncryptedVault = {
        ciphertext: payload.ciphertext,
        nonce: payload.nonce,
        commitment: payload.commitment,
        version: payload.commitment ? 2 : 1
      };

      const { decryptVault } = await import("@vaultkeepr/core");
      expect(() => decryptVault(encrypted, wrongKey)).toThrow();
    }, 120000);
  });

  describe("loadFromIpfs (mocked IPFS)", () => {
    it("decrypts vault from IPFS payload", async () => {
      const vault: Vault = {
        ...createEmptyVault(),
        entries: [
        createEntry({
          url: "https://github.com",
          username: "dev@example.com",
          password: "gitP@ss2024"
        })],

        folders: ["dev"]
      };

      const password = "loadFromIpfs-test!";
      const payloadStr = await encryptVaultPayload(vault, password, undefined, jsDerive);
      const payload: PasswordPayload = JSON.parse(payloadStr);


      vi.mocked(fetchFromStorage).mockResolvedValueOnce(payloadStr);

      const loaded = await loadFromIpfs("test-cid", password, "", undefined, jsDerive);

      expect(loaded.entries.length).toBe(1);
      expect(loaded.entries[0].password).toBe("gitP@ss2024");
      expect(loaded.folders).toEqual(["dev"]);
    }, 120000);

    it("wrong password throws 'Mot de passe incorrect'", async () => {
      const vault: Vault = {
        ...createEmptyVault(),
        entries: []
      };

      const payloadStr = await encryptVaultPayload(vault, "correct-password", undefined, jsDerive);
      vi.mocked(fetchFromStorage).mockResolvedValueOnce(payloadStr);

      await expect(
        loadFromIpfs("test-cid", "wrong-password", "", undefined, jsDerive)
      ).rejects.toThrow(/[Mm]ot de passe incorrect/);
    }, 120000);

    it("invalid payload format throws", async () => {
      vi.mocked(fetchFromStorage).mockResolvedValueOnce('{"invalid": "format"}');

      await expect(
        loadFromIpfs("test-cid", "password", "", undefined, jsDerive)
      ).rejects.toThrow();
    }, 120000);
  });

  describe("Plaintext leak prevention", () => {
    it("encrypted payload does not contain vault passwords in cleartext", async () => {
      const sensitivePassword = "SuperSecret123!@#";
      const vault: Vault = {
        ...createEmptyVault(),
        entries: [
        createEntry({
          url: "https://bank.example.com",
          username: "john@bank.com",
          password: sensitivePassword,
          notes: "Account number: 123456789"
        })]

      };

      const payloadStr = await encryptVaultPayload(vault, "master", undefined, jsDerive);


      expect(payloadStr).not.toContain(sensitivePassword);
      expect(payloadStr).not.toContain("SuperSecret123!@#");
      expect(payloadStr).not.toContain("123456789");
      expect(payloadStr).not.toContain("john@bank.com");


      const payload = JSON.parse(payloadStr);
      expect(payload.ciphertext).toBeDefined();
      expect(payload.nonce).toBeDefined();
      expect(payload.salt).toBeDefined();
    }, 120000);

    it("encrypted payload does not contain vault username in cleartext", async () => {
      const vault: Vault = {
        ...createEmptyVault(),
        entries: [
        createEntry({
          url: "https://email.example.com",
          username: "private@email.com",
          password: "emailPass"
        })]

      };

      const payloadStr = await encryptVaultPayload(vault, "master", undefined, jsDerive);
      expect(payloadStr).not.toContain("private@email.com");
    }, 120000);
  });







  describe("encryptVaultPayload — P2-5 updatedAt timing", () => {
    it("sets updatedAt close to Date.now() at the time of the call", async () => {
      const vault: Vault = createEmptyVault();
      const before = Date.now();
      const payloadStr = await encryptVaultPayload(vault, "any-password", undefined, jsDerive);
      const after = Date.now();
      const payload: PasswordPayload = JSON.parse(payloadStr);



      expect(typeof payload.updatedAt).toBe("number");
      expect(payload.updatedAt).toBeGreaterThanOrEqual(before);
      expect(payload.updatedAt).toBeLessThanOrEqual(after + 100);
    }, 120000);

    it("uses a per-call fresh timestamp (no caching between calls)", async () => {
      const vault: Vault = createEmptyVault();
      const p1 = JSON.parse(await encryptVaultPayload(vault, "pwd1", undefined, jsDerive));

      await new Promise((r) => setTimeout(r, 10));
      const p2 = JSON.parse(await encryptVaultPayload(vault, "pwd2", undefined, jsDerive));


      expect(p2.updatedAt).toBeGreaterThanOrEqual(p1.updatedAt!);
    }, 120000);

    it("updatedAt is consistent with version=4 (mobile uses V4)", async () => {
      const vault: Vault = createEmptyVault();
      const payloadStr = await encryptVaultPayload(vault, "pwd", undefined, jsDerive);
      const payload: PasswordPayload = JSON.parse(payloadStr);
      expect(payload.version).toBe(4);
      expect(payload.updatedAt).toBeGreaterThan(0);
    }, 120000);
  });
});