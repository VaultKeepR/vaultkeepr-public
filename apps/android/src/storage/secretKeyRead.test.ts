import {describe, it, expect, vi, beforeEach} from "vitest";

const mocks = vi.hoisted(() => ({
  getGenericPassword: vi.fn(),
  setGenericPassword: vi.fn(),
  resetGenericPassword: vi.fn(),
  getItem: vi.fn(),
  removeItem: vi.fn(),
}));

vi.mock("react-native-keychain", () => ({
  getGenericPassword: mocks.getGenericPassword,
  setGenericPassword: mocks.setGenericPassword,
  resetGenericPassword: mocks.resetGenericPassword,
  ACCESSIBLE: {WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly"},
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {getItem: mocks.getItem, removeItem: mocks.removeItem},
}));

import {readSecretKeyStrict, getStoredSecretKey, getOrCreateSecretKey} from "./secretKeyStorage";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getItem.mockResolvedValue(null);
  mocks.removeItem.mockResolvedValue(undefined);
});

describe("readSecretKeyStrict", () => {
  it("returns the stored key", async () => {
    mocks.getGenericPassword.mockResolvedValue({password: "K1"});
    expect(await readSecretKeyStrict()).toBe("K1");
  });

  it("returns null only when nothing is stored", async () => {
    mocks.getGenericPassword.mockResolvedValue(false);
    expect(await readSecretKeyStrict()).toBeNull();
  });

  it("throws on a Keychain error with no legacy key, and the message carries the code, not a key", async () => {
    mocks.getGenericPassword.mockRejectedValue(Object.assign(new Error("denied"), {code: "-25308"}));
    const err = await readSecretKeyStrict().catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toContain("code: -25308");
  });

  it("returns the legacy key on a Keychain error, without trying to migrate it", async () => {
    mocks.getGenericPassword.mockRejectedValue(new Error("denied"));
    mocks.getItem.mockResolvedValue("legacy-key");
    expect(await readSecretKeyStrict()).toBe("legacy-key");
    expect(mocks.setGenericPassword).not.toHaveBeenCalled();
  });
});

describe("getStoredSecretKey", () => {
  it("reports a Keychain error as no key (status only)", async () => {
    mocks.getGenericPassword.mockRejectedValue(new Error("denied"));
    expect(await getStoredSecretKey()).toBeNull();
  });
});

describe("getOrCreateSecretKey", () => {
  it("never overwrites a key it could not read", async () => {
    mocks.getGenericPassword.mockRejectedValue(new Error("denied"));
    await expect(getOrCreateSecretKey()).rejects.toThrow();
    expect(mocks.setGenericPassword).not.toHaveBeenCalled();
  });

  it("creates a key only when none is stored", async () => {
    mocks.getGenericPassword.mockResolvedValue(false);
    mocks.setGenericPassword.mockResolvedValue(true);
    const key = await getOrCreateSecretKey();
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(mocks.setGenericPassword).toHaveBeenCalledTimes(1);
  });
});
