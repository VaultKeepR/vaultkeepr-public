import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  installChromeMock,
  resetChromeMock,
  type MockChrome } from
"../helpers/chrome-mock.js";
import { setupMessageHandlers } from "../../background-src/messaging.js";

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
  mock.runtime.sendMessage.mockImplementation(() => Promise.resolve());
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

const ADDR = "0x1234567890abcdef1234567890abcdef12345678";

function seedUnlockedSession() {
  return mock.storage.session.set({
    vaultLocked: false,
    vaultEntries: [
    { id: "e-1", url: "https://example.com", username: "alice", password: "p1" }]

  });
}

describe("SIGN_UNLOCK_DELEGATION without cached password (passwordless PRF)", () => {
  it("re-arms an expired stored unlock delegation while the vault is unlocked", { timeout: 20000 }, async () => {
    await seedUnlockedSession();
    await mock.storage.local.set({
      vaultKeeperUnlockDelegation: {
        address: ADDR,
        signature: "0xsig-1",
        expiryTimestamp: Math.floor(Date.now() / 1000) - 3600
      }
    });

    const res = await dispatchMessage({ type: "SIGN_UNLOCK_DELEGATION" });
    await flush();

    expect(res?.ok).toBe(true);

    const d = (await mock.storage.local.get("vaultKeeperUnlockDelegation")).
    vaultKeeperUnlockDelegation;
    expect(d.signature).toBe("0xsig-1");
    expect(d.address).toBe(ADDR);
    expect(d.expiryTimestamp).toBeGreaterThan(
      Math.floor(Date.now() / 1000) + 23 * 3600
    );

    const sig = (await mock.storage.session.get("vaultKeeperCachedSignature")).
    vaultKeeperCachedSignature;
    expect(sig?.signature).toBe("0xsig-1");
    expect(sig?.address).toBe(ADDR);

    expect(mock.runtime.sendMessage).toHaveBeenCalledWith(
      { type: "DELEGATION_DONE", ok: true }
    );
  });

  it("falls back to the session cached signature when the local delegation is missing", { timeout: 20000 }, async () => {
    await mock.storage.session.set({
      vaultLocked: false,
      vaultEntries: [
      { id: "e-1", url: "https://example.com", username: "alice", password: "p1" }],

      vaultKeeperWalletAddress: ADDR,
      vaultKeeperCachedSignature: {
        address: ADDR,
        signature: "0xsig-2",
        ts: Date.now()
      }
    });

    const res = await dispatchMessage({ type: "SIGN_UNLOCK_DELEGATION" });
    await flush();

    expect(res?.ok).toBe(true);
    const d = (await mock.storage.local.get("vaultKeeperUnlockDelegation")).
    vaultKeeperUnlockDelegation;
    expect(d.signature).toBe("0xsig-2");
    expect(d.expiryTimestamp).toBeGreaterThan(
      Math.floor(Date.now() / 1000) + 23 * 3600
    );
  });

  it("refuses when the vault is locked", { timeout: 20000 }, async () => {
    await mock.storage.session.set({ vaultLocked: true, vaultEntries: [] });
    await mock.storage.local.set({
      vaultKeeperUnlockDelegation: {
        address: ADDR,
        signature: "0xsig-1",
        expiryTimestamp: Math.floor(Date.now() / 1000) - 3600
      }
    });

    const res = await dispatchMessage({ type: "SIGN_UNLOCK_DELEGATION" });
    await flush();

    expect(res?.ok).toBe(false);
    expect(String(res?.error)).toContain("Mot de passe requis");
  });

  it("refuses when unlocked but no signature exists anywhere", { timeout: 20000 }, async () => {
    await mock.storage.session.set({
      vaultLocked: false,
      vaultEntries: [
      { id: "e-1", url: "https://example.com", username: "alice", password: "p1" }],

      vaultKeeperWalletAddress: ADDR
    });

    const res = await dispatchMessage({ type: "SIGN_UNLOCK_DELEGATION" });
    await flush();

    expect(res?.ok).toBe(false);
    expect(String(res?.error)).toContain("Mot de passe requis");
  });
});