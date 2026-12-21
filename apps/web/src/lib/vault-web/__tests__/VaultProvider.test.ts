// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Vault, VaultEntry } from "@vaultkeepr/core";

vi.mock("../cryptoOrchestration", () => ({
  createVaultWithPassword: vi.fn(async () => ({
    masterKey: new Uint8Array(32).fill(1),
    vault: makeVault([entry("a", "original", "pw-original")]),
    payloadJson: JSON.stringify({ version: 2 }),
    kdfSaltHex: "aa".repeat(16)
  })),
  unlockVaultWithPassword: vi.fn(async () => ({
    masterKey: new Uint8Array(32).fill(2),
    vault: makeVault([entry("a", "original", "pw-original")])
  })),
  reEncryptVault: vi.fn(async (vault: unknown) => ({ vault, blob: {} })),
  importVaultFromPair: vi.fn(async (_kp: unknown, _enc: unknown, _src: unknown, overrideVault?: Vault) => ({
    masterKey: new Uint8Array(32).fill(3),
    vault: overrideVault ?? makeVault([entry("a", "original", "pw-original")]),
    payloadJson: JSON.stringify({ version: 2 }),
    kdfSaltHex: "bb".repeat(16),
    pairWalletAddress: "0xwallet"
  }))
}));

vi.mock("../syncIdentity", () => ({
  resolveLocalIdentity: vi.fn(),
  resolvePairedIdentity: vi.fn(),
  signSyncMessage: vi.fn(async () => ({ signature: "sig", message: "msg" }))
}));

vi.mock("../keyJoin", () => ({
  createJoinCode: vi.fn(async (secretKey: string) => `code-${secretKey.slice(0, 8)}`),
  receiveJoinCode: vi.fn(async () => ({ ok: false, reason: "invalid_code" }))
}));

vi.mock("../prf", () => ({
  derivePrfKey: vi.fn(async () => new Uint8Array(32).fill(9)),
  derivePrfKeyForCredential: vi.fn(async () => new Uint8Array(32).fill(7)),
  enrollPrfCredential: vi.fn(async () => "test-cred-id"),
  getPrfSalt: vi.fn(() => new Uint8Array(32)),
  detectPrfDeviceKey: vi.fn(() => "settingsPrfTouchId")
}));

vi.mock("../prfCrypto", () => ({
  encryptPasswordForPrf: vi.fn(async (_password: string, _prfKey: string, credentialId: string) =>
    JSON.stringify({ v: 2, s: "cw", n: "nonce", c: "ct", kid: credentialId })
  ),
  decryptPasswordFromPrf: vi.fn(async () => "pair-password"),
  isPrfEncryptedBlob: vi.fn(() => true)
}));

vi.mock("../syncPayload", () => ({
  buildSyncPayload: vi.fn(async (_secret: string, vault: unknown) => ({
    payloadStr: JSON.stringify({ vault }),
    updatedAt: 3000
  })),
  decryptSyncPayload: vi.fn(async (_secret: string, raw: string) => ({
    vault: JSON.parse(raw).vault,
    updatedAt: 2000
  }))
}));

const syncClientState = {
  remote: { cid: null as string | null, updatedAt: null as number | null },
  downloads: [] as string[],
  uploads: [] as string[]
};

vi.mock("../syncClient", () => ({
  fetchRemoteVaultCid: vi.fn(async () => ({ ...syncClientState.remote })),
  downloadRemoteVault: vi.fn(async () => syncClientState.downloads.shift() ?? "{}"),
  publishVaultSync: vi.fn(async (payloadStr: string) => {
    syncClientState.uploads.push(payloadStr);
    return { cid: `cid-${syncClientState.uploads.length}`, updatedAt: 1000 * syncClientState.uploads.length };
  })
}));

import { resolveLocalIdentity, resolvePairedIdentity } from "../syncIdentity";
import { publishVaultSync, fetchRemoteVaultCid as fetchRemoteVaultCidMock, downloadRemoteVault as downloadRemoteVaultMock } from "../syncClient";
import { buildSyncPayload, decryptSyncPayload } from "../syncPayload";
import { createJoinCode as prepareJoinCode } from "../keyJoin";
import { deriveWebLocalIdentityAccountFromSecretKey } from "../webLocalIdentity";
import type { JoinCodeOutcome } from "../VaultProvider";
import type { SyncIdentity } from "../syncIdentity";
import { createVaultWithPassword, unlockVaultWithPassword } from "../cryptoOrchestration";
import { decryptPasswordFromPrf, encryptPasswordForPrf } from "../prfCrypto";
import { derivePrfKeyForCredential, enrollPrfCredential } from "../prf";
import {
  derivePairSecret,
  encryptForPair,
  generatePairKeypair,
  getHiddenWalletFromPassword,
  getHiddenWalletFromSecretKey
} from "@vaultkeepr/core";
import type { VaultProvider as TVaultProvider } from "../VaultProvider";
import { KeyJoinPanel } from "@/app/vault/screens/KeyJoinPanel";
import { VaultLocaleProvider } from "@/app/vault/i18n";
import type { useVault as TUseVault } from "../useVault";
import type { fetchRemoteVaultCid as TFetchRemoteVaultCid } from "../syncClient";

let VaultProvider: typeof TVaultProvider;
let useVault: typeof TUseVault;
let fetchRemoteVaultCid: typeof TFetchRemoteVaultCid;

beforeAll(async () => {
  (globalThis as { React?: unknown }).React = React;
  ({ VaultProvider } = await import("../VaultProvider"));
  ({ useVault } = await import("../useVault"));
  ({ fetchRemoteVaultCid } = await import("../syncClient"));
});

function entry(id: string, username: string, password: string): VaultEntry {
  return { id, url: `https://${id}.test`, username, password, modifiedAt: 10 };
}

function makeVault(entries: VaultEntry[]): Vault {
  return {
    version: 2,
    createdAt: "2026-01-01T00:00:00.000Z",
    entries,
    folders: [],
    documents: [],
    cloudFiles: [],
    cloudFolders: []
  };
}

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void };

function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function identity(address: string): SyncIdentity {
  return {
    account: { signMessage: async () => "sig" } as unknown as SyncIdentity["account"],
    address,
    source: "local"
  };
}

function resetSyncPayloadMocks(): void {
  (buildSyncPayload as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (_secret: string, vault: unknown) => ({
    payloadStr: JSON.stringify({ vault }),
    updatedAt: 3000
  }));
  (decryptSyncPayload as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (_secret: string, raw: string) => {
    const parsed = JSON.parse(raw) as { vault?: unknown };
    if (!parsed || typeof parsed !== "object" || !("vault" in parsed)) throw new Error("sync-payload-invalid");
    return { vault: parsed.vault, updatedAt: 2000, openedWith: "secretKey" };
  });
}

function installAddressSyncBackend(): Map<string, { cid: string; payload: string }> {
  const remoteByAddress = new Map<string, { cid: string; payload: string }>();
  let cidSeq = 0;
  (fetchRemoteVaultCidMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (address: string) => {
    const entry = remoteByAddress.get(address.toLowerCase());
    return entry ? { cid: entry.cid, updatedAt: 1000 } : { cid: null, updatedAt: null };
  });
  (downloadRemoteVaultMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (cid: string) => {
    for (const entry of remoteByAddress.values()) if (entry.cid === cid) return entry.payload;
    throw new Error(`storage-fetch-failed-404`);
  });
  (publishVaultSync as unknown as ReturnType<typeof vi.fn>).mockImplementation(
    async (payloadStr: string, address: string) => {
      cidSeq += 1;
      const cid = `cid-${cidSeq}`;
      remoteByAddress.set(address.toLowerCase(), { cid, payload: payloadStr });
      return { cid, updatedAt: 1000 * cidSeq };
    }
  );
  return remoteByAddress;
}

async function seedVaultWithSecretKey(secretKey = "ab".repeat(32)): Promise<void> {
  await deriveWebLocalIdentityAccountFromSecretKey(secretKey);
  const createdVault = { ...makeVault([entry("a", "original", "pw-original")]), secretKey };
  (createVaultWithPassword as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => ({
    masterKey: new Uint8Array(32).fill(4),
    vault: createdVault,
    payloadJson: JSON.stringify({ version: 2 }),
    kdfSaltHex: "cc".repeat(16),
    secretKey
  }));
  await renderProvider();
  await act(async () => {
    await captured.current!.createWithPassword("password");
  });
}

const captured: { current: ReturnType<typeof useVault> | null } = { current: null };

function Probe(): React.ReactElement {
  captured.current = useVault();
  return React.createElement("div");
}

let container: HTMLDivElement;
let root: Root;

async function renderProvider(extra?: React.ReactNode): Promise<void> {
  container = document.createElement("div");
  document.body.appendChild(container);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(VaultProvider, {
        storeKind: "memory",
        children: React.createElement(
          React.Fragment,
          null,
          React.createElement(Probe),
          extra
        )
      })
    );
  });
}

async function flushTurns(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function waitForCondition(check: () => boolean, timeoutMs = 30_000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error("waitForCondition timeout");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  syncClientState.remote = { cid: null, updatedAt: null };
  syncClientState.downloads = [];
  syncClientState.uploads = [];
  captured.current = null;
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  document.body.innerHTML = "";
});

describe("VaultProvider sync ownership", () => {
  it("invalidates an unlocked session revision even when the same identity returns", async () => {
    const owner = "0x1111111111111111111111111111111111111111";
    const currentIdentity = identity(owner);
    currentIdentity.account.address = owner;
    (resolveLocalIdentity as unknown as ReturnType<typeof vi.fn>).mockReturnValue(currentIdentity);
    await renderProvider();
    await act(async () => { await captured.current!.createWithPassword("password"); });
    const current = captured.current!;
    const before = current.getSessionRevision();
    const address = current.getSyncIdentityAccount()?.address;
    expect(address).toBe(owner);
    await act(async () => {
      current.lock();
      expect(current.getSessionRevision()).toBeGreaterThan(before);
      await current.unlockWithPassword("password");
    });
    await flushTurns();
    expect(captured.current!.getSyncIdentityAccount()?.address).toBe(address);
    expect(current.getSessionRevision()).toBeGreaterThan(before);
  });

  it("exposes a persistent pending/saved/failed backup status", async () => {
    (resolveLocalIdentity as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => identity("0xaaa"));
    await renderProvider();
    await act(async () => {
      await captured.current!.createWithPassword("password");
    });
    expect(captured.current!.backupStatus).toBe("pending");

    await act(async () => {
      await captured.current!.syncNow();
    });
    expect(captured.current!.backupStatus).toBe("saved");

    const local = captured.current!.state.vault!;
    await act(async () => {
      await captured.current!.saveVault({ ...local, entries: [{ ...local.entries[0], password: "pw-new", modifiedAt: 30 }] });
    });
    expect(captured.current!.backupStatus).toBe("pending");

    (publishVaultSync as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("sync-upload-failed-503"));
    await act(async () => {
      await captured.current!.syncNow();
    });
    expect(captured.current!.backupStatus).toBe("failed");
  });

  it("first publish without remote cid records the sync base for later merges", async () => {
    (resolveLocalIdentity as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => identity("0xaaa"));
    await renderProvider();
    await act(async () => {
      await captured.current!.createWithPassword("password");
    });

    await act(async () => {
      await captured.current!.syncNow();
    });
    expect(syncClientState.uploads).toHaveLength(1);

    const local = captured.current!.state.vault!;
    const localEdited = {
      ...local,
      entries: [{ ...local.entries[0], password: "pw-local", modifiedAt: 20 }]
    };
    await act(async () => {
      await captured.current!.saveVault(localEdited);
    });

    const remoteVault = {
      ...local,
      entries: [{ ...local.entries[0], username: "remote", modifiedAt: 20 }]
    };
    syncClientState.remote = { cid: "cid-remote", updatedAt: 5000 };
    syncClientState.downloads.push(JSON.stringify({ vault: remoteVault }));

    await act(async () => {
      await captured.current!.syncNow();
    });

    const merged = captured.current!.state.vault!;
    const mergedEntry = merged.entries.find((e) => e.id === "a");
    expect(mergedEntry?.password).toBe("pw-local");
    expect(mergedEntry?.username).toBe("remote");
  });

  it("stale generation does not repopulate the sync owner after lock", async () => {
    const staleDeferred = deferred<SyncIdentity>();
    (resolvePairedIdentity as unknown as ReturnType<typeof vi.fn>)
      .mockImplementationOnce(async () => ({ ...identity("0xaaa"), source: "paired-argon2id" as const }))
      .mockImplementationOnce(() => staleDeferred.promise)
      .mockImplementationOnce(async () => ({ ...identity("0xbbb"), source: "paired-argon2id" as const }));

    const receiverKp = generatePairKeypair();
    const sourceKp = generatePairKeypair();
    const shared = derivePairSecret(sourceKp.privateKey, receiverKp.publicKeyHex);
    const pairPayload = {
      version: 1 as const,
      vault: makeVault([entry("a", "original", "pw-original")]),
      masterPassword: "pair-password",
      authType: "password" as const,
      walletAddress: "0xwallet",
      secretKey: "pair-secret-key",
      transferredAt: 1
    };
    const encrypted = encryptForPair(JSON.stringify(pairPayload), shared);

    await renderProvider();
    await act(async () => {
      captured.current!.consumePairResult(receiverKp, encrypted, sourceKp.publicKeyHex);
    });
    await flushTurns();

    await act(async () => {
      captured.current!.unlockWithPassword("pair-password");
    });
    await flushTurns();

    await act(async () => {
      captured.current!.lock();
    });

    await act(async () => {
      captured.current!.unlockWithPassword("pair-password");
    });
    await flushTurns();

    await act(async () => {
      staleDeferred.resolve({ ...identity("0xaaa"), source: "paired-argon2id" as const });
    });
    await flushTurns();

    await act(async () => {
      await captured.current!.syncNow();
    });
    await flushTurns();

    const calls = (fetchRemoteVaultCid as unknown as ReturnType<typeof vi.fn>).mock.calls as Array<[string]>;
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[calls.length - 1][0]).toBe("0xbbb");
  });

  it("pair merge adoption resolves the sync owner to the sender identity", async () => {
    (resolvePairedIdentity as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => ({
      ...identity("0xwallet"),
      source: "paired-argon2id" as const
    }));

    const receiverKp = generatePairKeypair();
    const sourceKp = generatePairKeypair();
    const shared = derivePairSecret(sourceKp.privateKey, receiverKp.publicKeyHex);
    const pairPayload = {
      version: 1 as const,
      vault: makeVault([entry("remote", "original", "pw-remote")]),
      masterPassword: "pair-password",
      authType: "password" as const,
      walletAddress: "0xwallet",
      secretKey: "pair-secret-key",
      transferredAt: 1
    };
    const encrypted = encryptForPair(JSON.stringify(pairPayload), shared);
    const mergedVault = {
      ...makeVault([entry("local", "original", "pw-local"), entry("remote", "original", "pw-remote")]),
      secretKey: "pair-secret-key"
    };

    await renderProvider();
    await act(async () => {
      await captured.current!.createWithPassword("password");
    });

    let adopted: boolean | null = null;
    await act(async () => {
      adopted = await captured.current!.consumePairMergeResult(mergedVault, receiverKp, encrypted, sourceKp.publicKeyHex);
    });
    await flushTurns();

    expect(adopted).toBe(true);
    expect(resolvePairedIdentity).toHaveBeenCalledWith("pair-password", "pair-secret-key", "0xwallet");

    await act(async () => {
      await captured.current!.syncNow();
    });
    await flushTurns();

    const calls = (fetchRemoteVaultCid as unknown as ReturnType<typeof vi.fn>).mock.calls as Array<[string]>;
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[calls.length - 1][0]).toBe("0xwallet");
    expect(captured.current!.state.vault!.secretKey).toBe("pair-secret-key");
  });

  it("web-created vaults resolve the sync owner through the secret-key-only identity (PRF priority)", async () => {
    const secretKey = "ab".repeat(32);
    const createdVault = { ...makeVault([entry("a", "original", "pw-original")]), secretKey };
    (createVaultWithPassword as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => ({
      masterKey: new Uint8Array(32).fill(4),
      vault: createdVault,
      payloadJson: JSON.stringify({ version: 2 }),
      kdfSaltHex: "cc".repeat(16),
      secretKey
    }));

    await renderProvider();
    await act(async () => {
      await captured.current!.createWithPassword("password");
    });

    const core = await getHiddenWalletFromSecretKey(secretKey);
    const passwordDerived = await getHiddenWalletFromPassword("password", secretKey);
    await act(async () => {
      await captured.current!.syncNow();
    });

    const calls = (fetchRemoteVaultCid as unknown as ReturnType<typeof vi.fn>).mock.calls as Array<[string]>;
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[calls.length - 1][0].toLowerCase()).toBe(core.address.toLowerCase());
    expect(calls[calls.length - 1][0].toLowerCase()).not.toBe(passwordDerived.address.toLowerCase());
    expect(resolveLocalIdentity).not.toHaveBeenCalled();
  }, 60_000);

  it("enrolls a passkey wrapping the real master password and unlocks through it", async () => {
    (resolvePairedIdentity as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => ({
      ...identity("0xwallet"),
      source: "paired-argon2id" as const
    }));

    const receiverKp = generatePairKeypair();
    const sourceKp = generatePairKeypair();
    const shared = derivePairSecret(sourceKp.privateKey, receiverKp.publicKeyHex);
    const pairPayload = {
      version: 1 as const,
      vault: makeVault([entry("a", "original", "pw-original")]),
      masterPassword: "pair-password",
      authType: "password" as const,
      walletAddress: "0xwallet",
      secretKey: "pair-secret-key",
      transferredAt: 1
    };
    const encrypted = encryptForPair(JSON.stringify(pairPayload), shared);

    await renderProvider();
    await act(async () => {
      await captured.current!.consumePairResult(receiverKp, encrypted, sourceKp.publicKeyHex);
    });
    await flushTurns();

    await act(async () => {
      await captured.current!.enrollPasswordPasskey();
    });
    expect(enrollPrfCredential).toHaveBeenCalledTimes(1);
    expect(encryptPasswordForPrf).toHaveBeenCalledWith("pair-password", "07".repeat(32), "test-cred-id");

    await act(async () => {
      captured.current!.lock();
    });
    await act(async () => {
      await captured.current!.unlockWithPrf();
    });
    await flushTurns();

    expect(decryptPasswordFromPrf).toHaveBeenCalledWith(expect.any(String), "07".repeat(32), "test-cred-id");
    const unlockCalls = (unlockVaultWithPassword as unknown as ReturnType<typeof vi.fn>).mock.calls as Array<
      [string, string, string]
    >;
    const lastUnlock = unlockCalls[unlockCalls.length - 1];
    expect(lastUnlock[1]).toBe("pair-password");
    expect(lastUnlock[2]).toBe("bb".repeat(16));
    expect(resolvePairedIdentity).toHaveBeenLastCalledWith("pair-password", "pair-secret-key", "0xwallet");
    const ownerCalls = (fetchRemoteVaultCid as unknown as ReturnType<typeof vi.fn>).mock.calls as Array<[string]>;
    expect(ownerCalls.length).toBeGreaterThan(0);
    expect(ownerCalls[ownerCalls.length - 1][0]).toBe("0xwallet");
  });

  it("keeps web-created prf vaults deriving the session secret from the prf key", async () => {
    (resolveLocalIdentity as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => identity("0xprf-local"));

    await renderProvider();
    await act(async () => {
      await captured.current!.createWithPrf("cred-1");
    });
    await flushTurns();

    await act(async () => {
      captured.current!.lock();
    });
    await act(async () => {
      await captured.current!.unlockWithPrf();
    });
    await flushTurns();

    expect(derivePrfKeyForCredential).not.toHaveBeenCalled();
    const unlockCalls = (unlockVaultWithPassword as unknown as ReturnType<typeof vi.fn>).mock.calls as Array<
      [string, string, string]
    >;
    const lastUnlock = unlockCalls[unlockCalls.length - 1];
    expect(lastUnlock[1]).toBe("09".repeat(32));
    expect(resolvePairedIdentity).not.toHaveBeenCalled();
    const ownerCalls = (fetchRemoteVaultCid as unknown as ReturnType<typeof vi.fn>).mock.calls as Array<[string]>;
    expect(ownerCalls.length).toBeGreaterThan(0);
    expect(ownerCalls[ownerCalls.length - 1][0]).toBe("0xprf-local");
  }, 60_000);

  it("repairs a legacy paired account on sync with pairSecretKey, password unlock and passkey still work", async () => {
    (resolvePairedIdentity as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => ({
      ...identity("0xwallet"),
      source: "paired-secretkey" as const
    }));

    const receiverKp = generatePairKeypair();
    const sourceKp = generatePairKeypair();
    const shared = derivePairSecret(sourceKp.privateKey, receiverKp.publicKeyHex);
    const legacyVault = makeVault([entry("a", "original", "pw-original")]);
    const pairPayload = {
      version: 1 as const,
      vault: legacyVault,
      masterPassword: "pair-password",
      authType: "password" as const,
      walletAddress: "0xwallet",
      secretKey: "pair-secret-key",
      transferredAt: 1
    };
    const encrypted = encryptForPair(JSON.stringify(pairPayload), shared);
    syncClientState.remote = { cid: "cid-legacy", updatedAt: 100 };
    syncClientState.downloads.push(JSON.stringify({ vault: legacyVault, updatedAt: 2000 }));

    await renderProvider();
    await act(async () => {
      await captured.current!.consumePairResult(receiverKp, encrypted, sourceKp.publicKeyHex);
    });
    await flushTurns();

    const buildCalls = (buildSyncPayload as unknown as ReturnType<typeof vi.fn>).mock.calls as unknown[][];
    expect(buildCalls.length).toBeGreaterThan(0);
    expect(buildCalls[buildCalls.length - 1][2]).toBe("pair-secret-key");
    const decryptCalls = (decryptSyncPayload as unknown as ReturnType<typeof vi.fn>).mock.calls as unknown[][];
    expect(decryptCalls.some((call) => call[0] === "pair-password" && call[2] === "pair-secret-key")).toBe(true);

    // Password unlock keeps opening the legacy vault and resyncs with the account key candidate.
    await act(async () => {
      captured.current!.lock();
    });
    syncClientState.downloads.push(JSON.stringify({ vault: legacyVault, updatedAt: 2000 }));
    await act(async () => {
      captured.current!.unlockWithPassword("pair-password");
    });
    await flushTurns();
    const unlockDecryptCalls = (decryptSyncPayload as unknown as ReturnType<typeof vi.fn>).mock.calls as unknown[][];
    expect(unlockDecryptCalls.some((call) => call[0] === "pair-password" && call[2] === "pair-secret-key")).toBe(true);

    // Passkey unlock path still runs with the same account key candidate.
    (resolvePairedIdentity as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => ({
      ...identity("0xwallet"),
      source: "paired-secretkey" as const
    }));
    await act(async () => {
      captured.current!.lock();
    });
    syncClientState.downloads.push(JSON.stringify({ vault: legacyVault, updatedAt: 2000 }));
    await act(async () => {
      captured.current!.unlockWithPrf();
    });
    await flushTurns();
    const prfDecryptCalls = (decryptSyncPayload as unknown as ReturnType<typeof vi.fn>).mock.calls as unknown[][];
    expect(prfDecryptCalls.some((call) => call[2] === "pair-secret-key")).toBe(true);
  }, 60_000);

  it("refuses a join code when the published payload cannot be verified with the code key", async () => {
    const secretKey = "ab".repeat(32);
    const createdVault = { ...makeVault([entry("a", "original", "pw-original")]), secretKey };
    (createVaultWithPassword as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => ({
      masterKey: new Uint8Array(32).fill(4),
      vault: createdVault,
      payloadJson: JSON.stringify({ version: 2 }),
      kdfSaltHex: "cc".repeat(16),
      secretKey
    }));
    let cidCalls = 0;
    (fetchRemoteVaultCidMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      cidCalls += 1;
      if (cidCalls === 1) return { cid: null, updatedAt: null };
      return { cid: "cid-unverifiable", updatedAt: 1000 };
    });
    (downloadRemoteVaultMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (cid: string) =>
      cid === "cid-unverifiable" ? "not-json" : "{}"
    );
    (decryptSyncPayload as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (_secret: string, raw: string) => {
      if (raw === "not-json") throw new Error("sync-payload-invalid");
      return { vault: JSON.parse(raw).vault, updatedAt: 2000 };
    });

    await renderProvider();
    await act(async () => {
      await captured.current!.createWithPassword("password");
    });
    let outcome: unknown = null;
    await act(async () => {
      outcome = await captured.current!.createJoinCode();
    });
    expect(outcome).toEqual({ ok: false, reason: "payload_unverified" });
    expect(prepareJoinCode).not.toHaveBeenCalled();
  }, 60_000);

  it("waits for an in-flight auto-sync before forcing the join-code sync", async () => {
    const secretKey = "ab".repeat(32);
    await seedVaultWithSecretKey(secretKey);
    resetSyncPayloadMocks();
    let remoteCid: string | null = null;
    let remotePayload = "";
    const gate = deferred<void>();
    let startedResolve!: () => void;
    const started = new Promise<void>((resolve) => {
      startedResolve = resolve;
    });
    (fetchRemoteVaultCidMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => ({
      cid: remoteCid,
      updatedAt: remoteCid ? 1000 : null
    }));
    (downloadRemoteVaultMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (cid: string) => {
      if (cid !== remoteCid) throw new Error("storage-fetch-failed-502");
      return remotePayload;
    });
    (publishVaultSync as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (payloadStr: string) => {
      startedResolve();
      await gate.promise;
      remotePayload = payloadStr;
      remoteCid = "cid-inflight";
      return { cid: "cid-inflight", updatedAt: 1000 };
    });

    let syncPromise!: Promise<void>;
    let joinPromise!: Promise<JoinCodeOutcome>;
    await act(async () => {
      syncPromise = captured.current!.syncNow();
      await started;
      joinPromise = captured.current!.createJoinCode();
    });
    const early = await Promise.race([
      joinPromise.then((outcome) => outcome),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 400))
    ]);
    let outcome: JoinCodeOutcome | null = early;
    await act(async () => {
      gate.resolve();
      await syncPromise;
      outcome = early ?? (await joinPromise);
    });
    expect(outcome).toEqual({ ok: true, code: expect.any(String) });
  }, 60_000);

  it("waits for the passkey unlock sync-owner resolution before comparing addresses", async () => {
    const secretKey = "ab".repeat(32);
    const derived = await deriveWebLocalIdentityAccountFromSecretKey(secretKey);
    resetSyncPayloadMocks();
    installAddressSyncBackend();
    const receiverKp = generatePairKeypair();
    const sourceKp = generatePairKeypair();
    const shared = derivePairSecret(sourceKp.privateKey, receiverKp.publicKeyHex);
    const pairPayload = {
      version: 1 as const,
      vault: makeVault([entry("a", "original", "pw-original")]),
      masterPassword: "pair-password",
      authType: "password" as const,
      walletAddress: derived.address,
      secretKey,
      transferredAt: 1
    };
    const encrypted = encryptForPair(JSON.stringify(pairPayload), shared);
    const identityDeferred = deferred<SyncIdentity>();
    (resolvePairedIdentity as unknown as ReturnType<typeof vi.fn>)
      .mockImplementationOnce(async () => ({ ...identity(derived.address), source: "paired-secretkey" as const }))
      .mockImplementationOnce(() => identityDeferred.promise);

    await renderProvider();
    await act(async () => {
      await captured.current!.consumePairResult(receiverKp, encrypted, sourceKp.publicKeyHex);
    });
    await flushTurns();
    await act(async () => {
      await captured.current!.enrollPasswordPasskey();
    });
    await act(async () => {
      captured.current!.lock();
    });
    await act(async () => {
      captured.current!.unlockWithPrf();
    });
    const joinPromise = captured.current!.createJoinCode();
    await new Promise((resolve) => setTimeout(resolve, 150));
    let outcome: JoinCodeOutcome | null = null;
    await act(async () => {
      identityDeferred.resolve({ ...identity(derived.address), source: "paired-secretkey" as const });
      outcome = await joinPromise;
    });
    await flushTurns();
    expect(outcome).toEqual({ ok: true, code: expect.any(String) });
  }, 60_000);

  it("uses the account-key identity the joiner reads for a legitimate paired vault", async () => {
    const secretKey = "ab".repeat(32);
    const derived = await deriveWebLocalIdentityAccountFromSecretKey(secretKey);
    resetSyncPayloadMocks();
    const remoteByAddress = installAddressSyncBackend();
    const legacyAddress = "0x1111111111111111111111111111111111111111";
    (resolvePairedIdentity as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => ({
      ...identity(legacyAddress),
      source: "paired-argon2id" as const
    }));
    const receiverKp = generatePairKeypair();
    const sourceKp = generatePairKeypair();
    const shared = derivePairSecret(sourceKp.privateKey, receiverKp.publicKeyHex);
    const pairPayload = {
      version: 1 as const,
      vault: makeVault([entry("a", "original", "pw-original")]),
      masterPassword: "pair-password",
      authType: "password" as const,
      walletAddress: legacyAddress,
      secretKey,
      transferredAt: 1
    };
    const encrypted = encryptForPair(JSON.stringify(pairPayload), shared);
    await renderProvider();
    await act(async () => {
      await captured.current!.consumePairResult(receiverKp, encrypted, sourceKp.publicKeyHex);
    });
    await flushTurns();
    let outcome: JoinCodeOutcome | null = null;
    await act(async () => {
      outcome = await captured.current!.createJoinCode();
    });
    expect(outcome).toEqual({ ok: true, code: expect.any(String) });
    const fetchCalls = (fetchRemoteVaultCidMock as unknown as ReturnType<typeof vi.fn>).mock.calls as Array<[string]>;
    expect(fetchCalls.some(([address]) => address.toLowerCase() === derived.address.toLowerCase())).toBe(true);
    expect(remoteByAddress.has(legacyAddress.toLowerCase())).toBe(true);
    expect(fetchCalls[fetchCalls.length - 1][0].toLowerCase()).toBe(derived.address.toLowerCase());
  }, 60_000);

  it("retries a transient read-back lag after publishing before issuing the code", async () => {
    const secretKey = "ab".repeat(32);
    await seedVaultWithSecretKey(secretKey);
    resetSyncPayloadMocks();
    let remoteCid: string | null = null;
    let remotePayload = "";
    let downloads = 0;
    (fetchRemoteVaultCidMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => ({
      cid: remoteCid,
      updatedAt: remoteCid ? 1000 : null
    }));
    (downloadRemoteVaultMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (cid: string) => {
      if (cid !== remoteCid) throw new Error("storage-fetch-failed-404");
      downloads += 1;
      if (downloads === 1) throw new Error("storage-fetch-failed-502");
      return remotePayload;
    });
    (publishVaultSync as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (payloadStr: string) => {
      remotePayload = payloadStr;
      remoteCid = "cid-lag";
      return { cid: "cid-lag", updatedAt: 1000 };
    });

    let outcome: JoinCodeOutcome | null = null;
    await act(async () => {
      outcome = await captured.current!.createJoinCode();
    });
    expect(outcome).toEqual({ ok: true, code: expect.any(String) });
    expect(downloads).toBeGreaterThanOrEqual(2);
  }, 60_000);

  it("retries a transient pointer lag before issuing the code", async () => {
    const secretKey = "ab".repeat(32);
    await seedVaultWithSecretKey(secretKey);
    resetSyncPayloadMocks();
    let remoteCid: string | null = null;
    let remotePayload = "";
    let lagged = false;
    (fetchRemoteVaultCidMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      if (remoteCid && !lagged) {
        lagged = true;
        return { cid: null, updatedAt: null };
      }
      return { cid: remoteCid, updatedAt: remoteCid ? 1000 : null };
    });
    (downloadRemoteVaultMock as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (cid: string) => {
      if (cid !== remoteCid) throw new Error("storage-fetch-failed-404");
      return remotePayload;
    });
    (publishVaultSync as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (payloadStr: string) => {
      remotePayload = payloadStr;
      remoteCid = "cid-pointer-lag";
      return { cid: "cid-pointer-lag", updatedAt: 1000 };
    });

    let outcome: JoinCodeOutcome | null = null;
    await act(async () => {
      outcome = await captured.current!.createJoinCode();
    });
    expect(outcome).toEqual({ ok: true, code: expect.any(String) });
    expect(lagged).toBe(true);
  }, 60_000);

  it.each([
    ["uppercase hex", "0123456789ABCDEF".repeat(4)],
    ["text account key", "x".repeat(32)],
    ["export JSON account key", '{"iv":"' + "A".repeat(24) + '","data":"' + "B".repeat(260) + '"}']
  ])("creates a join code from Settings > Sync for a historical %s account key", async (_label, secretKey) => {
    resetSyncPayloadMocks();
    const remoteByAddress = installAddressSyncBackend();
    const createdVault = { ...makeVault([entry("a", "original", "pw-original")]), secretKey };
    (createVaultWithPassword as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => ({
      masterKey: new Uint8Array(32).fill(4),
      vault: createdVault,
      payloadJson: JSON.stringify({ version: 2 }),
      kdfSaltHex: "cc".repeat(16),
      secretKey
    }));
    window.localStorage.removeItem("vk-vault-locale");
    await renderProvider(
      React.createElement(VaultLocaleProvider, null, React.createElement(KeyJoinPanel))
    );
    await act(async () => {
      await captured.current!.createWithPassword("password");
    });
    const expectedAddress = (await getHiddenWalletFromSecretKey(secretKey)).address;
    await act(async () => {
      (container.querySelector('[data-testid="key-join-generate"]') as HTMLButtonElement).click();
    });
    await waitForCondition(
      () =>
        container.querySelector('[data-testid="key-join-code"]') !== null ||
        container.querySelector('[data-testid="key-join-error"]') !== null
    );
    expect(container.querySelector('[data-testid="key-join-error"]')).toBeNull();
    expect(container.querySelector('[data-testid="key-join-code"]')?.textContent).toBe(
      `code-${secretKey.slice(0, 8)}`
    );
    const seenKey = (prepareJoinCode as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0];
    expect(seenKey).toBe(secretKey);
    expect(remoteByAddress.has(expectedAddress.toLowerCase())).toBe(true);
  }, 60_000);

  it("reports an unusable account-key format separately from a generic failure", async () => {
    resetSyncPayloadMocks();
    const createdVault = { ...makeVault([entry("a", "original", "pw-original")]), secretKey: "short" };
    (createVaultWithPassword as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => ({
      masterKey: new Uint8Array(32).fill(4),
      vault: createdVault,
      payloadJson: JSON.stringify({ version: 2 }),
      kdfSaltHex: "cc".repeat(16),
      secretKey: "short"
    }));
    await renderProvider();
    await act(async () => {
      await captured.current!.createWithPassword("password");
    });
    let outcome: unknown = null;
    await act(async () => {
      outcome = await captured.current!.createJoinCode();
    });
    expect(outcome).toEqual({ ok: false, reason: "key_invalid" });
    expect(prepareJoinCode).not.toHaveBeenCalled();
    expect(fetchRemoteVaultCidMock).not.toHaveBeenCalled();
  });

  it.each(["key_too_large", "rate_limited", "unavailable", "request_rejected", "network"])(
    "keeps the typed %s failure from the join transport without exposing the account key",
    async (reason) => {
      const secretKey = "ab".repeat(32);
      resetSyncPayloadMocks();
      installAddressSyncBackend();
      await seedVaultWithSecretKey(secretKey);
      (prepareJoinCode as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        Object.assign(new Error(`key-join-${reason}`), { reason })
      );
      let outcome: unknown = null;
      await act(async () => {
        outcome = await captured.current!.createJoinCode();
      });
      expect(outcome).toEqual({ ok: false, reason });
      expect(JSON.stringify(outcome)).not.toContain(secretKey);
    },
    60_000
  );

  it("refuses enrollment while the vault is locked", async () => {
    await renderProvider();
    await expect(captured.current!.enrollPasswordPasskey()).rejects.toThrow("prf-unavailable");
    expect(enrollPrfCredential).not.toHaveBeenCalled();
  });
});

describe("VaultProvider panic mode", () => {
  it("locks immediately when hidden in panic mode and preserves normal delayed hidden lock otherwise", async () => {
    window.localStorage.clear();
    await renderProvider();
    await act(async () => {
      await captured.current!.createWithPassword("password");
    });
    expect(captured.current!.state.status).toBe("unlocked");
    let visibility: DocumentVisibilityState = "visible";
    const original = Object.getOwnPropertyDescriptor(document, "visibilityState");
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
    try {
      visibility = "hidden";
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(captured.current!.state.status).toBe("unlocked");

      visibility = "visible";
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });

      await act(async () => {
        window.localStorage.setItem(
          "vk-settings",
          JSON.stringify({ autoLockMs: 900_000, lockOnHidden: false, clipboardClearMs: 30_000, panicMode: true })
        );
        window.dispatchEvent(new CustomEvent("vk-settings-changed"));
      });

      visibility = "hidden";
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(captured.current!.state.status).toBe("locked");
    } finally {
      if (original) Object.defineProperty(document, "visibilityState", original);
      else delete (document as unknown as { visibilityState?: string }).visibilityState;
      window.localStorage.clear();
    }
  }, 30_000);
});
