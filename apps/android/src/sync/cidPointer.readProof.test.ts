// Argon2id derivations run at production parameters (t=3, m=64 MiB): far above the 5 s default
// on a loaded runner. Timeout is raised per file, not globally, so other tests keep the default.
import { vi as __vitestConfig } from "vitest";
__vitestConfig.setConfig({ testTimeout: 60_000 });
import {describe, it, expect, vi, afterEach, beforeEach} from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map<string, string>();
  return {default: {
    getItem: async (key: string) => store.get(key) ?? null,
    setItem: async (key: string, value: string) => { store.set(key, value); },
    removeItem: async (key: string) => { store.delete(key); }
  }};
});
vi.mock("openpgp", () => ({
  default: {config: {}, createMessage: vi.fn(), encrypt: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn()},
  config: {}, createMessage: vi.fn(), encrypt: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn()
}));
vi.mock("../storage/secretKeyStorage", () => ({
  getStoredSecretKey: vi.fn(), getOrCreateSecretKey: vi.fn(), setStoredSecretKey: vi.fn(), clearSecretKey: vi.fn(), readSecretKeyStrict: vi.fn()
}));

import {fetchVaultCidAuthenticated, fetchVaultCidStrict} from "./cidPointer";
import {getStoredSecretKey} from "../storage/secretKeyStorage";
import {identityFromKey} from "./keyIdentity";

(globalThis as any).__DEV__ = false;

const KEY = "a".repeat(64);
const NOBODY = "0x1111111111111111111111111111111111111111";
let reads: string[];
let answer: () => {ok: boolean; status: number; json: () => Promise<unknown>};

beforeEach(() => {
  reads = [];
  answer = () => ({ok: true, status: 200, json: async () => ({cid: "bafy-read"})});
  vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/api/vault-cid?")) { reads.push(url); return answer(); }
    return {ok: true, status: 200, json: async () => ({})};
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("pointer read proof (mobile)", () => {
  it("no readable key: the strict read throws, the lenient one is null, and no read is sent", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(null);
    await expect(fetchVaultCidStrict(NOBODY)).rejects.toThrow("no readable key");
    await expect(fetchVaultCidAuthenticated(NOBODY)).resolves.toBeNull();
    expect(reads).toHaveLength(0);
  });

  it("with the key: the read carries a dated proof of the owner, and no delegation", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(KEY);
    const owner = (await identityFromKey(KEY)).address;
    await expect(fetchVaultCidStrict(owner)).resolves.toBe("bafy-read");
    expect(reads).toHaveLength(1);
    const url = new URL(reads[0], "http://test.local");
    expect(url.searchParams.get("delegationSignature")).toBeNull();
    expect(url.searchParams.get("message")?.startsWith(`VaultKeepR:${owner}:read:`)).toBe(true);
    expect(url.searchParams.get("signature")).toMatch(/^0x[0-9a-fA-F]+$/);
  });

  it("an unreadable answer throws in the strict read and reads as null in the lenient one", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(KEY);
    const owner = (await identityFromKey(KEY)).address;
    answer = () => ({ok: false, status: 500, json: async () => ({})});
    await expect(fetchVaultCidStrict(owner)).rejects.toThrow("pointer-read: network");
    await expect(fetchVaultCidAuthenticated(owner)).resolves.toBeNull();
  });

  it("a valid answer with no pointer is null, not an error", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(KEY);
    const owner = (await identityFromKey(KEY)).address;
    answer = () => ({ok: true, status: 200, json: async () => ({cid: null})});
    await expect(fetchVaultCidStrict(owner)).resolves.toBeNull();
  });
});
