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
import { uploadToIpfsViaApi } from "../../background-src/vault-sync.js";
import {
  resolvePointerAddress,
  runKeyedMigration,
  setPointerMarker
} from "../../background-src/pointer-address.js";

const OWNER = "0x3b32000000000000000000000000000000000321";
const SA = "0xc8eb00000000000000000000000000000000a544";
const COMMITTED = "c3".repeat(32);
const DELEGATION = { signature: "0xdeleg", sessionId: "s1", expiryTimestamp: 1893456000 };

let mock: MockChrome;
let posts: Array<Record<string, unknown>>;

function json(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => body };
}

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  posts = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
      const url = String(input);
      if (url.includes("config.json")) return json({});
      if (url.includes("/api/ipfs/upload")) {
        posts.push(JSON.parse(String(init?.body ?? "{}")));
        return json({ cid: "bafy-test" });
      }
      return json({});
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("pointer address, flag off", () => {
  it("resolves to the owner until a marker exists, and ignores a malformed marker", async () => {
    expect(await resolvePointerAddress(OWNER)).toBe(OWNER.toLowerCase());
    await chrome.storage.local.set({ [`vaultKeeperPointerSA_${OWNER.toLowerCase()}`]: "not-an-address" });
    expect(await resolvePointerAddress(OWNER)).toBe(OWNER.toLowerCase());
  });

  it("records a valid marker and refuses a malformed address", async () => {
    await setPointerMarker(OWNER, SA);
    expect(await resolvePointerAddress(OWNER)).toBe(SA.toLowerCase());
    await expect(setPointerMarker("0x12", SA)).rejects.toThrow("invalid address");
  });

  it("does nothing when the flag is off", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await runKeyedMigration(COMMITTED, "https://app.test", OWNER)).toBe("off");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("writes under the owner address when there is no marker", async () => {
    await cacheSecretKeyInSession(COMMITTED);
    const res = await uploadToIpfsViaApi("payload", OWNER, async () => ({ signature: DELEGATION.signature, message: "VaultKeepR:" + OWNER }));
    expect(res.ok).toBe(true);
    expect(posts[0].walletAddress).toBe(OWNER.toLowerCase());
    expect(posts[0].signature).toBe(DELEGATION.signature);
    expect(posts[0]).not.toHaveProperty("delegationSignature");
  });

  it("writes under the Smart Account once the marker exists, with the owner signature", async () => {
    await cacheSecretKeyInSession(COMMITTED);
    await setPointerMarker(OWNER, SA);
    const res = await uploadToIpfsViaApi("payload", OWNER, async () => ({ signature: DELEGATION.signature, message: "VaultKeepR:" + OWNER }));
    expect(res.ok).toBe(true);
    expect(posts[0].walletAddress).toBe(SA.toLowerCase());
    expect(posts[0].signature).toBe(DELEGATION.signature);
    expect(posts[0]).not.toHaveProperty("delegationSignature");
  });
});
