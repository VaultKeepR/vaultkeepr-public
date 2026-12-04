// Argon2id derivations run at production parameters (t=3, m=64 MiB): far above the 5 s default
// on a loaded runner. Timeout is raised per file, not globally, so other tests keep the default.
import { vi as __vitestConfig } from "vitest";
__vitestConfig.setConfig({ testTimeout: 60_000 });
import {describe, it, expect, vi, beforeEach, afterEach} from "vitest";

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
vi.mock("@vaultkeepr/ipfs", () => ({fetchFromStorage: vi.fn()}));
vi.mock("../storage/secretKeyStorage", () => ({
  getStoredSecretKey: vi.fn(), getOrCreateSecretKey: vi.fn(), setStoredSecretKey: vi.fn(), clearSecretKey: vi.fn()
}));

import {uploadVaultWithOwnerProof} from "./ipfsSync";
import {getStoredSecretKey} from "../storage/secretKeyStorage";
import {identityFromKey} from "./keyIdentity";

(globalThis as any).__DEV__ = false;

const ADDRESS = "0x1111111111111111111111111111111111111111";
const sentBodies: string[] = [];

class FakeXHR {
  status = 0;
  responseText = "";
  timeout = 0;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  open() {}
  setRequestHeader() {}
  send(body: string) {
    sentBodies.push(body);
    this.status = 200;
    this.responseText = JSON.stringify({cid: "bafy-test"});
    queueMicrotask(() => this.onload?.());
  }
}

beforeEach(() => {
  sentBodies.length = 0;
  vi.stubGlobal("XMLHttpRequest", FakeXHR);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("upload with an owner proof signed now", () => {
  it("sends a dated proof of the account, and no pointer write", async () => {
    const key = "a".repeat(64);
    vi.mocked(getStoredSecretKey).mockResolvedValue(key);
    const identity = await identityFromKey(key);
    await expect(uploadVaultWithOwnerProof("{}", ADDRESS)).resolves.toEqual({cid: "bafy-test"});
    expect(sentBodies).toHaveLength(1);
    const body = JSON.parse(sentBodies[0]);
    expect(body.pointerWrite).toBe(false);
    expect(body.message.startsWith(`VaultKeepR:${identity.address}:upload:`)).toBe(true);
    expect(Number(body.message.split(":")[3])).toBeGreaterThan(0);
    expect(body.signature).toMatch(/^0x[0-9a-fA-F]+$/);
    expect(body).not.toHaveProperty("delegationSignature");
  });

  it("sends nothing without a readable key", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(null);
    await expect(uploadVaultWithOwnerProof("{}", ADDRESS)).rejects.toThrow();
    expect(sentBodies).toHaveLength(0);
  });
});
