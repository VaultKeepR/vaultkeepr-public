import { deriveKeyFromPasswordArgon2 } from "@vaultkeepr/core";
// In-process cross-device flow (IPFS is mocked): each device derives its key with Argon2id at
// production parameters, so the file runs well past the default 30 s. Timeout raised per file.
import { vi as __vitestConfig } from "vitest";
__vitestConfig.setConfig({ testTimeout: 120_000 });




















import { describe, it, expect, beforeEach, vi } from "vitest";




vi.mock("react-native-keychain", () => ({
  getGenericPassword: vi.fn(),
  setGenericPassword: vi.fn(),
  resetGenericPassword: vi.fn()
}));

vi.mock("openpgp", () => ({
  default: { config: {}, createMessage: vi.fn(), encrypt: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn() },
  config: {},
  createMessage: vi.fn(),
  encrypt: vi.fn(),
  readMessage: vi.fn(),
  decrypt: vi.fn()
}));


vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromStorage: vi.fn(async (cid: string) => {
    return ((globalThis as any).__mockIpfs as MockIpfs).fetch(cid);
  }),
  fetchFromStorageGateway: vi.fn()
}));

(globalThis as any).__DEV__ = false;



import {
  encryptVaultPayload,
  loadFromIpfs,
  mergeVaults,
  type PasswordPayload } from
"./ipfsSync";
import {
  createEntry,
  type Vault,
  type VaultEntry,
  PAYLOAD_VERSION_CURRENT,
  MOBILE_MAX_PAYLOAD_VERSION } from
"@vaultkeepr/core";

// The tests supply the derivation explicitly: core refuses to derive without a provider.
const jsDerive = async (pw: string, _sig: string, salt: Uint8Array) =>
deriveKeyFromPasswordArgon2(pw, salt);



class MockIpfs {
  private store = new Map<string, string>();
  private nextCid = 0;

  async upload(payload: string): Promise<string> {
    const cid = `bafy${(this.nextCid++).toString().padStart(8, "0")}`;
    this.store.set(cid, payload);
    return cid;
  }

  async fetch(cid: string): Promise<string> {
    const obj = this.store.get(cid);
    if (!obj) throw new Error(`CID not found: ${cid}`);
    return obj;
  }

  size(): number {
    return this.store.size;
  }
}



class Device {
  vault: Vault = {
    version: 4,
    createdAt: "2026-01-01T00:00:00Z",
    entries: [],
    folders: []
  };
  storedCid: string | null = null;
  lastKnownUpdatedAt = 0;
  mergeBase: Vault | null = null;

  constructor(public name: string) {}

  async pullFromRemote(ipfs: MockIpfs, remoteCid: string, password: string): Promise<void> {
    if (this.storedCid === remoteCid) return;
    const payload = await ipfs.fetch(remoteCid);
    const parsed = JSON.parse(payload) as {updatedAt?: number;};
    const remoteUpdatedAt = parsed.updatedAt ?? 0;
    if (remoteUpdatedAt <= this.lastKnownUpdatedAt) {
      this.storedCid = remoteCid;
      return;
    }

    const remoteVault = await loadFromIpfs(remoteCid, password, "", undefined, jsDerive);
    const merged = mergeVaults(this.vault, remoteVault, this.mergeBase);
    this.vault = merged;
    this.storedCid = remoteCid;
    this.lastKnownUpdatedAt = remoteUpdatedAt;






  }

  async uploadToRemote(ipfs: MockIpfs, password: string): Promise<string> {

    const payloadStr = await encryptVaultPayload(this.vault, password, "", jsDerive);
    const cid = await ipfs.upload(payloadStr);
    const parsed = JSON.parse(payloadStr) as {updatedAt?: number;};
    this.storedCid = cid;
    this.lastKnownUpdatedAt = parsed.updatedAt ?? Date.now();



    return cid;
  }

  localAddEntry(partial: Omit<VaultEntry, "id">): VaultEntry {
    const e = createEntry(partial);
    this.vault = { ...this.vault, entries: [...this.vault.entries, e] };
    return e;
  }

  localUpdateEntry(id: string, updates: Partial<Omit<VaultEntry, "id">>): void {
    this.vault = {
      ...this.vault,
      entries: this.vault.entries.map((e) =>
      e.id === id ? { ...e, ...updates, modifiedAt: updates.modifiedAt ?? e.modifiedAt } : e
      )
    };
  }

  localDeleteEntry(id: string): void {


    this.vault = {
      ...this.vault,
      entries: this.vault.entries.filter((e) => e.id !== id),
      entryTombstones: { ...(this.vault.entryTombstones ?? {}), [id]: Date.now() }
    };
  }
}



describe("cross-device E2E (P2-1)", () => {
  const PASSWORD = "master-password-2026";

  let ipfs: MockIpfs;
  let alice: Device;
  let bob: Device;

  beforeEach(() => {
    ipfs = new MockIpfs();
    (globalThis as any).__mockIpfs = ipfs;
    alice = new Device("alice");
    bob = new Device("bob");
  });

  it("entry added on A appears on B after pull", async () => {
    const e1 = alice.localAddEntry({
      url: "https://github.com",
      username: "alice",
      password: "gh-secret-1",
      modifiedAt: 1000
    });
    const cid = await alice.uploadToRemote(ipfs, PASSWORD);
    await bob.pullFromRemote(ipfs, cid, PASSWORD);
    expect(bob.vault.entries).toHaveLength(1);
    expect(bob.vault.entries[0].id).toBe(e1.id);
    expect(bob.vault.entries[0].username).toBe("alice");
    expect(bob.vault.entries[0].password).toBe("gh-secret-1");
  }, 60_000);

  it("two devices add DIFFERENT entries → both end up in both vaults", async () => {
    const eA = alice.localAddEntry({
      url: "https://a.com",
      username: "alice",
      password: "a-pwd",
      modifiedAt: 1000
    });
    const eB = bob.localAddEntry({
      url: "https://b.com",
      username: "bob",
      password: "b-pwd",
      modifiedAt: 1100
    });
    const cidA = await alice.uploadToRemote(ipfs, PASSWORD);
    const cidB = await bob.uploadToRemote(ipfs, PASSWORD);



    alice.lastKnownUpdatedAt = 0;
    bob.lastKnownUpdatedAt = 0;
    await alice.pullFromRemote(ipfs, cidB, PASSWORD);
    await bob.pullFromRemote(ipfs, cidA, PASSWORD);
    expect(alice.vault.entries).toHaveLength(2);
    expect(bob.vault.entries).toHaveLength(2);
    const aliceIds = alice.vault.entries.map((e) => e.id).sort();
    const bobIds = bob.vault.entries.map((e) => e.id).sort();
    expect(aliceIds).toEqual(bobIds);
    expect(aliceIds).toContain(eA.id);
    expect(aliceIds).toContain(eB.id);
  }, 60_000);

  it("two devices modify DIFFERENT fields → both edits preserved (3-way merge)", async () => {


    const baseEntry: VaultEntry = {
      id: "shared-e1",
      url: "https://shared.com",
      username: "shared-user",
      password: "shared-pwd",
      notes: "shared notes",
      modifiedAt: 1000
    };
    alice.vault = { ...alice.vault, entries: [baseEntry] };
    bob.vault = { ...bob.vault, entries: [baseEntry] };
    const baseCid = await alice.uploadToRemote(ipfs, PASSWORD);
    bob.lastKnownUpdatedAt = 0;
    await bob.pullFromRemote(ipfs, baseCid, PASSWORD);
    alice.lastKnownUpdatedAt = bob.lastKnownUpdatedAt;
    alice.mergeBase = bob.mergeBase = alice.vault;
    alice.storedCid = bob.storedCid = baseCid;



    alice.localUpdateEntry("shared-e1", { notes: "alice notes", modifiedAt: 2000 });
    const cidA = await alice.uploadToRemote(ipfs, PASSWORD);
    bob.localUpdateEntry("shared-e1", { password: "bob-new-pwd", modifiedAt: 2100 });
    const cidB = await bob.uploadToRemote(ipfs, PASSWORD);
    alice.lastKnownUpdatedAt = 0;
    bob.lastKnownUpdatedAt = 0;
    await alice.pullFromRemote(ipfs, cidB, PASSWORD);
    await bob.pullFromRemote(ipfs, cidA, PASSWORD);

    const aFinal = alice.vault.entries.find((e) => e.id === "shared-e1");
    const bFinal = bob.vault.entries.find((e) => e.id === "shared-e1");
    expect(aFinal?.notes).toBe("alice notes");
    expect(aFinal?.password).toBe("bob-new-pwd");
    expect(bFinal?.notes).toBe("alice notes");
    expect(bFinal?.password).toBe("bob-new-pwd");
  }, 90_000);

  it("device A deletes an entry → B drops it (F1 tombstone propagation)", async () => {




    const e1 = alice.localAddEntry({
      url: "https://x.com",
      username: "u",
      password: "p",
      modifiedAt: 1000
    });
    const cid = await alice.uploadToRemote(ipfs, PASSWORD);
    bob.lastKnownUpdatedAt = 0;
    await bob.pullFromRemote(ipfs, cid, PASSWORD);
    expect(bob.vault.entries).toHaveLength(1);


    alice.localDeleteEntry(e1.id);
    const cid2 = await alice.uploadToRemote(ipfs, PASSWORD);
    bob.lastKnownUpdatedAt = 0;
    await bob.pullFromRemote(ipfs, cid2, PASSWORD);

    expect(bob.vault.entries).toHaveLength(0);
    expect(bob.vault.entryTombstones?.[e1.id]).toBeGreaterThan(0);
  }, 60_000);

  it("entry deleted on A but re-created on B is preserved (tombstone clearing)", async () => {
    const e1 = alice.localAddEntry({
      url: "https://y.com",
      username: "u",
      password: "p",
      modifiedAt: 1000
    });
    const cid0 = await alice.uploadToRemote(ipfs, PASSWORD);
    bob.lastKnownUpdatedAt = 0;
    await bob.pullFromRemote(ipfs, cid0, PASSWORD);


    alice.localDeleteEntry(e1.id);
    const cidA = await alice.uploadToRemote(ipfs, PASSWORD);


    bob.vault = {
      ...bob.vault,
      entries: [
      ...bob.vault.entries,
      { ...e1, password: "recreated", modifiedAt: Date.now() + 10_000 }]

    };
    const cidB = await bob.uploadToRemote(ipfs, PASSWORD);

    bob.lastKnownUpdatedAt = 0;
    await bob.pullFromRemote(ipfs, cidA, PASSWORD);

    const bobE1 = bob.vault.entries.find((e) => e.id === e1.id);
    expect(bobE1?.password).toBe("recreated");
    expect(bob.vault.entryTombstones?.[e1.id]).toBeUndefined();
  }, 60_000);

  it("A goes offline, makes 5 edits, comes back → all 5 preserved", async () => {
    const e1 = alice.localAddEntry({
      url: "https://a.com",
      username: "u",
      password: "p",
      modifiedAt: 1000
    });
    const cid0 = await alice.uploadToRemote(ipfs, PASSWORD);
    await bob.pullFromRemote(ipfs, cid0, PASSWORD);
    alice.lastKnownUpdatedAt = bob.lastKnownUpdatedAt;
    alice.mergeBase = bob.mergeBase = alice.vault;
    alice.storedCid = bob.storedCid = cid0;


    alice.localUpdateEntry(e1.id, { username: "edit1", modifiedAt: 2000 });
    alice.localUpdateEntry(e1.id, { password: "p1", modifiedAt: 2100 });
    alice.localUpdateEntry(e1.id, { notes: "n1", modifiedAt: 2200 });
    alice.localAddEntry({
      url: "https://b.com",
      username: "u2",
      password: "p2",
      modifiedAt: 2300
    });
    alice.localUpdateEntry(e1.id, { notes: "n1-updated", modifiedAt: 2400 });


    bob.localUpdateEntry(e1.id, { password: "bob-pwd", modifiedAt: 2500 });
    const cidB = await bob.uploadToRemote(ipfs, PASSWORD);


    await alice.pullFromRemote(ipfs, cidB, PASSWORD);
    const cidA = await alice.uploadToRemote(ipfs, PASSWORD);
    await bob.pullFromRemote(ipfs, cidA, PASSWORD);

    const aliceE1 = alice.vault.entries.find((e) => e.id === e1.id)!;
    const bobE1 = bob.vault.entries.find((e) => e.id === e1.id)!;
    expect(aliceE1.username).toBe("edit1");
    expect(aliceE1.notes).toBe("n1-updated");

    expect(aliceE1.password).toBe("bob-pwd");
    expect(bobE1.username).toBe("edit1");
    expect(bobE1.notes).toBe("n1-updated");
    expect(bobE1.password).toBe("bob-pwd");
    expect(alice.vault.entries).toHaveLength(2);
    expect(bob.vault.entries).toHaveLength(2);
  }, 120_000);

  it("converges after 3 rounds of back-and-forth sync (idempotent)", async () => {
    const e1 = alice.localAddEntry({
      url: "https://a.com",
      username: "u",
      password: "p",
      modifiedAt: 1000
    });
    const cid0 = await alice.uploadToRemote(ipfs, PASSWORD);
    await bob.pullFromRemote(ipfs, cid0, PASSWORD);
    alice.lastKnownUpdatedAt = bob.lastKnownUpdatedAt;
    alice.mergeBase = bob.mergeBase = alice.vault;
    alice.storedCid = bob.storedCid = cid0;

    for (let i = 0; i < 3; i++) {
      alice.localUpdateEntry(e1.id, { password: `alice-r${i}`, modifiedAt: 10000 + i * 10 });
      const cidA = await alice.uploadToRemote(ipfs, PASSWORD);
      await bob.pullFromRemote(ipfs, cidA, PASSWORD);
      bob.localUpdateEntry(e1.id, { password: `bob-r${i}`, modifiedAt: 10000 + i * 10 + 5 });
      const cidB = await bob.uploadToRemote(ipfs, PASSWORD);
      await alice.pullFromRemote(ipfs, cidB, PASSWORD);
    }

    const aliceE1 = alice.vault.entries.find((e) => e.id === e1.id)!;
    const bobE1 = bob.vault.entries.find((e) => e.id === e1.id)!;
    expect(aliceE1.password).toBe(bobE1.password);
    expect(aliceE1.password).toBe("bob-r2");
  }, 180_000);

  it("all payloads use PAYLOAD_VERSION_CURRENT (v4)", async () => {
    alice.localAddEntry({ url: "x", username: "u", password: "p", modifiedAt: 1000 });
    const cid = await alice.uploadToRemote(ipfs, PASSWORD);
    const payload = JSON.parse(await ipfs.fetch(cid));
    expect(payload.version).toBe(PAYLOAD_VERSION_CURRENT);
    expect(payload.version).toBe(4);
  }, 30_000);

  it("rejects payloads with unsupported version (P2-4 contract)", async () => {

    const future: PasswordPayload = {
      ciphertext: "deadbeef",
      nonce: "00",
      salt: "00",
      commitment: "00",
      version: MOBILE_MAX_PAYLOAD_VERSION + 1 as any,
      updatedAt: Date.now()
    };
    const cid = `bafy-future-${Date.now()}`;
    (ipfs as any).store.set(cid, JSON.stringify(future));
    // A newer payload is an update request, not a corrupt vault: the version
    // travels with the refusal so the screen can say what to do.
    await expect(bob.pullFromRemote(ipfs, cid, PASSWORD)).rejects.toMatchObject({
      code: "version-too-new",
      payloadVersion: MOBILE_MAX_PAYLOAD_VERSION + 1
    });
  }, 30_000);

  it("merge is commutative: merge(A,B,base) and merge(B,A,base) converge", () => {
    const baseEntry = {
      ...createEntry({ url: "u", username: "u", password: "p", notes: "n", modifiedAt: 1000 }),
      id: "c1"
    };
    const base: Vault = {
      version: 4,
      createdAt: "2026-01-01T00:00:00Z",
      entries: [baseEntry],
      folders: []
    };
    const local: Vault = {
      ...base,
      entries: [{ ...baseEntry, password: "L", modifiedAt: 2000 }]
    };
    const remote: Vault = {
      ...base,
      entries: [{ ...baseEntry, notes: "R", modifiedAt: 2100 }]
    };
    const fromL = mergeVaults(local, remote, base);
    const fromR = mergeVaults(remote, local, base);
    expect(fromL.entries[0].password).toBe(fromR.entries[0].password);
    expect(fromL.entries[0].notes).toBe(fromR.entries[0].notes);
  });
});