import { describe, it, expect, vi, beforeEach } from "vitest";
import * as Keychain from "react-native-keychain";
import { bytesToHex } from "@noble/hashes/utils.js";
import { getBiometricCombined, getBiometricPassword, clearBiometricKey } from "./vaultStorage";

const { keychain, native, asyncStore } = vi.hoisted(() => ({
  keychain: new Map<string, string>(),
  native: {
    secrets: null as string | null,
    saveResult: true,
    unlockResult: null as string | null | "same",
    unlockCalls: 0,
    saveCalls: [] as string[],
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

vi.mock("./biometricKeyStore", () => ({
  biometricKeyStore: () => fakeStore,
  biometricKeyStoreOrNull: () => fakeStore
}));

const fakeStore = {
  saveSecrets: vi.fn(async (json: string) => {
    native.saveCalls.push(json);
    if (native.saveResult) native.secrets = json;
    return native.saveResult;
  }),
  hasSecrets: vi.fn(() => native.secrets !== null),
  unlockSecrets: vi.fn(async (_title: string, _cancel: string) => {
    native.unlockCalls++;
    if (native.unlockResult === "same") return native.secrets;
    return native.unlockResult;
  }),
  clearSecrets: vi.fn(async () => {
    native.cleared++;
    native.secrets = null;
  })
};

const KEY = "ab".repeat(32);
const legacyCombined = JSON.stringify({ key: KEY, pwd: "correct horse" });

describe("biometric unlock (C7)", () => {
  beforeEach(() => {
    keychain.clear();
    asyncStore.clear();
    native.secrets = null;
    native.saveResult = true;
    native.unlockResult = "same";
    native.unlockCalls = 0;
    native.saveCalls = [];
    native.cleared = 0;
    vi.clearAllMocks();
  });

  it("migrates a legacy plaintext item: wraps it, verifies, then removes the plaintext", async () => {
    keychain.set("vaultKeeperBiometricCombined", legacyCombined);

    const bio = await getBiometricCombined();

    expect(bio).not.toBeNull();
    expect(bio!.pwd).toBe("correct horse");
    expect(bytesToHex(bio!.key)).toBe(KEY);
    expect(native.saveCalls).toEqual([JSON.stringify({ key: KEY, pwd: "correct horse" })]);
    expect(native.unlockCalls).toBe(1);
    expect(keychain.size).toBe(0);
  });

  it("keeps the legacy items when the wrapped write fails", async () => {
    keychain.set("vaultKeeperBiometricCombined", legacyCombined);
    native.saveResult = false;

    const bio = await getBiometricCombined();

    expect(bio!.pwd).toBe("correct horse");
    expect(keychain.has("vaultKeeperBiometricCombined")).toBe(true);
    expect(native.unlockCalls).toBe(0);
  });

  it("keeps the legacy items and drops the wrapped item when verification is cancelled", async () => {
    keychain.set("vaultKeeperBiometricCombined", legacyCombined);
    native.unlockResult = null;

    const bio = await getBiometricCombined();

    expect(bio!.pwd).toBe("correct horse");
    expect(keychain.has("vaultKeeperBiometricCombined")).toBe(true);
    expect(native.cleared).toBe(1);
    expect(native.secrets).toBeNull();
  });

  it("reads through one prompt when the wrapped item exists, never touching the plaintext", async () => {
    native.secrets = JSON.stringify({ key: KEY, pwd: "p" });
    keychain.set("vaultKeeperBiometricCombined", legacyCombined);

    const bio = await getBiometricCombined();

    expect(bio!.pwd).toBe("p");
    expect(native.unlockCalls).toBe(1);
    expect(keychain.has("vaultKeeperBiometricCombined")).toBe(false);
  });

  it("returns null on a cancelled unlock and does not fall back to the plaintext", async () => {
    native.secrets = JSON.stringify({ key: KEY, pwd: "p" });
    native.unlockResult = null;
    keychain.set("vaultKeeperBiometricCombined", legacyCombined);

    expect(await getBiometricCombined()).toBeNull();
    expect(vi.mocked(Keychain.getGenericPassword)).not.toHaveBeenCalled();
  });

  it("reads the password through the wrapped store", async () => {
    native.secrets = JSON.stringify({ key: KEY, pwd: "from-store" });
    expect(await getBiometricPassword()).toBe("from-store");
  });

  it("returns null when nothing is stored", async () => {
    expect(await getBiometricCombined()).toBeNull();
    expect(native.unlockCalls).toBe(0);
  });

  it("clear removes the wrapped store and the legacy items", async () => {
    native.secrets = JSON.stringify({ key: KEY, pwd: "p" });
    keychain.set("vaultKeeperBiometricKey", KEY);
    await clearBiometricKey();
    expect(native.secrets).toBeNull();
    expect(keychain.size).toBe(0);
  });
});
