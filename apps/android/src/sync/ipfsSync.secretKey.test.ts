import { describe, it, expect, vi, beforeEach } from "vitest";

// Interop tests: the extension writes passwordless (secret-key) payloads with
// Argon2(secretKey, salt) (background-src/vault-sync.js). These tests pin the iOS side
// to the same derivation, using the same core functions the extension uses.

vi.mock("openpgp", () => ({
  default: { config: {}, createMessage: vi.fn(), encrypt: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn() },
  config: {},
  createMessage: vi.fn(),
  encrypt: vi.fn(),
  readMessage: vi.fn(),
  decrypt: vi.fn()
}));

vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromStorage: vi.fn()
}));

vi.mock("../storage/secretKeyStorage", () => {
  // The strict reader and the status reader share one mock, so each test sets the stored key once.
  const getKey = vi.fn();
  return {
    getStoredSecretKey: getKey,
    readSecretKeyStrict: getKey,
    getOrCreateSecretKey: vi.fn(),
    setStoredSecretKey: vi.fn(),
    clearSecretKey: vi.fn()
  };
});

(globalThis as any).__DEV__ = false;

// Spy on the core JavaScript Argon2. When a WebView derivation is given, the sync code must not call it.
vi.mock("@vaultkeepr/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@vaultkeepr/core")>();
  return { ...actual, deriveKeyFromPasswordArgon2: vi.fn(actual.deriveKeyFromPasswordArgon2) };
});

import { encryptVaultPayload, loadFromIpfs, type PasswordPayload } from "./ipfsSync";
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
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { argon2id } from "@noble/hashes/argon2.js";
import { fetchFromStorage } from "@vaultkeepr/ipfs";
import { getStoredSecretKey } from "../storage/secretKeyStorage";

// The tests supply the derivation explicitly: core refuses to derive without a provider.
const jsDerive = async (pw: string, _sig: string, salt: Uint8Array) =>
deriveKeyFromPasswordArgon2(pw, salt);

const SECRET_KEY = "vk-test-secret-key-0123456789abcdef";

function sampleVault(): Vault {
  return {
    ...createEmptyVault(),
    entries: [
    createEntry({
      url: "https://example.com",
      username: "user@test.com",
      password: "s3cretP@ss"
    })]
  };
}

// Mirrors background-src/vault-sync.js (passwordless branch): key = Argon2(secretKey, salt).
async function extensionStylePayload(vault: Vault, secretKey: string): Promise<string> {
  const salt = generateSaltArgon2();
  const key = await deriveKeyFromPasswordArgon2(secretKey, salt);
  const encrypted = encryptVault(serializeVault(vault), key);
  const payload: PasswordPayload = {
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    salt: bytesToHex(salt),
    commitment: encrypted.commitment,
    version: 4,
    updatedAt: Date.now()
  };
  return JSON.stringify(payload);
}

// Stand-in for the WebView derivation: same Argon2id and parameters as core, computed outside the spy.
function webviewStandIn(pwd: string, _signature: string, salt: Uint8Array): Promise<Uint8Array> {
  return Promise.resolve(argon2id(new TextEncoder().encode(pwd), salt, { t: 3, m: 65536, p: 4, dkLen: 32 }));
}

describe("secret-key (passwordless) payloads: extension interop", () => {
  beforeEach(() => {
    vi.mocked(getStoredSecretKey).mockReset();
    vi.mocked(getStoredSecretKey).mockResolvedValue(null);
    vi.mocked(fetchFromStorage).mockReset();
  });

  it("writes a payload the extension can decrypt with Argon2(secretKey)", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(SECRET_KEY);

    const payload: PasswordPayload = JSON.parse(await encryptVaultPayload(sampleVault(), "unrelated-password", undefined, jsDerive));
    expect(payload.version).toBe(4);

    // Read path of the extension: deriveKeyFromPasswordArgon2(storedSk, salt) then decryptVault.
    const key = await deriveKeyFromPasswordArgon2(SECRET_KEY, hexToBytes(payload.salt));
    const plaintext = decryptVault(
      { ciphertext: payload.ciphertext, nonce: payload.nonce, commitment: payload.commitment, version: payload.commitment ? 2 : 1 },
      key
    );
    const vault = parseVault(plaintext as string);
    expect(vault.entries[0]?.url).toBe("https://example.com");
  }, 120000);

  it("loads an extension-written secret-key payload even with the phone's own password", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(SECRET_KEY);
    vi.mocked(fetchFromStorage).mockResolvedValue(await extensionStylePayload(sampleVault(), SECRET_KEY));

    const vault = await loadFromIpfs("bafytest", "phone-password", "", undefined, jsDerive);

    expect(vault.entries[0]?.password).toBe("s3cretP@ss");
  }, 120000);

  it("still loads a password-written payload when a secret key is also stored", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValueOnce(null); // write side: password-only identity
    const payloadStr = await encryptVaultPayload(sampleVault(), "phone-password", undefined, jsDerive);
    vi.mocked(getStoredSecretKey).mockResolvedValue(SECRET_KEY); // read side: a secret key is now stored
    vi.mocked(fetchFromStorage).mockResolvedValue(payloadStr);

    const vault = await loadFromIpfs("bafytest", "phone-password", "", undefined, jsDerive);

    expect(vault.entries[0]?.url).toBe("https://example.com");
  }, 120000);

  it("keeps the 'Mot de passe incorrect.' error for a wrong password on a password-only device", async () => {
    vi.mocked(fetchFromStorage).mockResolvedValue(await encryptVaultPayload(sampleVault(), "right-password", undefined, jsDerive));

    await expect(loadFromIpfs("bafytest", "wrong-password", "", undefined, jsDerive)).rejects.toThrow("Mot de passe incorrect.");
  }, 120000);

  it("reads a secret-key payload through the WebView derivation, not the JS one", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(SECRET_KEY);
    vi.mocked(fetchFromStorage).mockResolvedValue(await extensionStylePayload(sampleVault(), SECRET_KEY));
    const webview = vi.fn(webviewStandIn);
    vi.mocked(deriveKeyFromPasswordArgon2).mockClear();

    const vault = await loadFromIpfs("bafytest", "phone-password", "", undefined, webview);

    expect(vault.entries[0]?.password).toBe("s3cretP@ss");
    expect(webview).toHaveBeenCalledWith(SECRET_KEY, "", expect.any(Uint8Array));
    expect(deriveKeyFromPasswordArgon2).not.toHaveBeenCalled();
  }, 120000);

  it("writes a secret-key payload through the WebView derivation, and the extension can read it", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(SECRET_KEY);
    const webview = vi.fn(webviewStandIn);
    vi.mocked(deriveKeyFromPasswordArgon2).mockClear();

    const payload: PasswordPayload = JSON.parse(await encryptVaultPayload(sampleVault(), "unrelated-password", "", webview));

    expect(webview).toHaveBeenCalledWith(SECRET_KEY, "", expect.any(Uint8Array));
    expect(deriveKeyFromPasswordArgon2).not.toHaveBeenCalled();

    // Read path of the extension: Argon2(secretKey, salt) then decryptVault.
    const key = await deriveKeyFromPasswordArgon2(SECRET_KEY, hexToBytes(payload.salt));
    const plaintext = decryptVault(
      { ciphertext: payload.ciphertext, nonce: payload.nonce, commitment: payload.commitment, version: payload.commitment ? 2 : 1 },
      key
    );
    expect(parseVault(plaintext as string).entries[0]?.url).toBe("https://example.com");
  }, 120000);

  it("never runs the JS Argon2 when a WebView derivation is given, even for a wrong password", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(SECRET_KEY);
    vi.mocked(fetchFromStorage).mockResolvedValue(await extensionStylePayload(sampleVault(), "another-secret-key"));
    const webview = vi.fn(webviewStandIn);
    vi.mocked(deriveKeyFromPasswordArgon2).mockClear();

    await expect(loadFromIpfs("bafytest", "wrong-password", "", undefined, webview)).rejects.toThrow("Mot de passe incorrect.");

    expect(webview).toHaveBeenCalled();
    expect(deriveKeyFromPasswordArgon2).not.toHaveBeenCalled();
  }, 120000);
});
