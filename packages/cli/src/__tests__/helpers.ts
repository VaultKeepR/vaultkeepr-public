import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Vault, VaultEntry } from "@vaultkeepr/core";
import { configPaths, ensurePrivateDir, type VaultkeeprPaths } from "../config";
import type { PairedIdentity, VaultAccount } from "../identity";
import type { SyncTransport } from "../sync";
import type { CliIO } from "../ui";

export const TEST_ADDRESS = `0x${"ab".repeat(20)}`;

export function fakeIdentity(overrides: Partial<PairedIdentity> = {}): PairedIdentity {
  return {
    version: 1,
    address: TEST_ADDRESS,
    authType: "password",
    masterPassword: "test-vault-password",
    apiBase: "https://app.example.test",
    deviceName: "vaultkeepr-test",
    pairedAt: 1_700_000_000_000,
    ...overrides
  };
}

/** Deterministic signer: never a real key, only the shape the transport needs. */
export function fakeAccount(address: string = TEST_ADDRESS): VaultAccount {
  return {
    address,
    signMessage: async ({ message }) => `0xsig(${message.length})`
  };
}

export async function tempPaths(): Promise<VaultkeeprPaths> {
  const dir = await mkdtemp(join(tmpdir(), "vk-cli-test-"));
  const paths = configPaths(dir);
  await ensurePrivateDir(dir);
  return paths;
}

export function entry(overrides: Partial<VaultEntry> = {}): VaultEntry {
  return {
    id: "entry-1",
    url: "https://example.com",
    username: "alice",
    password: "s3cret",
    ...overrides
  };
}

export function fakeVault(entries: VaultEntry[] = []): Vault {
  return {
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    entries,
    folders: []
  };
}

export interface CapturingIO extends CliIO {
  outText: string[];
  errText: string[];
}

export function captureIO(): CapturingIO {
  const outText: string[] = [];
  const errText: string[] = [];
  return {
    outText,
    errText,
    out: (text) => outText.push(text),
    err: (text) => errText.push(text)
  };
}

export interface FakeTransportState {
  pointerCid: string | null;
  payloads: Map<string, string>;
  uploaded: string[];
  published: { cid: string; address: string }[];
  reads: number;
  fetches: number;
  failPointer?: Error;
}

export interface FakeTransport extends SyncTransport {
  state: FakeTransportState;
}

export function fakeTransport(initial: Partial<FakeTransportState> = {}): FakeTransport {
  const state: FakeTransportState = {
    pointerCid: initial.pointerCid ?? null,
    payloads: initial.payloads ?? new Map(),
    uploaded: initial.uploaded ?? [],
    published: initial.published ?? [],
    reads: 0,
    fetches: 0,
    failPointer: initial.failPointer
  };
  return {
    state,
    async readPointerCid() {
      state.reads++;
      if (state.failPointer) throw state.failPointer;
      return state.pointerCid;
    },
    async fetchPayload(cid) {
      state.fetches++;
      const payload = state.payloads.get(cid);
      if (payload === undefined) throw new Error(`payload inconnu: ${cid}`);
      return payload;
    },
    async uploadPayload(payloadStr, address) {
      state.uploaded.push(payloadStr);
      const cid = `bafyUPLOAD${state.uploaded.length}`;
      state.payloads.set(cid, payloadStr);
      state.pointerCid = cid;
      return cid;
    },
    async publishPointer(address, cid) {
      state.published.push({ cid, address });
      state.pointerCid = cid;
      return true;
    }
  };
}