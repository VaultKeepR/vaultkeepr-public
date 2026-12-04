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
import { cacheSecretKeyInSession } from "../../background-src/storage.js";
import { uploadToIpfsViaApi, publishVaultCidFromExtension } from "../../background-src/vault-sync.js";

const ADDR = "0x1234567890abcdef1234567890abcdef12345678";
const COMMITTED = "c3".repeat(32);

let mock: MockChrome;
let calls: { url: string; body?: Record<string, unknown> }[];
let refuseVaultCid = false;

function jsonResponse(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => body };
}

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  calls = [];
  refuseVaultCid = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: { body?: string }) => {
      const url = String(input);
      const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
      calls.push({ url, body });
      if (url.includes("config.json")) return jsonResponse({});
      if (url.includes("/api/ipfs/upload")) return jsonResponse({ cid: "bafy-test" });
      if (url.includes("/api/vault-cid")) return jsonResponse({}, !refuseVaultCid);
      return jsonResponse({});
    })
  );
  await cacheSecretKeyInSession(COMMITTED);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const callsTo = (part: string) => calls.filter((c) => c.url.includes(part));

describe("upload without moving the pointer", () => {
  it("sends pointerWrite: false with the upload, so the upload does not write the pointer", async () => {
    const res = await uploadToIpfsViaApi("payload", ADDR, null);
    expect(res).toEqual({ ok: true, cid: "bafy-test" });
    const upload = callsTo("/api/ipfs/upload");
    expect(upload).toHaveLength(1);
    expect(upload[0].body?.pointerWrite).toBe(false);
  });

  it("publishes the pointer with the owner signature over the CID, on the vault-cid route", async () => {
    const ok = await publishVaultCidFromExtension(ADDR, "bafy-test", "0xsig", "VaultKeepR CID Update:bafy-test:1");
    expect(ok).toBe(true);
    const publish = callsTo("/api/vault-cid");
    expect(publish).toHaveLength(1);
    expect(publish[0].body).toEqual({
      walletAddress: ADDR.toLowerCase(),
      cid: "bafy-test",
      signature: "0xsig",
      message: "VaultKeepR CID Update:bafy-test:1"
    });
  });

  it("sends the owner signature as the proof of the upload, and no delegation", async () => {
    await uploadToIpfsViaApi("payload", ADDR, async () => ({ signature: "0xsig", message: "VaultKeepR:0x1234" }));
    const upload = callsTo("/api/ipfs/upload");
    expect(upload).toHaveLength(1);
    expect(upload[0].body).toMatchObject({ signature: "0xsig", message: "VaultKeepR:0x1234" });
    expect(upload[0].body).not.toHaveProperty("delegationSignature");
  });

  it("reports a refused pointer publish as a failure, not as success", async () => {
    refuseVaultCid = true;
    const ok = await publishVaultCidFromExtension(ADDR, "bafy-test", "0xsig", "VaultKeepR CID Update:bafy-test:1");
    expect(ok).toBe(false);
  });
});
