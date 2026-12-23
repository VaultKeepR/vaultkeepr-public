import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { prepareKeyJoin } from "@vaultkeepr/core";

vi.mock("../../background-src/vault-sync.js", () => ({
  getApiOrigin: vi.fn(async () => "https://app.test"),
  pollCidAndSyncFromTab: vi.fn(async () => ({ ok: true })),
  performExtensionIpfsAutosave: vi.fn(async () => ({ ok: true, skipped: true })),
}));

const mem = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async get(keys?: string | string[] | null) {
      const out: Record<string, unknown> = {};
      const list = keys == null ? [...m.keys()] : Array.isArray(keys) ? keys : [keys];
      for (const k of list) if (m.has(k)) out[k] = m.get(k);
      return out;
    },
    async set(obj: Record<string, unknown>) {
      for (const [k, v] of Object.entries(obj)) m.set(k, v);
    },
    async remove(keys: string | string[]) {
      for (const k of Array.isArray(keys) ? keys : [keys]) m.delete(k);
    },
  };
};

const local = mem();
const session = mem();
(globalThis as any).chrome = {
  storage: { local, session, onChanged: { addListener() {} } },
  runtime: { getURL: (p: string) => `chrome-extension://test/${p}`, id: "test" },
};

type StorageModule = typeof import("../../background-src/storage.js");
type KeyJoinModule = typeof import("../../background-src/key-join.js");
let storage: StorageModule;
let keyJoin: KeyJoinModule;

beforeAll(async () => {
  storage = await import("../../background-src/storage.js");
  keyJoin = await import("../../background-src/key-join.js");
});

// Synthetic fixtures only, same shapes as secret-key-read.test.ts.
const SK = "0123456789abcdef".repeat(4);
const LEGACY_KEY = "legacy_account_key_" + "a1B2c3".repeat(8);
const IPHONE_EXPORT = '{"iv":"' + "A".repeat(24) + '","data":"' + "B".repeat(260) + '"}';

const server = new Map<string, unknown>();
const fetchMock = vi.fn(async (input: string) => {
  const id = new URL(String(input)).searchParams.get("id") ?? "";
  const blob = server.get(id);
  server.delete(id);
  if (!blob) return { ok: false, status: 404, json: async () => ({ error: "not_found" }) };
  return { ok: true, status: 200, json: async () => ({ blob }) };
});

async function newCodeFor(key: string): Promise<string> {
  const { code } = await prepareKeyJoin(key, async (id, blob) => {
    server.set(id, blob);
  });
  return code;
}

beforeEach(() => {
  local.m.clear();
  session.m.clear();
  server.clear();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await new Promise((resolve) => setTimeout(resolve, 0));
});

describe("legacy account-key join durability", () => {
  it("joins on the first fresh code with a legacy non-64-hex key and rereads it after session clear", async () => {
    const code = await newCodeFor(LEGACY_KEY);
    expect(await keyJoin.keyJoinReceive(code)).toEqual({ ok: true, action: "join_with_file_key" });
    expect(server.size).toBe(0);
    session.m.clear();
    expect(await storage.getStoredSecretKey()).toBe(LEGACY_KEY);
    expect(await storage.isCommittedSecretKeyStored(LEGACY_KEY)).toBe(true);
  }, 120_000);

  it("joins on the first fresh code with an iPhone-compatible {iv,data} export and rereads it after session clear", async () => {
    const code = await newCodeFor(IPHONE_EXPORT);
    expect(await keyJoin.keyJoinReceive(code)).toEqual({ ok: true, action: "join_with_file_key" });
    expect(server.size).toBe(0);
    session.m.clear();
    expect(await storage.getStoredSecretKey()).toBe(IPHONE_EXPORT);
    expect(await storage.isCommittedSecretKeyStored(IPHONE_EXPORT)).toBe(true);
  }, 120_000);

  it("still joins on the first fresh code with the supported 64-hex format", async () => {
    const code = await newCodeFor(SK);
    expect(await keyJoin.keyJoinReceive(code)).toEqual({ ok: true, action: "join_with_file_key" });
    expect(server.size).toBe(0);
    session.m.clear();
    expect(await storage.getStoredSecretKey()).toBe(SK);
    expect(await storage.isCommittedSecretKeyStored(SK)).toBe(true);
  }, 120_000);

  it("reports failure and keeps the existing key when the durable write is refused", async () => {
    const originalSet = local.set.bind(local);
    vi.spyOn(local, "set").mockImplementation(async (obj: Record<string, unknown>) => {
      if (Object.prototype.hasOwnProperty.call(obj, "vaultKeeperSecretKey")) throw new Error("disk write refused");
      await originalSet(obj);
    });

    const code = await newCodeFor(LEGACY_KEY);
    expect(await keyJoin.keyJoinReceive(code)).toEqual({ ok: false, error: "failed" });
    expect(local.m.has("vaultKeeperSecretKey")).toBe(false);
    expect(await storage.isCommittedSecretKeyStored(LEGACY_KEY)).toBe(false);
  }, 120_000);

  it("refuses a different account's legacy key and keeps the stored one unchanged", async () => {
    expect(await storage.cacheSecretKeyInSession(LEGACY_KEY)).toBe(true);
    const otherLegacy = "legacy_account_key_" + "d4E5f6".repeat(8);
    const code = await newCodeFor(otherLegacy);
    expect(await keyJoin.keyJoinReceive(code)).toEqual({ ok: false, error: "other_account" });
    session.m.clear();
    expect(await storage.getStoredSecretKey()).toBe(LEGACY_KEY);
  }, 120_000);
});
