import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  installChromeMock,
  resetChromeMock,
  type MockChrome } from
"../helpers/chrome-mock.js";
import { setupMessageHandlers } from "../../background-src/messaging.js";
import { exportEncryptedVault } from "@vaultkeepr/core";

let mock: MockChrome;
type MessageHandler = (
message: any,
sender: any,
sendResponse: (response?: any) => void)
=> boolean | void;

let handlers: MessageHandler[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  mock = installChromeMock();
  resetChromeMock(mock);
  handlers = [];
  (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).
  mockImplementation((fn: MessageHandler) => handlers.push(fn));
  setupMessageHandlers();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.resetModules();
});

async function dispatchMessage(message: any): Promise<any> {
  return new Promise((resolve) => {
    for (const h of handlers) {
      const r = h(message, {}, (resp) => resolve(resp));
      if (r === true) return;
    }
    resolve(undefined);
  });
}

async function flush() {
  for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);
}

async function seedBackup(password: string) {
  const vault = {
    version: 1,
    createdAt: new Date().toISOString(),
    entries: [
    { id: "r-1", url: "https://example.com", username: "alice", password: "p1", createdAt: new Date().toISOString() }],

    folders: []
  };
  const blob = await exportEncryptedVault(vault as any, password);
  await mock.storage.local.set({ vaultKeeperExtensionBackup: blob });
}

describe("restore → background restart → identity rehydration", () => {
  it("RESTORE_FROM_BACKUP persists cached password in session storage", { timeout: 20000 }, async () => {
    await seedBackup("master-pw");

    const res = await dispatchMessage({
      type: "RESTORE_FROM_BACKUP",
      password: "master-pw"
    });
    await flush();

    expect(res?.ok).toBe(true);

    const session = mock.storage.session._store as Record<string, unknown>;
    expect(session.vaultLocked).toBe(false);
    expect(Array.isArray(session.vaultEntries)).toBe(true);
    expect(session.vaultKeeperCachedPassword).toBe("master-pw");
  });

  it("after module reset (SW restart), getCachedPasswordAsync rehydrates the password", { timeout: 20000 }, async () => {
    await seedBackup("master-pw");

    const res = await dispatchMessage({
      type: "RESTORE_FROM_BACKUP",
      password: "master-pw"
    });
    await flush();
    expect(res?.ok).toBe(true);

    vi.resetModules();
    const storage2 = await import("../../background-src/storage.js");
    const pwd = await storage2.getCachedPasswordAsync();
    expect(pwd).toBe("master-pw");
  });

  it("GET_IDENTITY answers ok after restore + module reset", { timeout: 20000 }, async () => {
    await seedBackup("master-pw");

    const res = await dispatchMessage({
      type: "RESTORE_FROM_BACKUP",
      password: "master-pw"
    });
    await flush();
    expect(res?.ok).toBe(true);

    vi.resetModules();
    handlers = [];
    (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).
    mockImplementation((fn: MessageHandler) => handlers.push(fn));
    setupMessageHandlers();
    await flush();

    const idRes = await dispatchMessage({ type: "GET_IDENTITY" });
    expect(idRes?.ok).toBe(true);
  });
});

describe("QR pair restore path", () => {
  it("PAIR_SYNC_CACHED_PASSWORD persists password for SW restart", { timeout: 20000 }, async () => {
    const res = await dispatchMessage({
      type: "PAIR_SYNC_CACHED_PASSWORD",
      password: "pair-pw",
      walletAddress: "0xabc",
      secretKey: "0xdeadbeef"
    });
    await flush();
    expect(res?.ok).toBe(true);

    const session = mock.storage.session._store as Record<string, unknown>;
    expect(session.vaultKeeperCachedPassword).toBe("pair-pw");

    vi.resetModules();
    const storage2 = await import("../../background-src/storage.js");
    const pwd = await storage2.getCachedPasswordAsync();
    expect(pwd).toBe("pair-pw");
  });
});
