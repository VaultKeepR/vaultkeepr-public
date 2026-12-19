import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromIpfs: vi.fn(), setIpfsGateways: vi.fn() }));
vi.mock("@vaultkeepr/sync", () => ({ toVault: vi.fn(), detectPayloadFormat: vi.fn(), importBinary: vi.fn(), migrateLegacyPayload: vi.fn() }));
vi.mock("@vaultkeepr/wallet-messages", () => ({ formatAutosaveDelegationMessage: vi.fn() }));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { cacheSecretKeyInSession } from "../../background-src/storage.js";
import {
  devPqMigrationPayload,
  uploadToIpfsFromExtension
} from "../../background-src/vault-sync.js";

const COMMITTED = "c3".repeat(32);
const PREPARED = JSON.stringify({
  ciphertext: "AA",
  nonce: "BB",
  salt: "cc",
  version: 5,
  envelope: { algorithm: "x25519-ml-kem-768-hkdf-sha256", mlKemCiphertext: "dd", ephemeralPublicKey: "ee" }
});

let mock: MockChrome;
let uploads: Array<{ body: string; payload: string }> = [];
let uploadStatus = 200;

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  uploads = [];
  uploadStatus = 200;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
      const url = String(input);
      if (url.includes("config.json")) return { ok: true, status: 200, json: async () => ({}) };
      if (url.includes("/api/vault-cid?")) {
        return { ok: true, status: 200, json: async () => ({ cid: null, updatedAt: null }) };
      }
      if (url.includes("/api/ipfs/upload")) {
        const body = init?.body ?? "";
        uploads.push({ body, payload: String(JSON.parse(body).encryptedPayload ?? "") });
        return uploadStatus < 400
          ? { ok: true, status: 200, json: async () => ({ cid: "bafy-up" }) }
          : { ok: false, status: 500, json: async () => ({ error: "server error" }) };
      }
      return { ok: true, status: 200, json: async () => ({ cid: "bafy-up" }) };
    })
  );
  await cacheSecretKeyInSession(COMMITTED);
  await mock.storage.session.set({ vaultEntries: [], vaultLocked: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as Record<string, unknown>).__DEV__;
});

const enableSlot = (payload: string, enabled = true) =>
  chrome.storage.local.set({
    vaultKeeperPqMigrationEnabled: enabled,
    vaultKeeperPqMigrationPayload: payload
  });

describe("dev PQ migration payload in the sync writer", () => {
  it("default behaviour is unchanged: a release build never reads the dev slot", async () => {
    await enableSlot(PREPARED);
    const res = await uploadToIpfsFromExtension("test-password", { noOpenTab: true });

    expect(res.ok).toBe(true);
    expect(uploads).toHaveLength(1);
    const written = JSON.parse(uploads[0].payload) as Record<string, unknown>;
    // The untouched seal path: password-key fields, current version, no envelope.
    expect(Object.keys(written).sort()).toEqual(
      ["ciphertext", "commitment", "nonce", "salt", "updatedAt", "version"].sort()
    );
    expect(written.version).not.toBe(5);
    expect(written.envelope).toBeUndefined();
    expect(uploads[0].payload).not.toBe(PREPARED);
  }, 60_000);

  it("a dev build without the marker also seals as before", async () => {
    vi.stubGlobal("__DEV__", true);
    await enableSlot(PREPARED, false);
    const res = await uploadToIpfsFromExtension("test-password", { noOpenTab: true });

    expect(res.ok).toBe(true);
    const written = JSON.parse(uploads[0].payload) as Record<string, unknown>;
    expect(written.version).not.toBe(5);
    expect(uploads[0].payload).not.toBe(PREPARED);
  }, 60_000);

  it("a dev build with the marker publishes the prepared bytes unchanged", async () => {
    vi.stubGlobal("__DEV__", true);
    await enableSlot(PREPARED);
    const res = await uploadToIpfsFromExtension("test-password", { noOpenTab: true });

    expect(res.ok).toBe(true);
    expect(uploads).toHaveLength(1);
    expect(uploads[0].payload).toBe(PREPARED);
    expect((JSON.parse(uploads[0].payload) as { version: number }).version).toBe(5);
  }, 60_000);

  it("a network failure reports the error and leaves the prepared slot in place", async () => {
    vi.stubGlobal("__DEV__", true);
    await enableSlot(PREPARED);
    uploadStatus = 500;
    const res = await uploadToIpfsFromExtension("test-password", { noOpenTab: true });

    expect(res.ok).toBe(false);
    const stored = await chrome.storage.local.get([
      "vaultKeeperPqMigrationEnabled",
      "vaultKeeperPqMigrationPayload"
    ]);
    expect(stored.vaultKeeperPqMigrationEnabled).toBe(true);
    expect(stored.vaultKeeperPqMigrationPayload).toBe(PREPARED);
  }, 60_000);

  it("an old client that rewrites the vault goes back to the sealed format", async () => {
    vi.stubGlobal("__DEV__", true);
    await enableSlot(PREPARED);
    await chrome.storage.local.set({ vaultKeeperPqMigrationEnabled: false });
    const res = await uploadToIpfsFromExtension("test-password", { noOpenTab: true });

    expect(res.ok).toBe(true);
    const written = JSON.parse(uploads[0].payload) as Record<string, unknown>;
    expect(written.version).not.toBe(5);
    expect(written.envelope).toBeUndefined();
  }, 60_000);
});

describe("devPqMigrationPayload", () => {
  it("is inert outside a dev build, whatever the stored slot says", () => {
    expect(devPqMigrationPayload(false, { vaultKeeperPqMigrationEnabled: true, vaultKeeperPqMigrationPayload: PREPARED })).toBeNull();
  });

  it("needs the explicit marker and a non-empty payload", () => {
    expect(devPqMigrationPayload(true, undefined)).toBeNull();
    expect(devPqMigrationPayload(true, { vaultKeeperPqMigrationEnabled: false, vaultKeeperPqMigrationPayload: PREPARED })).toBeNull();
    expect(devPqMigrationPayload(true, { vaultKeeperPqMigrationEnabled: true, vaultKeeperPqMigrationPayload: "" })).toBeNull();
    expect(devPqMigrationPayload(true, { vaultKeeperPqMigrationEnabled: true, vaultKeeperPqMigrationPayload: PREPARED })).toBe(PREPARED);
  });
});
