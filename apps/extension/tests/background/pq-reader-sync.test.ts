/**
 * L2, extension side: the sync flow opens a v5 hybrid payload, keeps opening v4
 * exactly as before, and refuses to re-publish a v5 vault as v4.
 *
 * The read tests go through `decryptVaultPayload`, the function the sync flow
 * calls on a fetched payload (and the unlock flows call on a stored one). The
 * downgrade test goes through `uploadToIpfsFromExtension`, the upload path, with
 * only the network boundary stubbed: the remote pointer read, the IPFS fetch of
 * the published payload and the upload POST.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromIpfs: vi.fn(), setIpfsGateways: vi.fn() }));
vi.mock("@vaultkeepr/sync", () => ({
  toVault: vi.fn(),
  detectPayloadFormat: () => "legacy",
  importBinary: vi.fn(),
  migrateLegacyPayload: vi.fn(),
  purgeTombstones: vi.fn()
}));
vi.mock("@vaultkeepr/wallet-messages", () => ({ formatAutosaveDelegationMessage: vi.fn() }));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));

import {
  createHybridVaultPayload,
  deriveKeyFromPasswordArgon2,
  encryptVault,
  generateSaltArgon2,
  serializeVault,
  setPqHybridReadEnabled,
  setPqHybridWriteEnabled
} from "@vaultkeepr/core";
import { fetchFromIpfs } from "@vaultkeepr/ipfs";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { cacheSecretKeyInSession } from "../../background-src/storage.js";
import {
  V5_READ_ONLY_ERROR,
  decryptVaultPayload,
  uploadToIpfsFromExtension
} from "../../background-src/vault-sync.js";

const PASSWORD = "test-password";
const COMMITTED = "c3".repeat(32);
const TIMEOUT = 60_000;

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");

function vaultJson(title: string) {
  return serializeVault({
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    folders: [],
    entries: [
      {
        id: "entry-1",
        title,
        username: "alice",
        password: `${title}-secret`,
        url: "https://example.com"
      }
    ]
  } as never);
}

/** The published shape a v5 writer produces. */
async function v5Payload(title = "V5") {
  const salt = generateSaltArgon2();
  const material = await deriveKeyFromPasswordArgon2(PASSWORD, salt);
  setPqHybridWriteEnabled(true);
  try {
    const { payload } = createHybridVaultPayload(vaultJson(title), {
      masterMaterial: material
    });
    return JSON.stringify({ ...payload, salt: hex(salt), updatedAt: 1_700_000_000_000 });
  } finally {
    setPqHybridWriteEnabled(null);
  }
}

/** The published shape this build still writes: password family, v4. */
async function v4Payload(title = "Classique") {
  const salt = generateSaltArgon2();
  const key = await deriveKeyFromPasswordArgon2(PASSWORD, salt);
  const encrypted = encryptVault(vaultJson(title), key, { wipeKeyAfterUse: false });
  return JSON.stringify({
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    commitment: encrypted.commitment ?? "",
    salt: hex(salt),
    version: 4,
    updatedAt: 0
  });
}

let mock: MockChrome;
let calls: { url: string; method: string }[];

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  calls = [];
  vi.mocked(fetchFromIpfs).mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: { method?: string }) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? "GET" });
      if (url.includes("config.json")) return { ok: true, status: 200, json: async () => ({}) };
      if (url.includes("/api/vault-cid?")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ cid: "bafyremote", updatedAt: 1_600_000_000_000 })
        };
      }
      return { ok: true, status: 200, json: async () => ({ cid: "bafy-up" }) };
    })
  );
  await cacheSecretKeyInSession(COMMITTED);
  await mock.storage.session.set({ vaultEntries: [], vaultLocked: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
  setPqHybridWriteEnabled(null);
  setPqHybridReadEnabled(null);
});

const uploads = () => calls.filter((c) => c.url.includes("/api/ipfs/upload"));

describe("the sync flow reads a v5 payload", () => {
  it("opens a hybrid payload with the password key material", async () => {
    const dec = await decryptVaultPayload(await v5Payload(), PASSWORD, null);
    expect(dec.entries).toHaveLength(1);
    expect(dec.entries[0].password).toBe("V5-secret");
  }, TIMEOUT);

  it("says why when the read kill switch refuses it, instead of 'wrong password'", async () => {
    const raw = await v5Payload();
    setPqHybridReadEnabled(false);
    await expect(decryptVaultPayload(raw, PASSWORD, null)).rejects.toThrow(
      /VK_PQ_HYBRID_READ=0/
    );
  }, TIMEOUT);
});

describe("v4 keeps its behaviour", () => {
  it("opens a v4 payload exactly as before", async () => {
    const dec = await decryptVaultPayload(await v4Payload(), PASSWORD, null);
    expect(dec.entries).toHaveLength(1);
    expect(dec.entries[0].password).toBe("Classique-secret");
  }, TIMEOUT);

  it("still refuses a wrong password", async () => {
    await expect(decryptVaultPayload(await v4Payload(), "bad-password", null)).rejects.toThrow(
      /mot de passe incorrect/
    );
  }, TIMEOUT);
});

describe("the upload flow never downgrades a v5 vault", () => {
  it("refuses to re-seal a published v5 payload as v4, and uploads nothing", async () => {
    vi.mocked(fetchFromIpfs).mockResolvedValue(await v5Payload());
    const res = (await uploadToIpfsFromExtension(PASSWORD, { noOpenTab: true })) as {
      ok: boolean;
      error?: string;
      remoteVaultV5OrLater?: boolean;
    };
    expect(res.ok).toBe(false);
    expect(res.remoteVaultV5OrLater).toBe(true);
    expect(res.error).toBe(V5_READ_ONLY_ERROR);
    expect(uploads()).toHaveLength(0);
  }, TIMEOUT);

  it("still uploads when the published payload is v4", async () => {
    vi.mocked(fetchFromIpfs).mockResolvedValue(await v4Payload());
    const res = (await uploadToIpfsFromExtension(PASSWORD, { noOpenTab: true })) as {
      ok: boolean;
    };
    expect(res.ok).toBe(true);
    expect(uploads()).toHaveLength(1);
  }, TIMEOUT);
});
