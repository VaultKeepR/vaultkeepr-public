import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromIpfs: vi.fn(), setIpfsGateways: vi.fn() }));
vi.mock("@vaultkeepr/sync", () => ({ toVault: vi.fn(), detectPayloadFormat: vi.fn(), importBinary: vi.fn(), migrateLegacyPayload: vi.fn() }));
vi.mock("@vaultkeepr/wallet-messages", () => ({ formatAutosaveDelegationMessage: vi.fn() }));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { cacheSecretKeyInSession } from "../../background-src/storage.js";
import { fetchCidFromApi } from "../../background-src/vault-sync.js";
import { getHiddenWalletFromSecretKey } from "@vaultkeepr/core";

const COMMITTED = "c3".repeat(32);
const OTHER = "0x1234567890abcdef1234567890abcdef12345678";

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
      return jsonResponse({ cid: "bafy-read" });
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const readUrls = () => urls.filter((u) => u.includes("/api/vault-cid?"));

describe("pointer read proof", () => {
  it("locked (no key in session): no read request is sent, the read returns null", async () => {
    const cid = await fetchCidFromApi(OTHER);
    expect(cid).toBeNull();
    expect(readUrls()).toHaveLength(0);
  });

  it("unlocked: the read carries a proof signed now, with the owner and the time in the message", async () => {
    await cacheSecretKeyInSession(COMMITTED);
    const owner = (await getHiddenWalletFromSecretKey(COMMITTED)).address;
    const cid = await fetchCidFromApi(owner);
    expect(cid).toBe("bafy-read");
    const reads = readUrls();
    expect(reads).toHaveLength(1);
    const url = new URL(reads[0]);
    expect(url.searchParams.get("delegationSignature")).toBeNull();
    expect(url.searchParams.get("signature")).toMatch(/^0x[0-9a-fA-F]+$/);
    const message = url.searchParams.get("message") ?? "";
    expect(message.startsWith(`VaultKeepR:${owner}:read:`)).toBe(true);
    expect(Number(message.split(":")[3])).toBeGreaterThan(0);
  });
});
