import { readTextFileOrNull, writePrivateFile } from "./config";
import {
  accountForIdentity,
  payloadKeyMaterial,
  type PairedIdentity,
  type VaultAccount
} from "./identity";
import { loadLocalVault, saveLocalVault } from "./vault-store";
import { openVaultPayload, sealVaultPayload } from "./vault-codec";
import type { Vault } from "@vaultkeepr/core";
import { threeWayMerge } from "@vaultkeepr/core";
import type { VaultkeeprPaths } from "./config";

export interface SyncState {
  version: 1;
  address: string;
  vaultCid: string | null;
  lastKnownUpdatedAt: number;
  lastPublishAt: number | null;
  lastResolveAt: number | null;
  lastError: string | null;
}

export function emptySyncState(address: string): SyncState {
  return {
    version: 1,
    address,
    vaultCid: null,
    lastKnownUpdatedAt: 0,
    lastPublishAt: null,
    lastResolveAt: null,
    lastError: null
  };
}

export async function loadSyncState(
  path: string,
  address: string
): Promise<SyncState> {
  const raw = await readTextFileOrNull(path);
  if (raw === null) return emptySyncState(address);
  try {
    const data = JSON.parse(raw) as Partial<SyncState> | null;
    if (typeof data !== "object" || data === null || data.version !== 1) {
      return emptySyncState(address);
    }
    return {
      version: 1,
      address,
      vaultCid: typeof data.vaultCid === "string" ? data.vaultCid : null,
      lastKnownUpdatedAt:
        typeof data.lastKnownUpdatedAt === "number" ? data.lastKnownUpdatedAt : 0,
      lastPublishAt: typeof data.lastPublishAt === "number" ? data.lastPublishAt : null,
      lastResolveAt: typeof data.lastResolveAt === "number" ? data.lastResolveAt : null,
      lastError: typeof data.lastError === "string" ? data.lastError : null
    };
  } catch {
    // A corrupt state file only loses timestamps: it never holds a secret.
    return emptySyncState(address);
  }
}

export async function saveSyncState(path: string, state: SyncState): Promise<void> {
  await writePrivateFile(path, `${JSON.stringify(state)}\n`);
}

/**
 * Network surface of the sync, kept behind an interface so the merge and the
 * publish ordering are testable against a fixture instead of the live relay.
 */
export interface SyncTransport {
  readPointerCid(address: string): Promise<string | null>;
  fetchPayload(cid: string): Promise<string>;
  uploadPayload(payloadStr: string, address: string): Promise<string>;
  publishPointer(address: string, cid: string): Promise<boolean>;
}

export interface SyncContext {
  identity: PairedIdentity;
  paths: VaultkeeprPaths;
  transport: SyncTransport;
  /** Signing account, injectable so merge/publish are testable without Argon2. */
  account?: VaultAccount;
  now?: () => number;
}

export type PullStatus = "no-pointer" | "up-to-date" | "merged";

export interface PullResult {
  status: PullStatus;
  remoteUpdatedAt?: number;
  cid?: string;
}

/**
 * Reads the remote pointer, then the payload, and merges it into the local
 * vault with the same three-way merge the extension uses (`threeWayMerge` with
 * the last shared state as base). Returns "up-to-date" without fetching when
 * the pointer CID is the one already known.
 */
export async function pullMerge(ctx: SyncContext): Promise<PullResult> {
  const now = ctx.now ?? Date.now;
  const state = await loadSyncState(ctx.paths.syncStatePath, ctx.identity.address);
  try {
    const cid = await ctx.transport.readPointerCid(ctx.identity.address);
    state.lastResolveAt = now();
    if (!cid) {
      await saveSyncState(ctx.paths.syncStatePath, state);
      return { status: "no-pointer" };
    }
    if (state.vaultCid === cid && state.lastKnownUpdatedAt > 0) {
      await saveSyncState(ctx.paths.syncStatePath, state);
      return { status: "up-to-date", cid };
    }
    const raw = await ctx.transport.fetchPayload(cid);
    const account = ctx.account ?? (await accountForIdentity(ctx.identity));
    const remote = await openVaultPayload(raw, ctx.identity, { account, now: now() });
    if (
      state.vaultCid === cid &&
      remote.updatedAt > 0 &&
      remote.updatedAt <= state.lastKnownUpdatedAt
    ) {
      await saveSyncState(ctx.paths.syncStatePath, state);
      return { status: "up-to-date", cid, remoteUpdatedAt: remote.updatedAt };
    }

    const local = await loadLocalVault(ctx.paths.vaultPath, ctx.identity);
    const localVault = local?.vault;
    const merged = localVault
      ? threeWayMerge(local?.base ?? null, localVault, remote.vault)
      : remote.vault;
    await saveLocalVault(ctx.paths.vaultPath, ctx.identity, {
      vault: merged,
      base: merged
    }, now());

    state.vaultCid = cid;
    state.lastKnownUpdatedAt = remote.updatedAt || now();
    state.lastError = null;
    await saveSyncState(ctx.paths.syncStatePath, state);
    return { status: "merged", cid, remoteUpdatedAt: remote.updatedAt };
  } catch (error) {
    state.lastError = error instanceof Error ? error.message : String(error);
    await saveSyncState(ctx.paths.syncStatePath, state);
    throw error;
  }
}

export interface PublishResult {
  cid: string;
}

/**
 * Seals the current vault, uploads it and repoints the account pointer. The
 * pointer write is signed over the CID just published, as the server requires.
 * Pull first (`pullMerge`): a push after a merge never drops a remote edit.
 */
export async function publishVault(ctx: SyncContext, vault: Vault): Promise<PublishResult> {
  const now = ctx.now ?? Date.now;
  const state = await loadSyncState(ctx.paths.syncStatePath, ctx.identity.address);
  const payloadStr = await sealVaultPayload(vault, payloadKeyMaterial(ctx.identity), now());
  const cid = await ctx.transport.uploadPayload(payloadStr, ctx.identity.address);
  const published = await ctx.transport.publishPointer(ctx.identity.address, cid);
  if (!published) {
    state.lastError = "pointer publication refused";
    await saveSyncState(ctx.paths.syncStatePath, state);
    throw new Error("pointer publication refused by the server");
  }
  state.vaultCid = cid;
  state.lastKnownUpdatedAt = now();
  state.lastPublishAt = now();
  state.lastError = null;
  await saveSyncState(ctx.paths.syncStatePath, state);
  // The published state is the next merge base.
  await saveLocalVault(ctx.paths.vaultPath, ctx.identity, { vault, base: vault }, now());
  return { cid };
}

export interface SyncOnceResult {
  pull: PullResult;
  pushed: PublishResult | null;
}

/** One reconciliation pass: pull and merge, then publish local pending edits. */
export async function syncOnce(
  ctx: SyncContext,
  options: { publish?: boolean } = {}
): Promise<SyncOnceResult> {
  const pull = await pullMerge(ctx);
  let pushed: PublishResult | null = null;
  if (options.publish) {
    const local = await loadLocalVault(ctx.paths.vaultPath, ctx.identity);
    if (!local) throw new Error("local vault missing: run `vaultkeepr pair` again");
    pushed = await publishVault(ctx, local.vault);
  }
  return { pull, pushed };
}

export interface RunSyncOptions {
  intervalMs: number;
  signal?: AbortSignal;
  onEvent?: (line: string) => void;
  maxIterations?: number;
}

/**
 * Continuous peer loop: pull/merge then publish pending edits on every tick.
 * The daemon is the CLI's continuous-sync mode; each command also reconciles
 * once before acting, so a terminal session never works on a stale vault.
 */
export async function runSyncLoop(
  ctx: SyncContext,
  options: RunSyncOptions
): Promise<number> {
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      options.signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
    });
  let iterations = 0;
  const max = options.maxIterations ?? Number.POSITIVE_INFINITY;
  while (!options.signal?.aborted && iterations < max) {
    iterations++;
    const startedAt = Date.now();
    try {
      const result = await syncOnce(ctx, { publish: true });
      options.onEvent?.(
        `sync: ${result.pull.status}${result.pushed ? " + published" : ""} (${Date.now() - startedAt} ms)`
      );
    } catch (error) {
      options.onEvent?.(
        `sync: error — ${error instanceof Error ? error.message : String(error)}`
      );
    }
    if (iterations >= max) break;
    await sleep(options.intervalMs);
  }
  return 0;
}