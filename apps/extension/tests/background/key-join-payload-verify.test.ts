import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const ipfs = vi.hoisted(() => ({
  fetchFromIpfs: vi.fn(),
  setIpfsGateways: vi.fn(),
  setPersonalIpnsGateway: vi.fn(),
  publishToNode: vi.fn(),
  publishIpnsName: vi.fn(),
  resolveIpns: vi.fn(),
  resolveIpnsOnNode: vi.fn()
}));

vi.mock("@vaultkeepr/ipfs", () => ipfs);
vi.mock("@vaultkeepr/sync", () => ({
  toVault: vi.fn(),
  detectPayloadFormat: vi.fn(() => "legacy"),
  importBinary: vi.fn(),
  migrateLegacyPayload: vi.fn(),
  purgeTombstones: vi.fn((value: unknown) => value)
}));
vi.mock("@vaultkeepr/wallet-messages", () => ({ formatAutosaveDelegationMessage: vi.fn() }));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));

import {
  addEntry,
  bytesToHex,
  createEmptyVault,
  deriveKeyFromPasswordArgon2,
  encryptVault,
  generateSaltArgon2,
  getHiddenWalletFromSecretKey,
  serializeVault
} from "@vaultkeepr/core";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { cacheSecretKeyInSession } from "../../background-src/storage.js";
import {
  decryptSyncPayloadWithAccountKey,
  verifyJoinPayloadWithAccountKey
} from "../../background-src/vault-sync.js";

const SK = "ab".repeat(32);
const PASSWORD = "Synthetic-Master-Password-Join";

let mock: MockChrome;
let pointerCalls: string[];
let pointerCid: string | null;
let fetchMock: ReturnType<typeof vi.fn>;

async function payloadSealedWith(secret: string, secretKey: string | null) {
  const empty = secretKey ? { ...createEmptyVault(), secretKey } : createEmptyVault();
  const vault = addEntry(empty, {
    url: "https://example.test",
    title: "Synthetic join entry",
    username: "ada",
    password: "Synthetic-Entry-Password-1"
  });
  const salt = generateSaltArgon2();
  const key = await deriveKeyFromPasswordArgon2(secret, salt);
  const encrypted = encryptVault(serializeVault(vault), key, { wipeKeyAfterUse: false });
  return JSON.stringify({
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    salt: bytesToHex(salt),
    commitment: encrypted.commitment,
    version: 4,
    updatedAt: 1_700_000_000_000
  });
}

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  pointerCalls = [];
  pointerCid = "bafy-join";
  ipfs.fetchFromIpfs.mockReset();
  await cacheSecretKeyInSession(SK);
  fetchMock = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("config.json")) return { ok: true, status: 200, json: async () => ({}) };
    if (url.includes("/api/vault-cid?")) {
      pointerCalls.push(url);
      return { ok: true, status: 200, json: async () => ({ cid: pointerCid, updatedAt: 1_700_000_000_000 }) };
    }
    throw new Error(`unexpected fetch: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("join payload verification with the account key alone", () => {
  it("opens a payload sealed with the account key and refuses one sealed with the session password", async () => {
    const accountSealed = await payloadSealedWith(SK, SK);
    await expect(decryptSyncPayloadWithAccountKey(accountSealed, SK)).resolves.toBeUndefined();

    const passwordSealed = await payloadSealedWith(PASSWORD, SK);
    await expect(decryptSyncPayloadWithAccountKey(passwordSealed, SK)).rejects.toThrow();
    await expect(decryptSyncPayloadWithAccountKey("not-json", SK)).rejects.toThrow();
  }, 180_000);

  it("reads the pointer under the address derived from the account key and opens the published vault", async () => {
    ipfs.fetchFromIpfs.mockResolvedValue(await payloadSealedWith(SK, SK));
    expect(await verifyJoinPayloadWithAccountKey(SK)).toBe(true);

    const expectedAddress = (await getHiddenWalletFromSecretKey(SK)).address.toLowerCase();
    expect(pointerCalls).toHaveLength(1);
    expect(new URL(pointerCalls[0]).searchParams.get("wallet")).toBe(expectedAddress);
    expect(ipfs.fetchFromIpfs).toHaveBeenCalledWith("bafy-join");
  }, 180_000);

  it("retries transient pointer lag before accepting the published payload", async () => {
    ipfs.fetchFromIpfs.mockResolvedValue(await payloadSealedWith(SK, SK));
    let lagged = false;
    fetchMock.mockImplementation(async (input: unknown) => {
      const url = String(input);
      if (url.includes("config.json")) return { ok: true, status: 200, json: async () => ({}) };
      if (url.includes("/api/vault-cid?")) {
        pointerCalls.push(url);
        if (!lagged) {
          lagged = true;
          return { ok: true, status: 200, json: async () => ({ cid: null, updatedAt: null }) };
        }
        return { ok: true, status: 200, json: async () => ({ cid: "bafy-join", updatedAt: 1_700_000_000_000 }) };
      }
      throw new Error(`unexpected fetch: ${url}`);
    });

    expect(await verifyJoinPayloadWithAccountKey(SK)).toBe(true);
    expect(pointerCalls).toHaveLength(2);
  }, 180_000);

  it("refuses a payload the account key cannot open, and returns no code-verification success", async () => {
    ipfs.fetchFromIpfs.mockResolvedValue(await payloadSealedWith(PASSWORD, SK));
    expect(await verifyJoinPayloadWithAccountKey(SK)).toBe(false);
    expect(pointerCalls).toHaveLength(3);
  }, 180_000);
});
