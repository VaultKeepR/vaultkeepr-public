import { describe, it, expect, vi, beforeEach } from "vitest";
import * as Keychain from "react-native-keychain";
import { readPendingKey, writePendingKey, clearPendingKey } from "./pendingKeyStorage";

const { store } = vi.hoisted(() => ({ store: new Map<string, string>() }));

vi.mock("react-native-keychain", () => ({
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: "WhenUnlockedThisDeviceOnly" },
  getGenericPassword: vi.fn(async (opts: { service: string }) => {
    const v = store.get(opts.service);
    return v === undefined ? false : { username: "pendingKey", password: v, service: opts.service };
  }),
  setGenericPassword: vi.fn(async (_u: string, p: string, opts: { service: string }) => {
    store.set(opts.service, p);
    return true;
  }),
  resetGenericPassword: vi.fn(async (opts: { service: string }) => {
    store.delete(opts.service);
    return true;
  }),
}));

describe("pending key storage", () => {
  beforeEach(() => {
    store.clear();
    vi.clearAllMocks();
  });

  it("returns null when no pending key exists", async () => {
    expect(await readPendingKey()).toBeNull();
  });

  it("writes and reads back the pending key", async () => {
    await writePendingKey("a".repeat(64));
    expect(await readPendingKey()).toBe("a".repeat(64));
  });

  it("stores the pending key apart from the account key service", async () => {
    await writePendingKey("b".repeat(64));
    expect(store.has("com.vaultkeeper.secretkey")).toBe(false);
    expect(store.size).toBe(1);
    const call = vi.mocked(Keychain.setGenericPassword).mock.calls[0];
    expect(call[2]).toMatchObject({ accessible: "WhenUnlockedThisDeviceOnly" });
    expect(call[2]).not.toHaveProperty("accessControl");
  });

  it("clears the pending key", async () => {
    await writePendingKey("c".repeat(64));
    await clearPendingKey();
    expect(await readPendingKey()).toBeNull();
  });

  it("propagates read errors instead of reporting a missing key", async () => {
    vi.mocked(Keychain.getGenericPassword).mockRejectedValueOnce(new Error("locked"));
    await expect(readPendingKey()).rejects.toThrow("locked");
  });
});
