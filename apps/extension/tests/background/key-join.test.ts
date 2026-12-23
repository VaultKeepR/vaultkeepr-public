import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { generateRecoveryCode } from "@vaultkeepr/core";

const state = vi.hoisted(() => ({
  deviceKey: null as string | null,
  cached: [] as string[],
}));
const storage = vi.hoisted(() => ({ cacheOk: true, committedOk: true }));
const sync = vi.hoisted(() => ({
  pull: { ok: true } as { ok: boolean; error?: string },
  push: { ok: true, skipped: true } as { ok: boolean; error?: string; skipped?: boolean },
  pushOpts: [] as unknown[],
  verify: true,
  verifyCalls: [] as string[],
}));

vi.mock("../../background-src/storage.js", () => ({
  getStoredSecretKey: vi.fn(async () => state.deviceKey),
  cacheSecretKeyInSession: vi.fn(async (sk: string) => {
    state.cached.push(sk);
    return storage.cacheOk;
  }),
  isCommittedSecretKeyStored: vi.fn(async () => storage.committedOk),
}));

vi.mock("../../background-src/vault-sync.js", () => ({
  getApiOrigin: vi.fn(async () => "https://app.test"),
  pollCidAndSyncFromTab: vi.fn(async () => sync.pull),
  performExtensionIpfsAutosave: vi.fn(async (opts?: unknown) => {
    sync.pushOpts.push(opts);
    return sync.push;
  }),
  verifyJoinPayloadWithAccountKey: vi.fn(async (sk: string) => {
    sync.verifyCalls.push(sk);
    return sync.verify;
  }),
}));

import { checkImportKey, keyJoinCreate, keyJoinReceive } from "../../background-src/key-join.js";

// Argon2 runs synchronously in WASM; yield to the event loop between cases so Vitest worker
// RPC messages (onTaskUpdate) are handled instead of timing out after 60 s of blocked macrotasks.
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

const SK = "0123456789abcdef".repeat(4);
const OTHER_SK = "fedcba9876543210".repeat(4);

// A stand-in for /api/key-join: one blob per ID, a read forgets the blob, a reused ID is refused.
const server = new Map<string, unknown>();
const fetchMock = vi.fn(async (input: string, init?: { method?: string; body?: string }) => {
  if (init?.method === "POST") {
    const { id, blob } = JSON.parse(String(init.body));
    if (server.has(id)) return { ok: false, status: 409, json: async () => ({}) };
    server.set(id, blob);
    return { ok: true, status: 201, json: async () => ({ ok: true }) };
  }
  const id = new URL(String(input)).searchParams.get("id") ?? "";
  const blob = server.get(id);
  server.delete(id);
  if (!blob) return { ok: false, status: 404, json: async () => ({ error: "not_found" }) };
  return { ok: true, status: 200, json: async () => ({ blob }) };
});

beforeEach(() => {
  state.deviceKey = null;
  state.cached = [];
  storage.cacheOk = true;
  storage.committedOk = true;
  sync.pull = { ok: true };
  sync.push = { ok: true, skipped: true };
  sync.pushOpts = [];
  sync.verify = true;
  sync.verifyCalls = [];
  server.clear();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("key join from the extension background", () => {
  it("refuses to create a code on a device without the account key, and sends nothing", async () => {
    expect(await keyJoinCreate()).toEqual({ ok: false, error: "no_key" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses to create a code when the sync fails, and posts nothing", async () => {
    state.deviceKey = SK;
    sync.pull = { ok: false, error: "decrypt-failed" };
    expect(await keyJoinCreate()).toEqual({ ok: false, error: "sync_failed" });
    expect(sync.pushOpts).toEqual([]);
    expect(sync.verifyCalls).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses to create a code when the upload fails, and posts nothing", async () => {
    state.deviceKey = SK;
    sync.push = { ok: false, error: "no-master-password" };
    expect(await keyJoinCreate()).toEqual({ ok: false, error: "sync_failed" });
    expect(sync.pushOpts).toEqual([{ forcePublish: true }]);
    expect(sync.verifyCalls).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates the code for an account whose remote vault does not exist yet", async () => {
    state.deviceKey = SK;
    sync.pull = { ok: false, error: "no-remote-vault" };
    const res = (await keyJoinCreate()) as { ok: boolean; code?: string };
    expect(res.ok).toBe(true);
    expect(typeof res.code).toBe("string");
  }, 120_000);

  it("posts a sealed blob, never the key, and returns a code", async () => {
    state.deviceKey = SK;
    const res = (await keyJoinCreate()) as { ok: boolean; code: string };
    expect(res.ok).toBe(true);
    expect(res.code).toMatch(/^[0-9A-Z-]+$/);
    expect(sync.pushOpts).toEqual([{ forcePublish: true }]);
    expect(sync.verifyCalls).toEqual([SK]);
    expect(server.size).toBe(1);
    expect(JSON.stringify([...server.values()])).not.toContain(SK);
  }, 120_000);

  it("refuses the code when the published vault is not readable with the account key, and posts nothing", async () => {
    state.deviceKey = SK;
    sync.verify = false;
    expect(await keyJoinCreate()).toEqual({ ok: false, error: "payload_unverified" });
    expect(sync.pushOpts).toEqual([{ forcePublish: true }]);
    expect(sync.verifyCalls).toEqual([SK]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(server.size).toBe(0);
  }, 120_000);

  it("lets a device without a key join with the code, and keeps the key only sealed", async () => {
    state.deviceKey = SK;
    const { code } = (await keyJoinCreate()) as { code: string };
    state.deviceKey = null;

    expect(await keyJoinReceive(code)).toEqual({ ok: true, action: "join_with_file_key" });
    expect(state.cached).toEqual([SK]);
    expect(server.size).toBe(0);
  }, 120_000);

  it("does not report the device as added when the adopted key could not be stored", async () => {
    state.deviceKey = SK;
    const { code } = (await keyJoinCreate()) as { code: string };
    state.deviceKey = null;
    storage.cacheOk = false;

    expect(await keyJoinReceive(code)).toEqual({ ok: false, error: "failed" });
  }, 120_000);

  it("does not report the device as added when the encrypted local copy is not readable", async () => {
    state.deviceKey = SK;
    const { code } = (await keyJoinCreate()) as { code: string };
    state.deviceKey = null;
    storage.cacheOk = true;
    storage.committedOk = false;

    expect(await keyJoinReceive(code)).toEqual({ ok: false, error: "failed" });
  }, 120_000);

  it("reports a code that does not exist, and caches nothing", async () => {
    expect(await keyJoinReceive(generateRecoveryCode())).toEqual({ ok: false, error: "not_found" });
    expect(state.cached).toEqual([]);
  }, 120_000);

  it("refuses the key of another account, and keeps this device's key", async () => {
    state.deviceKey = SK;
    const { code } = (await keyJoinCreate()) as { code: string };
    state.deviceKey = OTHER_SK;

    expect(await keyJoinReceive(code)).toEqual({ ok: false, error: "other_account" });
    expect(state.cached).toEqual([]);
  }, 120_000);

  it("answers an import check with a decision only, never with the key", async () => {
    state.deviceKey = SK;
    const refused = await checkImportKey(null);
    expect(refused).toEqual({ action: "refuse", reason: "keyless_file_on_keyed_device" });
    expect(JSON.stringify(refused)).not.toContain(SK);

    state.deviceKey = null;
    expect(await checkImportKey(SK)).toEqual({ action: "join_with_file_key" });
  });
});
