import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromIpfs: vi.fn(),
  setIpfsGateways: vi.fn()
}));
vi.mock("@vaultkeepr/sync", () => ({
  toVault: vi.fn(),
  detectPayloadFormat: vi.fn(),
  importBinary: vi.fn(),
  migrateLegacyPayload: vi.fn()
}));
vi.mock("@vaultkeepr/wallet-messages", () => ({
  formatAutosaveDelegationMessage: vi.fn()
}));
vi.mock("@automerge/automerge", () => ({
  initAutomergeAsync: vi.fn()
}));

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import {
  cacheSecretKeyInSession,
  setPassageStateCache } from
"../../background-src/storage.js";
import { PASSAGE_READ_ONLY_ERROR } from "../../background-src/passage-guard.js";
import { uploadToIpfsViaApi } from "../../background-src/vault-sync.js";

const ADDR = "0x1234567890abcdef1234567890abcdef12345678";
const COMMITTED = "c3".repeat(32);

let mock: MockChrome;
let urls: string[];

function jsonResponse(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => body };
}

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  urls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("config.json")) return jsonResponse({});
      if (url.includes("/api/ipfs/upload")) return jsonResponse({ cid: "bafy-test" });
      return jsonResponse({});
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const pointerWrites = () => urls.filter((u) => u.includes("/api/ipfs/upload") || u.includes("/api/vault-cid"));

describe("pointer writes of a key-less device (upload paths)", () => {
  it("uploadToIpfsViaApi refuses without any cached state, and makes no upload request", async () => {
    const res = await uploadToIpfsViaApi("payload", ADDR, null);
    expect(res).toEqual({ ok: false, error: PASSAGE_READ_ONLY_ERROR });
    expect(pointerWrites()).toEqual([]);
  });

  it("uploadToIpfsViaApi uploads when the state is pass_to_key for this account", async () => {
    await setPassageStateCache({ address: ADDR, kind: "pass_to_key" });
    const res = await uploadToIpfsViaApi("payload", ADDR, null);
    expect(res).toEqual({ ok: true, cid: "bafy-test" });
    expect(pointerWrites().some((u) => u.includes("/api/ipfs/upload"))).toBe(true);
  });

  it("uploadToIpfsViaApi refuses a pair_required account", async () => {
    await setPassageStateCache({ address: ADDR, kind: "pair_required" });
    const res = await uploadToIpfsViaApi("payload", ADDR, null);
    expect(res.ok).toBe(false);
    expect(pointerWrites()).toEqual([]);
  });


  it("a device holding the account key writes without any cached state", async () => {
    await cacheSecretKeyInSession(COMMITTED);
    const res = await uploadToIpfsViaApi("payload", ADDR, null);
    expect(res).toEqual({ ok: true, cid: "bafy-test" });
  });
});
