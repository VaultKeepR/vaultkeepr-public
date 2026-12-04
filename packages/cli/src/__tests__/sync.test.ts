import { describe, expect, it } from "vitest";
import { publishVault, pullMerge, saveSyncState, emptySyncState, loadSyncState } from "../sync";
import { openVaultPayload, sealVaultPayload } from "../vault-codec";
import { loadLocalVault, saveLocalVault } from "../vault-store";
import { entry, fakeAccount, fakeIdentity, fakeTransport, fakeVault, tempPaths } from "./helpers";

const KEY = "test-vault-password";

describe("continuous sync", () => {
  it("merges a remote payload into the local vault and records the pointer", async () => {
    const paths = await tempPaths();
    const identity = fakeIdentity();
    const localVault = fakeVault([entry({ id: "local-1", username: "local" })]);
    await saveLocalVault(paths.vaultPath, identity, { vault: localVault, base: null }, 1);

    const remoteVault = fakeVault([entry({ id: "remote-1", username: "remote" })]);
    const remotePayload = await sealVaultPayload(remoteVault, KEY, 5_000);
    const transport = fakeTransport({
      pointerCid: "bafyREMOTE",
      payloads: new Map([["bafyREMOTE", remotePayload]])
    });

    const result = await pullMerge({
      identity,
      paths,
      transport,
      account: fakeAccount(),
      now: () => 6_000
    });

    expect(result.status).toBe("merged");
    expect(result.cid).toBe("bafyREMOTE");
    const merged = await loadLocalVault(paths.vaultPath, identity);
    const ids = (merged?.vault.entries ?? []).map((item) => item.id).sort();
    expect(ids).toEqual(["local-1", "remote-1"]);
    const state = await loadSyncState(paths.syncStatePath, identity.address);
    expect(state.vaultCid).toBe("bafyREMOTE");
    expect(state.lastKnownUpdatedAt).toBe(5_000);
  });

  it("does not fetch again while the pointer is unchanged", async () => {
    const paths = await tempPaths();
    const identity = fakeIdentity();
    await saveLocalVault(paths.vaultPath, identity, { vault: fakeVault(), base: null }, 1);
    const remotePayload = await sealVaultPayload(fakeVault(), KEY, 5_000);
    const transport = fakeTransport({
      pointerCid: "bafySAME",
      payloads: new Map([["bafySAME", remotePayload]])
    });
    await saveSyncState(paths.syncStatePath, {
      ...emptySyncState(identity.address),
      vaultCid: "bafySAME",
      lastKnownUpdatedAt: 5_000
    });

    const result = await pullMerge({ identity, paths, transport, account: fakeAccount() });
    expect(result.status).toBe("up-to-date");
    expect(transport.state.fetches).toBe(0);
  });

  it("reports no-pointer without touching the vault", async () => {
    const paths = await tempPaths();
    const identity = fakeIdentity();
    await saveLocalVault(paths.vaultPath, identity, { vault: fakeVault(), base: null }, 1);
    const transport = fakeTransport({ pointerCid: null });

    const result = await pullMerge({ identity, paths, transport, account: fakeAccount() });
    expect(result.status).toBe("no-pointer");
    expect((await loadLocalVault(paths.vaultPath, identity))?.vault.entries).toHaveLength(0);
  });

  it("publishes an envelope every other client can open, then the pointer", async () => {
    const paths = await tempPaths();
    const identity = fakeIdentity();
    const transport = fakeTransport();
    const vault = fakeVault([entry({ id: "published-1", title: "API key" })]);

    const result = await publishVault(
      { identity, paths, transport, account: fakeAccount(), now: () => 9_000 },
      vault
    );

    expect(result.cid).toBe("bafyUPLOAD1");
    expect(transport.state.published).toEqual([
      { cid: "bafyUPLOAD1", address: identity.address }
    ]);
    const [published] = transport.state.uploaded;
    const opened = await openVaultPayload(published, identity, { account: fakeAccount() });
    expect(opened.format).toBe("legacy");
    expect(opened.vault.entries.map((item) => item.id)).toEqual(["published-1"]);
    expect(opened.updatedAt).toBe(9_000);

    const state = await loadSyncState(paths.syncStatePath, identity.address);
    expect(state.lastPublishAt).toBe(9_000);
    expect(state.lastKnownUpdatedAt).toBe(9_000);
  });

  it("keeps a local edit when the remote did not touch the same entry (three-way merge)", async () => {
    const paths = await tempPaths();
    const identity = fakeIdentity();
    const baseVault = fakeVault([
      entry({ id: "shared", password: "original", modifiedAt: 100 })
    ]);
    const localVault = fakeVault([
      entry({ id: "shared", password: "local-edit", modifiedAt: 200 }),
      entry({ id: "local-only" })
    ]);
    await saveLocalVault(paths.vaultPath, identity, { vault: localVault, base: baseVault }, 1);

    const remoteVault = fakeVault([
      entry({ id: "shared", password: "original", modifiedAt: 100 }),
      entry({ id: "remote-only" })
    ]);
    const remotePayload = await sealVaultPayload(remoteVault, KEY, 7_000);
    const transport = fakeTransport({
      pointerCid: "bafyREMOTE2",
      payloads: new Map([["bafyREMOTE2", remotePayload]])
    });

    await pullMerge({ identity, paths, transport, account: fakeAccount(), now: () => 8_000 });
    const merged = await loadLocalVault(paths.vaultPath, identity);
    const byId = new Map((merged?.vault.entries ?? []).map((item) => [item.id, item]));
    expect(byId.get("shared")?.password).toBe("local-edit");
    expect(byId.has("local-only")).toBe(true);
    expect(byId.has("remote-only")).toBe(true);
  });

  it("surfaces a refused pointer read and keeps the local vault usable", async () => {
    const paths = await tempPaths();
    const identity = fakeIdentity();
    await saveLocalVault(paths.vaultPath, identity, { vault: fakeVault([entry({ id: "kept" })]), base: null }, 1);
    const transport = fakeTransport({ failPointer: new Error("HTTP 401") });

    await expect(
      pullMerge({ identity, paths, transport, account: fakeAccount() })
    ).rejects.toThrow(/HTTP 401/);
    const state = await loadSyncState(paths.syncStatePath, identity.address);
    expect(state.lastError).toContain("HTTP 401");
    expect((await loadLocalVault(paths.vaultPath, identity))?.vault.entries).toHaveLength(1);
  });
});