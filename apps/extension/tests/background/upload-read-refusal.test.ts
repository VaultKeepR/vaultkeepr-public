import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromIpfs: vi.fn(), setIpfsGateways: vi.fn() }));
vi.mock("@vaultkeepr/sync", () => ({ toVault: vi.fn(), detectPayloadFormat: vi.fn(), importBinary: vi.fn(), migrateLegacyPayload: vi.fn() }));
vi.mock("@vaultkeepr/wallet-messages", () => ({ formatAutosaveDelegationMessage: vi.fn() }));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { cacheSecretKeyInSession } from "../../background-src/storage.js";
import { uploadToIpfsFromExtension } from "../../background-src/vault-sync.js";

const COMMITTED = "c3".repeat(32);

let mock: MockChrome;
let calls: { url: string; method: string }[];
let readStatus = 200;
let readBody: unknown = { cid: null, updatedAt: null };

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: { method?: string }) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? "GET" });
      if (url.includes("config.json")) return { ok: true, status: 200, json: async () => ({}) };
      if (url.includes("/api/vault-cid?")) {
        return { ok: readStatus < 400, status: readStatus, json: async () => readBody };
      }
      return { ok: true, status: 200, json: async () => ({ cid: "bafy-up" }) };
    })
  );
  await cacheSecretKeyInSession(COMMITTED);
  await mock.storage.session.set({ vaultEntries: [], vaultLocked: false });
});

const reads = () => calls.filter((c) => c.url.includes("/api/vault-cid?"));
const uploads = () => calls.filter((c) => c.url.includes("/api/ipfs/upload"));

describe("the autosave upload reads the remote pointer before writing", () => {
  it("a failed read refuses the upload: the read was attempted, no upload request is sent", async () => {
    readStatus = 500;
    readBody = { error: "server error" };
    const res = await uploadToIpfsFromExtension("test-password", { noOpenTab: true });
    expect(res.ok).toBe(false);
    expect(reads()).toHaveLength(1);
    expect(uploads()).toHaveLength(0);
  }, 30000);

  it("a valid answer with no pointer (first save) uploads as before", async () => {
    readStatus = 200;
    readBody = { cid: null, updatedAt: null };
    const res = await uploadToIpfsFromExtension("test-password", { noOpenTab: true });
    expect(reads()).toHaveLength(1);
    expect(uploads()).toHaveLength(1);
    expect(res.ok).toBe(true);
  }, 30000);
});
