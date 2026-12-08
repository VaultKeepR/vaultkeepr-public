import { beforeEach, describe, expect, it, vi } from "vitest";
import { bytesToHex } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import {
  addEntry,
  createEmptyVault,
  createHybridVaultPayload,
  createVaultPayload,
  serializeVault,
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2,
  setPqHybridWriteEnabled,
  type VaultPayload
} from "@vaultkeepr/core";
import { loadVault, loadVaultWithKey, saveVault } from "./vaultStorage";

const { asyncStore } = vi.hoisted(() => ({
  asyncStore: new Map<string, string>()
}));

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (k: string) => asyncStore.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => void asyncStore.set(k, v)),
    removeItem: vi.fn(async (k: string) => void asyncStore.delete(k)),
    getAllKeys: vi.fn(async () => [...asyncStore.keys()]),
    multiRemove: vi.fn(async () => undefined)
  }
}));

vi.mock("react-native-keychain", () => ({
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly" },
  getGenericPassword: vi.fn(async () => false),
  setGenericPassword: vi.fn(async () => true),
  resetGenericPassword: vi.fn(async () => true)
}));

vi.mock("./biometricKeyStore", () => ({
  biometricKeyStore: () => ({
    saveSecrets: vi.fn(async () => true),
    hasSecrets: vi.fn(() => false),
    unlockSecrets: vi.fn(async () => null),
    clear: vi.fn(async () => undefined)
  }),
  biometricKeyStoreOrNull: () => null
}));

const STORAGE_KEY = "vault-keeper-payload";
const PASSWORD = "correct horse battery staple";
const salt = generateSaltArgon2();
const saltHex = bytesToHex(salt);
const passwordKey = deriveKeyFromPasswordArgon2(PASSWORD, salt);
const ownerHex = bytesToHex(secp256k1.getPublicKey(passwordKey, false));
const deriveKey = async () => passwordKey;

const VAULT_JSON = serializeVault(
  addEntry(createEmptyVault(), {
    title: "from-web",
    username: "justin",
    password: "s3cret",
    url: "https://vaultkeepr.xyz"
  })
);

function seed(payload: VaultPayload) {
  asyncStore.set(STORAGE_KEY, JSON.stringify({ ...payload, saltHex }));
}

function readStored() {
  return JSON.parse(asyncStore.get(STORAGE_KEY)!) as {
    version: number;
    saltHex: string;
    envelope?: { alg?: string; v?: number };
  };
}

describe("Android vault storage: envelope payloads", () => {
  beforeEach(() => {
    asyncStore.clear();
    setPqHybridWriteEnabled(null);
  });

  it("loads a v2 secp256k1 envelope payload written by the web client", async () => {
    const { payload } = createVaultPayload(VAULT_JSON, ownerHex);
    seed({ ...payload, version: 2 });

    const vault = await loadVault(PASSWORD, deriveKey);
    expect(vault.entries.map((entry) => entry.title)).toEqual(["from-web"]);
  }, 60_000);

  it("loads a v5 hybrid payload from the password alone", async () => {
    setPqHybridWriteEnabled(true);
    let hybrid: VaultPayload;
    try {
      hybrid = createHybridVaultPayload(VAULT_JSON, {
        masterMaterial: passwordKey
      }).payload;
    } finally {
      setPqHybridWriteEnabled(null);
    }
    seed(hybrid);

    const vault = await loadVault(PASSWORD, deriveKey);
    expect(vault.entries.map((entry) => entry.username)).toEqual(["justin"]);
  }, 60_000);

  it("loads a hybrid payload with the cached password key", async () => {
    setPqHybridWriteEnabled(true);
    let hybrid: VaultPayload;
    try {
      hybrid = createHybridVaultPayload(VAULT_JSON, {
        masterMaterial: passwordKey
      }).payload;
    } finally {
      setPqHybridWriteEnabled(null);
    }
    seed(hybrid);

    const vault = await loadVaultWithKey(passwordKey);
    expect(vault.entries).toHaveLength(1);
  }, 60_000);

  it("re-seals a secp256k1 payload in the same construction after a save", async () => {
    const { payload } = createVaultPayload(VAULT_JSON, ownerHex);
    seed({ ...payload, version: 2 });

    const vault = await loadVault(PASSWORD, deriveKey);
    await saveVault(
      {
        ...vault,
        entries: [
          ...vault.entries,
          ...addEntry(createEmptyVault(), {
            title: "added-on-mobile",
            username: "u",
            password: "p",
            url: "https://example.com"
          }).entries
        ]
      },
      PASSWORD,
      deriveKey
    );

    const stored = readStored();
    expect(stored.envelope?.alg).toBe(
      "secp256k1-ecdh-hkdf-sha256-xchacha20poly1305"
    );
    expect(stored.version).toBe(2);
    expect(stored.saltHex).toBe(saltHex);

    const reloaded = await loadVault(PASSWORD, deriveKey);
    expect(reloaded.entries.map((entry) => entry.title)).toEqual([
      "from-web",
      "added-on-mobile"
    ]);
  }, 60_000);

  it("refuses to save a hybrid payload while the write flag is off", async () => {
    setPqHybridWriteEnabled(true);
    let hybrid: VaultPayload;
    try {
      hybrid = createHybridVaultPayload(VAULT_JSON, {
        masterMaterial: passwordKey
      }).payload;
    } finally {
      setPqHybridWriteEnabled(null);
    }
    seed(hybrid);

    const vault = await loadVault(PASSWORD, deriveKey);
    await expect(saveVault(vault, PASSWORD, deriveKey)).rejects.toThrow(
      /cannot save a hybrid payload/
    );
    // The stored payload is left untouched, so the vault stays readable.
    expect(readStored().envelope?.alg).toBe("x25519-ml-kem-768-hkdf-sha256");
  }, 60_000);
  it("creates a brand-new vault with the hybrid envelope when the flag is on", async () => {
    setPqHybridWriteEnabled(true);
    try {
      await saveVault(
        addEntry(createEmptyVault(), {
          title: "brand-new",
          username: "justin",
          password: "s3cret",
          url: "https://vaultkeepr.xyz"
        }),
        PASSWORD,
        deriveKey
      );
    } finally {
      setPqHybridWriteEnabled(null);
    }

    const stored = readStored();
    expect(stored.version).toBe(5);
    expect(stored.envelope?.alg).toBe("x25519-ml-kem-768-hkdf-sha256");

    // Readable straight back, and with the flag closed again: the flag only
    // gates writes.
    const reloaded = await loadVault(PASSWORD, deriveKey);
    expect(reloaded.entries.map((entry) => entry.title)).toEqual(["brand-new"]);
  }, 60_000);

  it("creates a brand-new vault in the password-key form while the flag is off", async () => {
    await saveVault(
      addEntry(createEmptyVault(), {
        title: "brand-new",
        username: "justin",
        password: "s3cret",
        url: "https://vaultkeepr.xyz"
      }),
      PASSWORD,
      deriveKey
    );

    const stored = readStored();
    expect(stored.version).toBe(2);
    expect(stored.envelope).toBeUndefined();
    const reloaded = await loadVault(PASSWORD, deriveKey);
    expect(reloaded.entries.map((entry) => entry.title)).toEqual(["brand-new"]);
  }, 60_000);
});
