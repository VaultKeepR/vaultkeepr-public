import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

const store = new Map<string, { username: string; password: string }>();

const mockGetGenericPassword = vi.fn();
const mockSetGenericPassword = vi.fn();
const mockResetGenericPassword = vi.fn();

vi.mock("react-native-keychain", () => ({
  getGenericPassword: (...args: any[]) => mockGetGenericPassword(...args),
  setGenericPassword: (...args: any[]) => mockSetGenericPassword(...args),
  resetGenericPassword: (...args: any[]) => mockResetGenericPassword(...args),
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: "WHEN_UNLOCKED_THIS_DEVICE_ONLY" }
}));

import {
  clearPendingKey,
  PENDING_KEYCHAIN_SERVICE,
  pendingKeyAdapter,
  readPendingKey,
  writePendingKey } from
"./pendingKeyStorage";

const COMMITTED_SERVICE = "com.vaultkeeper.secretkey";

beforeEach(() => {
  vi.clearAllMocks();
  store.clear();
  mockGetGenericPassword.mockImplementation(async ({ service }: { service: string }) => store.get(service) ?? false);
  mockSetGenericPassword.mockImplementation(async (username: string, password: string, { service }: { service: string }) => {
    store.set(service, { username, password });
    return true;
  });
  mockResetGenericPassword.mockImplementation(async ({ service }: { service: string }) => {
    store.delete(service);
    return true;
  });
});

describe("pending key storage (pendingKeyStorage.ts)", () => {
  it("uses a keychain service of its own, distinct from the committed key", () => {
    expect(PENDING_KEYCHAIN_SERVICE).toBe("com.vaultkeeper.pendingkey");
    expect(PENDING_KEYCHAIN_SERVICE).not.toBe(COMMITTED_SERVICE);
  });

  it("reads null when no pending key is stored", async () => {
    expect(await readPendingKey()).toBeNull();
  });

  it("reads back the key it wrote", async () => {
    await writePendingKey("pending-key-A");
    expect(await readPendingKey()).toBe("pending-key-A");
  });

  it("stores under its own service, WHEN_UNLOCKED_THIS_DEVICE_ONLY (same mechanism as the committed key)", async () => {
    await writePendingKey("pending-key-A");
    expect(mockSetGenericPassword).toHaveBeenCalledWith("pendingKey", "pending-key-A", {
      service: "com.vaultkeeper.pendingkey",
      accessible: "WHEN_UNLOCKED_THIS_DEVICE_ONLY"
    });
  });

  it("never reads or writes the committed key entry", async () => {
    store.set(COMMITTED_SERVICE, { username: "secretKey", password: "committed-key-K" });
    await writePendingKey("pending-key-A");
    expect(await readPendingKey()).toBe("pending-key-A");
    await clearPendingKey();
    expect(store.get(COMMITTED_SERVICE)?.password).toBe("committed-key-K");
    for (const call of mockSetGenericPassword.mock.calls) expect(call[2].service).toBe(PENDING_KEYCHAIN_SERVICE);
    for (const [options] of mockGetGenericPassword.mock.calls) expect(options.service).toBe(PENDING_KEYCHAIN_SERVICE);
    for (const [options] of mockResetGenericPassword.mock.calls) expect(options.service).toBe(PENDING_KEYCHAIN_SERVICE);
  });

  it("clear removes the pending key", async () => {
    await writePendingKey("pending-key-A");
    await clearPendingKey();
    expect(await readPendingKey()).toBeNull();
  });

  it("a keychain read error propagates instead of reading as empty (no new key over an unreadable one)", async () => {
    mockGetGenericPassword.mockRejectedValueOnce(new Error("keychain locked"));
    await expect(readPendingKey()).rejects.toThrow("keychain locked");
  });

  it("a keychain clear error propagates, so the pending key is never silently kept", async () => {
    mockResetGenericPassword.mockRejectedValueOnce(new Error("access denied"));
    await expect(clearPendingKey()).rejects.toThrow("access denied");
  });

  it("does not reuse the AsyncStorage envelope or the backup recovery storage", () => {
    const source = readFileSync(resolve(__dirname, "pendingKeyStorage.ts"), "utf-8");
    expect(source).not.toContain("AsyncStorage");
    expect(source).not.toContain("backupRecoveryStorage");
  });

  it("the adapter satisfies the PassageEnv.pending contract (write, read, clear)", async () => {
    await pendingKeyAdapter.write("pending-key-B");
    expect(await pendingKeyAdapter.read()).toBe("pending-key-B");
    await pendingKeyAdapter.clear();
    expect(await pendingKeyAdapter.read()).toBeNull();
  });
});
