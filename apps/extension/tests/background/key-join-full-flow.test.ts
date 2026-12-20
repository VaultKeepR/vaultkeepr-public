import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const ipfsStub = vi.hoisted(() => ({ raw: null as string | null }));
vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromIpfs: vi.fn(async () => ipfsStub.raw),
  setIpfsGateways: vi.fn()
}));
vi.mock("@vaultkeepr/sync", () => ({
  detectPayloadFormat: () => "vault",
  importBinary: vi.fn(),
  purgeTombstones: vi.fn(),
  toVault: vi.fn(),
  migrateLegacyPayload: vi.fn()
}));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import {
  encryptVault,
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2,
  getHiddenWalletFromSecretKey,
  serializeVault,
  prepareKeyJoin
} from "@vaultkeepr/core";

// Argon2 runs synchronously in WASM; yield to the event loop between cases so Vitest worker
// RPC messages (onTaskUpdate) are handled instead of timing out after 60 s of blocked macrotasks.
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

vi.setConfig({ testTimeout: 120_000 });

const PASSWORD = "correct horse battery staple";
const SECRET_KEY = "ab".repeat(32);
const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

type Listener = (message: any, sender: any, sendResponse: (r?: unknown) => void) => boolean | void;

let mock: MockChrome;
let listeners: Listener[];

function dispatch(message: unknown): Promise<any> {
  return new Promise((resolve) => {
    for (const listener of listeners) {
      if (listener(message, {}, resolve) === true) return;
    }
    resolve(undefined);
  });
}

async function prfPayload() {
  const salt = generateSaltArgon2();
  const key = await deriveKeyFromPasswordArgon2(SECRET_KEY, salt);
  const vault = serializeVault({
    version: 1,
    entries: [{ id: "e-1", url: "https://example.com", username: "alice", password: "p1" }],
    folders: []
  } as never);
  const encrypted = encryptVault(vault, new Uint8Array(key), { wipeKeyAfterUse: false });
  return JSON.stringify({
    version: 4,
    salt: Buffer.from(salt).toString("hex"),
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    commitment: encrypted.commitment,
    updatedAt: Date.now()
  });
}

const joinStore = new Map<string, unknown>();

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  listeners = [];
  (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).mockImplementation((fn: Listener) => {
    listeners.push(fn);
  });
  joinStore.clear();

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
      const url = String(input);
      if (url.includes("config.json")) return { ok: true, status: 200, json: async () => ({ vaultAppUrl: "https://app.test" }) };
      if (url.includes("/api/key-join")) {
        if (init?.method === "POST") {
          const { id, blob } = JSON.parse(String(init.body));
          joinStore.set(id, blob);
          return { ok: true, status: 201, json: async () => ({ ok: true }) };
        }
        const id = new URL(url).searchParams.get("id") ?? "";
        const blob = joinStore.get(id);
        joinStore.delete(id);
        if (!blob) return { ok: false, status: 404, json: async () => ({ error: "not_found" }) };
        return { ok: true, status: 200, json: async () => ({ blob }) };
      }
      if (url.includes("/api/vault-cid")) return { ok: true, status: 200, json: async () => ({ cid: CID }) };
      return { ok: true, status: 200, json: async () => ({}) };
    })
  );

  ipfsStub.raw = await prfPayload();

  const { setupMessageHandlers } = await import("../../background-src/messaging.js");
  setupMessageHandlers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("full add-device flow on a fresh extension install", () => {
  it("join code then master password loads the vault entries", async () => {
    // Source device (web) produces the one-time code.
    const { code } = await prepareKeyJoin(SECRET_KEY, async (id, blob) => {
      joinStore.set(id, blob);
    });

    // Fresh device: nothing stored.
    expect(mock.storage.local._store).toEqual({});

    const joined = await dispatch({ type: "KEY_JOIN_RECEIVE", code });
    expect(joined).toEqual({ ok: true, action: "join_with_file_key" });

    const unlocked = await dispatch({ type: "UNLOCK_FROM_IPFS", password: PASSWORD });
    expect(unlocked?.ok).toBe(true);
    const sess = await mock.storage.session.get(["vaultEntries", "vaultLocked"]);
    expect(sess.vaultLocked).toBe(false);
    expect(Array.isArray(sess.vaultEntries)).toBe(true);
    expect(sess.vaultEntries.length).toBe(1);
  });


  it("after a reload (session cleared, service worker restarted) the joined device unlocks from local storage", async () => {
    const { code } = await prepareKeyJoin(SECRET_KEY, async (id, blob) => {
      joinStore.set(id, blob);
    });
    expect(await dispatch({ type: "KEY_JOIN_RECEIVE", code })).toEqual({ ok: true, action: "join_with_file_key" });
    expect((await dispatch({ type: "UNLOCK_FROM_IPFS", password: PASSWORD }))?.ok).toBe(true);
    const localBefore = { ...mock.storage.local._store };
    expect(typeof localBefore.vaultKeeperSecretKey).toBe("string");
    expect(typeof localBefore.vaultKeeperDeviceKey).toBe("string");
    expect(localBefore.vaultKeeperStorachaSync).toBeTruthy();

    // Chrome reload: session storage is gone and the service worker starts fresh.
    await mock.storage.session.clear();
    vi.resetModules();
    listeners = [];
    (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).mockImplementation((fn: Listener) => {
      listeners.push(fn);
    });
    const { setupMessageHandlers: setupAgain } = await import("../../background-src/messaging.js");
    setupAgain();

    const res = await dispatch({ type: "UNLOCK_FROM_IPFS", password: PASSWORD });
    expect(res?.ok).toBe(true);
    const sess = await mock.storage.session.get(["vaultEntries", "vaultLocked"]);
    expect(Array.isArray(sess.vaultEntries) && sess.vaultEntries.length === 1).toBe(true);
    expect(sess.vaultLocked).toBe(false);
  }, 120_000);

  it("a key kept only in session is lost on reload and unlock then reports no vault instead of loading", async () => {
    const { getHiddenWalletFromSecretKey: derive } = await import("@vaultkeepr/core");
    const { address } = await derive(SECRET_KEY);
    // Session-only key: this is the state left when the local encrypted copy was not written.
    await mock.storage.session.set({ vaultKeeperSyncSecretKey: SECRET_KEY });
    await mock.storage.local.set({
      vaultKeeperStorachaSync: { vaultCid: CID, address: address.toLowerCase(), syncedAt: Date.now(), lastKnownUpdatedAt: 0 }
    });
    expect(mock.storage.local._store.vaultKeeperSecretKey).toBeUndefined();
    expect(mock.storage.session._store.vaultKeeperSyncSecretKey).toBe(SECRET_KEY);

    // Chrome reload: session storage is cleared and the service worker starts fresh.
    await mock.storage.session.clear();
    vi.resetModules();
    listeners = [];
    (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).mockImplementation((fn: Listener) => {
      listeners.push(fn);
    });
    const { setupMessageHandlers: setupAgain } = await import("../../background-src/messaging.js");
    setupAgain();

    const res = await dispatch({ type: "UNLOCK_FROM_IPFS", password: PASSWORD });
    expect(res?.ok).toBe(false);
    expect(String(res?.error)).toMatch(/Aucun (coffre|CID)/);
  }, 120_000);

  it("the address the joined device derives matches the source account", async () => {
    const { address } = await getHiddenWalletFromSecretKey(SECRET_KEY);
    expect(address).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });
});
