import { describe, it, expect, vi, beforeEach } from "vitest";
import * as Keychain from "react-native-keychain";
import { readFileSync } from "fs";
import { resolve } from "path";
import { getBiometricCombined, deleteDeadPasskeyCopy } from "./vaultStorage";

// This suite checks the dead-copy cleanup only, so the core crypto surface is stubbed.
// The shared install resolves @noble/curves 1.2.0 while the core build imports the 2.x
// layout; stubbing keeps this suite runnable in that environment and exercises no crypto.
vi.mock("@vaultkeepr/core", () => ({
  decryptVault: vi.fn(),
  deriveKeyFromPasswordArgon2: vi.fn(),
  generateSaltArgon2: vi.fn(),
  parseVault: vi.fn(),
  serializeVault: vi.fn(),
  createEmptyVault: vi.fn(),
  openVaultPayloadOnMobile: vi.fn(),
  openVaultPayloadMasterKey: vi.fn(),
  payloadUsesEnvelope: vi.fn(() => false),
  resealVaultPayloadForMobile: vi.fn(),
  createVaultPayloadForMobile: vi.fn()
}));

const { keychain, native, asyncStore } = vi.hoisted(() => ({
  keychain: new Map<string, string>(),
  native: {
    secrets: null as string | null,
    unlockResult: null as string | null | "same",
    unlockCalls: 0,
    cleared: 0
  },
  asyncStore: new Map<string, string>()
}));

vi.mock("react-native-keychain", () => ({
  ACCESS_CONTROL: { BIOMETRY_CURRENT_SET: "biometryCurrentSet" },
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly" },
  getGenericPassword: vi.fn(async (opts: { service: string }) => {
    const v = keychain.get(opts.service);
    return v === undefined ? false : { username: "u", password: v, service: opts.service };
  }),
  setGenericPassword: vi.fn(async () => {
    throw new Error("plaintext Keychain write is forbidden");
  }),
  resetGenericPassword: vi.fn(async (opts: { service: string }) => {
    keychain.delete(opts.service);
    return true;
  })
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

const fakeStore = {
  saveSecrets: vi.fn(),
  hasSecrets: vi.fn(() => native.secrets !== null),
  unlockSecrets: vi.fn(async () => {
    native.unlockCalls++;
    if (native.unlockResult === "same") return native.secrets;
    return native.unlockResult;
  }),
  clearSecrets: vi.fn(async () => {
    native.cleared++;
    native.secrets = null;
  })
};

vi.mock("./biometricKeyStore", () => ({
  biometricKeyStore: () => fakeStore,
  biometricKeyStoreOrNull: () => fakeStore
}));

const KEY = "ab".repeat(32);
const legacyCombined = JSON.stringify({ key: KEY, pwd: "correct horse" });

describe("dead passkey copy (Android upgrade cleanup)", () => {
  beforeEach(() => {
    keychain.clear();
    asyncStore.clear();
    native.secrets = null;
    native.unlockResult = "same";
    native.unlockCalls = 0;
    native.cleared = 0;
    vi.clearAllMocks();
  });

  it("removes the stale item and leaves everything the unlock path reads", async () => {
    keychain.set("com.vaultkeeper.passkey", "vault-password-plaintext");
    keychain.set("vaultKeeperSecureEnclaveBlob", "sealed");
    keychain.set("vaultKeeperBiometricCombined", legacyCombined);

    await deleteDeadPasskeyCopy();

    expect(keychain.has("com.vaultkeeper.passkey")).toBe(false);
    expect(keychain.has("vaultKeeperSecureEnclaveBlob")).toBe(true);
    expect(keychain.has("vaultKeeperBiometricCombined")).toBe(true);
    expect(native.cleared).toBe(0);
  });

  it("keeps the wrapped biometric store readable after the cleanup", async () => {
    native.secrets = JSON.stringify({ key: KEY, pwd: "p" });
    keychain.set("com.vaultkeeper.passkey", "dead");

    await deleteDeadPasskeyCopy();

    expect(native.secrets).not.toBeNull();
    expect((await getBiometricCombined())!.pwd).toBe("p");
  });

  it("never throws and never touches the store when the delete fails", async () => {
    keychain.set("com.vaultkeeper.passkey", "dead");
    vi.mocked(Keychain.resetGenericPassword).mockRejectedValueOnce(new Error("keychain locked"));

    await expect(deleteDeadPasskeyCopy()).resolves.toBeUndefined();
    expect(keychain.has("com.vaultkeeper.passkey")).toBe(true);
    expect(native.cleared).toBe(0);
  });

  it("is the only place that still names the dead service", () => {
    const files = ["../components/lock/LockCreate.tsx", "../components/lock/LockUnlock.tsx", "../screens/SettingsScreen.tsx"];
    for (const rel of files) {
      const src = readFileSync(resolve(import.meta.dirname, rel), "utf-8");
      expect(src).not.toContain("com.vaultkeeper.passkey");
    }
  });
});
