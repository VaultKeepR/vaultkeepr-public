import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromIpfs: vi.fn(), setIpfsGateways: vi.fn() }));
vi.mock("@vaultkeepr/sync", () => ({ toVault: vi.fn(), detectPayloadFormat: vi.fn(), importBinary: vi.fn(), migrateLegacyPayload: vi.fn() }));
vi.mock("@vaultkeepr/wallet-messages", () => ({ formatAutosaveDelegationMessage: vi.fn() }));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { cacheSecretKeyInSession } from "../../background-src/storage.js";
import { UPLOAD_TIMEOUT_MS, uploadToIpfsViaApi } from "../../background-src/vault-sync.js";

const ADDR = "0x1234567890abcdef1234567890abcdef12345678";
const COMMITTED = "c3".repeat(32);
let mock: MockChrome;

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  vi.stubGlobal(
    "fetch",
    vi.fn((input: unknown) => {
      const url = String(input);
      if (url.includes("config.json")) return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
      if (url.includes("/api/vault-cid?")) return Promise.resolve({ ok: true, status: 200, json: async () => ({ cid: null }) });
      if (url.includes("/api/ipfs/upload")) return new Promise(() => {});
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    })
  );
  await cacheSecretKeyInSession(COMMITTED);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("upload timeout", () => {
  it("fails a blocked upload request after the timeout instead of hanging forever", async () => {
    vi.useFakeTimers();
    const pending = uploadToIpfsViaApi("payload", ADDR, null);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS + 1);
    const res = await pending;
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/délai|timeout/i);
  });
});
