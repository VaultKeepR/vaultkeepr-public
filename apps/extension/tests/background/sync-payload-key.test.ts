import { describe, it, expect, vi } from "vitest";

// Contract for the IPFS sync file: the key is the stored secret key when there is one, otherwise the
// password. This is the same rule as the identity (getSyncHiddenWallet) and the iOS/Android apps.

vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromIpfs: vi.fn(),
  setIpfsGateways: vi.fn()
}));
vi.mock("@vaultkeepr/sync", () => ({
  toVault: vi.fn(),
  detectPayloadFormat: vi.fn(),
  importBinary: vi.fn(),
  migrateLegacyPayload: vi.fn()
}));
vi.mock("@vaultkeepr/wallet-messages", () => ({
  formatAutosaveDelegationMessage: vi.fn()
}));
vi.mock("@automerge/automerge", () => ({
  initAutomergeAsync: vi.fn()
}));

import { deriveSyncPayloadKey } from "../../background-src/vault-sync.js";
import {
  createEmptyVault,
  createEntry,
  decryptVault,
  deriveKeyFromPasswordArgon2,
  encryptVault,
  generateSaltArgon2,
  parseVault,
  serializeVault,
  type Vault } from
"@vaultkeepr/core";

const SECRET_KEY = "vk-test-secret-key-0123456789abcdef";
const PASSWORD = "master-password-42";

describe("deriveSyncPayloadKey (extension sync file key)", () => {
  it("uses the stored secret key when one exists, even if a password is also cached", async () => {
    const salt = generateSaltArgon2();
    const key = await deriveSyncPayloadKey(SECRET_KEY, PASSWORD, salt);

    expect(key).toEqual(deriveKeyFromPasswordArgon2(SECRET_KEY, salt));
    expect(key).not.toEqual(deriveKeyFromPasswordArgon2(PASSWORD, salt));
  }, 120000);

  it("falls back to the password when no secret key is stored", async () => {
    const salt = generateSaltArgon2();
    const key = await deriveSyncPayloadKey(null, PASSWORD, salt);

    expect(key).toEqual(deriveKeyFromPasswordArgon2(PASSWORD, salt));
  }, 120000);

  it("a file written with the secret-key rule is readable by a device that only has the secret key", async () => {
    const vault: Vault = {
      ...createEmptyVault(),
      entries: [
      createEntry({ url: "https://example.com", username: "user@test.com", password: "s3cretP@ss" })]
    };
    const salt = generateSaltArgon2();

    // Writer (extension, with a password cached and a stored secret key).
    const writerKey = await deriveSyncPayloadKey(SECRET_KEY, PASSWORD, salt);
    const encrypted = encryptVault(serializeVault(vault), writerKey);

    // Reader (another device with the same secret key and no password).
    const readerKey = deriveKeyFromPasswordArgon2(SECRET_KEY, salt);
    const plaintext = decryptVault(
      { ciphertext: encrypted.ciphertext, nonce: encrypted.nonce, commitment: encrypted.commitment, version: 2 },
      readerKey
    );
    const read = parseVault(plaintext as string);

    expect(read.entries[0]?.url).toBe("https://example.com");
    expect(read.entries[0]?.password).toBe("s3cretP@ss");
  }, 120000);
});
