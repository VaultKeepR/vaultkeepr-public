import { describe, it, expect, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock";

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
});

describe("fragmentStorage.ts", () => {
  it("saves and retrieves a device fragment", async () => {
    const { saveDeviceFragment, getDeviceFragment } = await import("../../popup-src/src/lib/fragmentStorage");
    const fragment = new Uint8Array([1, 2, 3, 4, 5]);
    saveDeviceFragment(fragment, 0, "hash123", 3, 5);

    const result = await getDeviceFragment("hash123");
    expect(result).not.toBeNull();
    expect(result!.fragment).toEqual(fragment);
  });

  it("returns null when lookupIdHash does not match", async () => {
    const { saveDeviceFragment, getDeviceFragment } = await import("../../popup-src/src/lib/fragmentStorage");
    saveDeviceFragment(new Uint8Array([1, 2]), 0, "hash-aaa", 3, 5);
    const result = await getDeviceFragment("hash-bbb");
    expect(result).toBeNull();
  });

  it("returns null when no fragment is stored", async () => {
    const { getDeviceFragment } = await import("../../popup-src/src/lib/fragmentStorage");
    const result = await getDeviceFragment("any");
    expect(result).toBeNull();
  });

  it("hasDeviceFragment returns true when fragment exists", async () => {
    const { saveDeviceFragment, hasDeviceFragment } = await import("../../popup-src/src/lib/fragmentStorage");
    saveDeviceFragment(new Uint8Array([1]), 0, "h", 2, 3);
    expect(await hasDeviceFragment()).toBe(true);
  });

  it("hasDeviceFragment returns false when no fragment", async () => {
    const { hasDeviceFragment } = await import("../../popup-src/src/lib/fragmentStorage");
    expect(await hasDeviceFragment()).toBe(false);
  });

  it("getStoredDeviceFragmentAsync returns null for corrupted data", async () => {
    const { getStoredDeviceFragmentAsync } = await import("../../popup-src/src/lib/fragmentStorage");
    await mock.storage.local.set({ "vaultkeeper-fragmented-device": "not-json" });
    const result = await getStoredDeviceFragmentAsync();
    expect(result).toBeNull();
  });

  it("getStoredDeviceFragmentAsync returns null for missing fragmentHex", async () => {
    const { getStoredDeviceFragmentAsync } = await import("../../popup-src/src/lib/fragmentStorage");
    await mock.storage.local.set({
      "vaultkeeper-fragmented-device": JSON.stringify({ index: 0, lookupIdHash: "h", threshold: 2, total: 3 })
    });
    const result = await getStoredDeviceFragmentAsync();
    expect(result).toBeNull();
  });
});