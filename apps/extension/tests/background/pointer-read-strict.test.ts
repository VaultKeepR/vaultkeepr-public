import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromIpfs: vi.fn(), setIpfsGateways: vi.fn() }));
vi.mock("@vaultkeepr/sync", () => ({ toVault: vi.fn(), detectPayloadFormat: vi.fn(), importBinary: vi.fn(), migrateLegacyPayload: vi.fn() }));
vi.mock("@vaultkeepr/wallet-messages", () => ({ formatAutosaveDelegationMessage: vi.fn() }));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { cacheSecretKeyInSession } from "../../background-src/storage.js";
import { readPointer, fetchCidFromApi } from "../../background-src/vault-sync.js";
import { getHiddenWalletFromSecretKey } from "@vaultkeepr/core";

const COMMITTED = "c3".repeat(32);

let mock: MockChrome;
let answer: () => Promise<unknown>;
let reads: string[];

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body };
}

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  reads = [];
  answer = async () => jsonResponse({ cid: "bafy-read" });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("config.json")) return jsonResponse({});
      if (url.includes("/api/vault-cid?")) {
        reads.push(url);
        return answer();
      }
      return jsonResponse({});
    })
  );
  await cacheSecretKeyInSession(COMMITTED);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const owner = async () => (await getHiddenWalletFromSecretKey(COMMITTED)).address;

describe("strict pointer read (used before any write)", () => {
  it("a valid answer with no pointer is null, not an error", async () => {
    answer = async () => jsonResponse({ cid: null, updatedAt: null });
    await expect(readPointer(await owner())).resolves.toEqual({ cid: null });
  });

  it("a valid answer with a pointer returns it", async () => {
    await expect(readPointer(await owner())).resolves.toEqual({ cid: "bafy-read" });
  });

  it("a refused request throws (it is not read as no pointer)", async () => {
    answer = async () => jsonResponse({ error: "x" }, false, 429);
    await expect(readPointer(await owner())).rejects.toThrow("HTTP 429");
  });

  it("a network error throws", async () => {
    answer = async () => {
      throw new TypeError("network down");
    };
    await expect(readPointer(await owner())).rejects.toThrow("network down");
  });

  it("locked: no key, so it throws and sends no read", async () => {
    await expect(readPointer("0x1234567890abcdef1234567890abcdef12345678")).rejects.toThrow("no key");
    expect(reads).toHaveLength(0);
  });

  it("the lenient reader keeps its contract: any failure is null", async () => {
    answer = async () => jsonResponse({ error: "x" }, false, 500);
    await expect(fetchCidFromApi(await owner())).resolves.toBeNull();
  });
});
