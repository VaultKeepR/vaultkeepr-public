import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import {
  performExtensionIpfsAutosave,
  pollCidAndSyncFromTab,
  uploadToIpfsFromExtension
} from "../../background-src/vault-sync.js";
import { STORAGE_KEYS } from "../../background-src/storage.js";

const io = vi.hoisted(() => ({
  secretKey: "ab".repeat(32),
  resolveName: vi.fn(),
  resolveGateway: vi.fn(),
  addVault: vi.fn(),
  publishName: vi.fn(),
  fetchVault: vi.fn(),
  encryptVault: vi.fn((_plaintext: string) => ({ ciphertext: "encrypted", nonce: "nonce", commitment: "commitment" })),
  decodedEntries: [] as Array<Record<string, unknown>>
}));

vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));
vi.mock("@vaultkeepr/ipfs", async (original) => ({
  ...(await original<typeof import("@vaultkeepr/ipfs")>()),
  resolveIpnsOnNode: io.resolveName,
  resolveIpns: io.resolveGateway,
  publishToNode: io.addVault,
  publishIpnsName: io.publishName,
  fetchFromIpfs: io.fetchVault
}));
vi.mock("@vaultkeepr/core", async (original) => ({
  ...(await original<typeof import("@vaultkeepr/core")>()),
  getHiddenWalletFromSecretKey: async (key: string) => ({
    address: "0x" + key.slice(0, 40),
    signMessage: async () => "0x" + "11".repeat(65)
  }),
  deriveKeyFromPasswordArgon2: () => new Uint8Array(32),
  encryptVault: io.encryptVault,
  exportEncryptedVault: async () => "encrypted-backup",
  decryptWithCandidates: async (_encrypted: unknown, _candidates: unknown, decode: (s: string) => unknown) =>
    decode(JSON.stringify({ version: 1, entries: io.decodedEntries }))
}));
vi.mock("@vaultkeepr/sync", async (original) => ({
  ...(await original<typeof import("@vaultkeepr/sync")>()),
  detectPayloadFormat: () => "legacy"
}));
vi.mock("../../background-src/storage.js", async (original) => ({
  ...(await original<typeof import("../../background-src/storage.js")>()),
  getStoredSecretKey: async () => io.secretKey,
  getStoredUnlockDelegation: async () => "0x" + "22".repeat(65),
  getCachedPasswordAsync: async () => "test-password",
  setCachedPassword: vi.fn()
}));
vi.mock("../../background-src/pointer-address.js", () => ({
  resolvePointerAddress: async (address: string) => address,
  ensureKeyedPointerMigrated: async () => {}
}));
vi.mock("../../background-src/passage-guard.js", () => ({
  checkPassageWrite: async () => ({ allowed: true })
}));
vi.mock("../../background-src/proof.js", () => ({
  signOwnerProof: async () => ({ signature: "signature", message: "message" })
}));

const pointer = "/api/vault-cid";
const upload = "/api/ipfs/upload";
const node = { rpcUrl: "http://127.0.0.1:5001", token: "test-token" };
const nodeKey = "k51test";
const activeCid = "cid-remote";
const newCid = "cid-uploaded";
const password = "test-password";
const localEntry = { id: "local", username: "test", password: "example" };
const foreignEntry = { id: "other-account", username: "test", password: "example" };
let mock: MockChrome;
let remoteCid: string | null;
let keyExists: boolean;
let fetchMock: ReturnType<typeof vi.fn>;

function remotePayload(version = 4, updatedAt = 1000) {
  return JSON.stringify({
    version,
    updatedAt,
    salt: "00".repeat(32),
    ciphertext: "00".repeat(64),
    nonce: "00".repeat(24)
  });
}

function publishedRequests() {
  return fetchMock.mock.calls.filter(([url, init]) =>
    String(url).includes(upload) || (String(url).includes(pointer) && init?.method === "POST")
  );
}

function lockDuringPendingOps(callback: () => Promise<void>) {
  const write = mock.storage.local.set;
  const callbackSpy = vi.fn(callback);
  vi.spyOn(mock.storage.local, "set").mockImplementation(async (values) => {
    await write(values);
    if (STORAGE_KEYS.PENDING_OPS in values) await callbackSpy();
  });
  return callbackSpy;
}

beforeEach(async () => {
  vi.clearAllMocks();
  mock = installChromeMock();
  io.secretKey = "ab".repeat(32);
  io.decodedEntries = [{ id: "remote", username: "test", password: "example" }];
  remoteCid = activeCid;
  keyExists = true;
  io.fetchVault.mockReset().mockResolvedValue(remotePayload());
  io.resolveName.mockReset().mockResolvedValue(activeCid);
  io.resolveGateway.mockReset().mockResolvedValue(activeCid);
  io.addVault.mockResolvedValue(newCid);
  io.publishName.mockResolvedValue(undefined);
  await mock.storage.session.set({
    vaultLocked: false,
    vaultEntries: [localEntry],
    [STORAGE_KEYS.SECRET_KEY_SESSION]: io.secretKey
  });
  await mock.storage.local.set({
    [STORAGE_KEYS.STORACHA_SYNC]: { vaultCid: activeCid, address: "0x" + io.secretKey.slice(0, 40), lastKnownUpdatedAt: 1000 }
  });
  fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/api/v0/key/gen")) {
      if (keyExists) return new Response("Key already exists", { status: 500 });
      keyExists = true;
      return Response.json({ Name: "vaultkeepr-vault", Id: nodeKey });
    }
    if (url.includes("/api/v0/key/list")) {
      return Response.json({ Keys: [{ Name: "vaultkeepr-vault", Id: nodeKey }] });
    }
    if (url.includes(pointer) && init?.method === "POST") {
      remoteCid = JSON.parse(String(init.body)).cid;
      return Response.json({});
    }
    if (url.includes(pointer)) return Response.json({ cid: remoteCid });
    if (url.includes(upload)) return Response.json({ cid: newCid });
    return Response.json({});
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("extension sync keeps the active vault intact", () => {
  it("X18 refuses to publish when the account key was cached but no vault was loaded", async () => {
    await mock.storage.session.clear();
    await mock.storage.session.set({ [STORAGE_KEYS.SECRET_KEY_SESSION]: io.secretKey });
    expect((await uploadToIpfsFromExtension(password)).ok).toBe(false);
    expect(publishedRequests()).toHaveLength(0);
  });

  it("X19 still publishes an explicitly empty unlocked vault", async () => {
    await mock.storage.session.set({ vaultEntries: [] });
    expect((await uploadToIpfsFromExtension(password)).ok).toBe(true);
    expect(remoteCid).toBe(newCid);
  });

  it("refuses a response that does not confirm whether the managed pointer exists", async () => {
    fetchMock.mockImplementation(async () => Response.json({}));
    expect((await uploadToIpfsFromExtension(password)).ok).toBe(false);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(pointer + "?"))).toBe(true);
    expect(publishedRequests()).toHaveLength(0);
  });

  it("X13 does not replace an unreadable vault even with overwrite selected", async () => {
    io.fetchVault.mockRejectedValue(new Error("gateway timeout"));
    expect((await uploadToIpfsFromExtension(password, { forceOverwrite: true })).ok).toBe(false);
    expect(publishedRequests()).toHaveLength(0);
    expect(remoteCid).toBe(activeCid);
  });

  it("does not replace a blob that has an unknown format", async () => {
    io.fetchVault.mockResolvedValue(JSON.stringify({ version: "unknown" }));
    expect((await uploadToIpfsFromExtension(password, { forceOverwrite: true })).ok).toBe(false);
    expect(publishedRequests()).toHaveLength(0);
  });

  it("X16 does not write entries after the vault locks during upload finalization", async () => {
    const locked = lockDuringPendingOps(() =>
      mock.storage.session.set({ vaultLocked: true, vaultEntries: [] })
    );
    expect((await uploadToIpfsFromExtension(password)).ok).toBe(false);
    expect(locked).toHaveBeenCalledOnce();
    expect(await mock.storage.session.get(["vaultLocked", "vaultEntries"]))
      .toEqual({ vaultLocked: true, vaultEntries: [] });
  });

  it("X17 does not write one account's entries into another account's session", async () => {
    const switched = lockDuringPendingOps(async () => {
      io.secretKey = "cd".repeat(32);
      await mock.storage.session.set({
        vaultEntries: [foreignEntry],
        [STORAGE_KEYS.SECRET_KEY_SESSION]: io.secretKey
      });
    });
    expect((await uploadToIpfsFromExtension(password)).ok).toBe(false);
    expect(switched).toHaveBeenCalledOnce();
    expect((await mock.storage.session.get("vaultEntries")).vaultEntries).toEqual([foreignEntry]);
  });

  it("M1-01 leaves the vault locked when the user locks during a pull", async () => {
    remoteCid = "new-remote";
    io.fetchVault.mockImplementationOnce(async () => {
      await mock.storage.session.set({ vaultLocked: true, vaultEntries: [] });
      return remotePayload(4, 2000);
    });
    await pollCidAndSyncFromTab();
    expect(io.fetchVault).toHaveBeenCalledOnce();
    expect(await mock.storage.session.get(["vaultLocked", "vaultEntries"]))
      .toEqual({ vaultLocked: true, vaultEntries: [] });
  });

  it("replays explicit clears across pull and upload while preserving omitted fields", async () => {
    const entry = {
      ...localEntry, notes: "old note", totpSecret: "test-totp", customGroup: "old group",
      passwordMaxAgeDays: 30, passwordChangedAt: 1000, modifiedAt: 1000
    };
    const remoteEntry = { ...entry, username: "remote edit", modifiedAt: 2000 };
    io.decodedEntries = [remoteEntry];
    remoteCid = "new-remote";
    io.fetchVault.mockResolvedValue(remotePayload(4, 2000));
    const pending = [{
      type: "update",
      data: {
        id: entry.id, notes: null, totpSecret: null, customGroup: null,
        passwordMaxAgeDays: null, passwordChangedAt: 1000
      },
      ts: 3000
    }];
    await mock.storage.session.set({ vaultEntries: [entry] });
    await mock.storage.local.set({ [STORAGE_KEYS.PENDING_OPS]: pending });

    expect(await pollCidAndSyncFromTab({ manual: true })).toEqual({ ok: true, applied: true });
    const [pulledEntry] = (await mock.storage.session.get("vaultEntries")).vaultEntries;
    expect(pulledEntry).toMatchObject({ id: entry.id, username: "remote edit", password: entry.password });
    for (const field of ["notes", "totpSecret", "customGroup", "passwordMaxAgeDays", "passwordChangedAt"]) {
      expect(pulledEntry).not.toHaveProperty(field);
    }
    expect((await mock.storage.local.get(STORAGE_KEYS.PENDING_OPS))[STORAGE_KEYS.PENDING_OPS]).toEqual(pending);

    io.fetchVault.mockRejectedValueOnce(new Error("gateway timeout"));
    expect((await uploadToIpfsFromExtension(password)).ok).toBe(false);
    expect((await mock.storage.local.get(STORAGE_KEYS.PENDING_OPS))[STORAGE_KEYS.PENDING_OPS]).toEqual(pending);
    expect(remoteCid).toBe("new-remote");

    io.encryptVault.mockClear();
    expect((await uploadToIpfsFromExtension(password)).ok).toBe(true);
    expect(io.encryptVault).toHaveBeenCalledOnce();
    const [plaintext] = io.encryptVault.mock.lastCall!;
    const [publishedEntry] = JSON.parse(plaintext).entries;
    expect(publishedEntry).toMatchObject({ id: entry.id, username: "remote edit", password: entry.password });
    for (const field of ["notes", "totpSecret", "customGroup", "passwordMaxAgeDays", "passwordChangedAt"]) {
      expect(publishedEntry).not.toHaveProperty(field);
    }
    expect((await mock.storage.local.get(STORAGE_KEYS.PENDING_OPS))[STORAGE_KEYS.PENDING_OPS]).toEqual([]);
  });

  it("X02 does not autosave when the personal node cannot resolve the current vault", async () => {
    await mock.storage.local.set({ vaultKeeperPersonalNode: { ...node, ipnsName: nodeKey } });
    io.resolveName.mockRejectedValue(new Error("RPC timeout"));
    io.resolveGateway.mockRejectedValue(new Error("gateway timeout"));
    expect((await performExtensionIpfsAutosave()).ok).toBe(false);
    expect(io.publishName).not.toHaveBeenCalled();
    expect(publishedRequests()).toHaveLength(0);
  });

  it("P06 requires an explicit name for an existing personal-node vault", async () => {
    await mock.storage.local.set({ vaultKeeperPersonalNode: node });
    io.fetchVault.mockResolvedValue(remotePayload(4, 2000));
    expect((await uploadToIpfsFromExtension(password)).ok).toBe(false);
    expect(io.publishName).not.toHaveBeenCalled();
    expect(io.addVault).not.toHaveBeenCalled();
  });

  it("still lets a new key publish its first vault", async () => {
    await mock.storage.local.set({ vaultKeeperPersonalNode: node });
    keyExists = false;
    expect((await uploadToIpfsFromExtension(password)).ok).toBe(true);
    expect(io.publishName).toHaveBeenCalledOnce();
    expect((await mock.storage.local.get("vaultKeeperPersonalNode")).vaultKeeperPersonalNode)
      .toMatchObject({ ipnsName: nodeKey });
  });

  it("republishes the vault when creating a join code even if the last autosave snapshot is unchanged", async () => {
    await mock.storage.local.set({ vaultKeeperSecureDocuments: [{ id: "doc-join-code" }] });
    expect((await performExtensionIpfsAutosave()).ok).toBe(true);
    const publishedBefore = publishedRequests().length;

    const skipped = await performExtensionIpfsAutosave();
    expect(skipped).toMatchObject({ ok: true, skipped: true });
    expect(publishedRequests()).toHaveLength(publishedBefore);

    const forced = await performExtensionIpfsAutosave({ forcePublish: true });
    expect(forced.ok).toBe(true);
    expect(forced).not.toHaveProperty("skipped");
    expect(publishedRequests().length).toBeGreaterThan(publishedBefore);
  });
});
