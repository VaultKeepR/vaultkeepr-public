import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// The upload guard must refuse before any request leaves the device (keyPassage.ts write rule).

vi.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map<string, string>();
  return {
    default: {
      getItem: async (key: string) => store.get(key) ?? null,
      setItem: async (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: async (key: string) => {
        store.delete(key);
      }
    }
  };
});

vi.mock("openpgp", () => ({
  default: { config: {}, createMessage: vi.fn(), encrypt: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn() },
  config: {},
  createMessage: vi.fn(),
  encrypt: vi.fn(),
  readMessage: vi.fn(),
  decrypt: vi.fn()
}));

vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromStorage: vi.fn()
}));

vi.mock("../storage/secretKeyStorage", () => ({
  getStoredSecretKey: vi.fn(),
  getOrCreateSecretKey: vi.fn(),
  setStoredSecretKey: vi.fn(),
  clearSecretKey: vi.fn()
}));

(globalThis as any).__DEV__ = false;

import { uploadToIpfsWithDelegation, uploadToIpfsWithWalletSig } from "./ipfsSync";
import { PointerWriteRefusedError, setCachedPointerState } from "./passageWriteGuard";
import { getStoredSecretKey } from "../storage/secretKeyStorage";

const ADDRESS = "0x1111111111111111111111111111111111111111";
const DELEGATION = { signature: "0xsig", sessionId: "session-1", expiryTimestamp: 2_000_000_000 };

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
    this.responseText = JSON.stringify({ cid: "bafy-test" });
    queueMicrotask(() => this.onload?.());
  }
}

beforeEach(() => {
  sentBodies.length = 0;
  vi.stubGlobal("XMLHttpRequest", FakeXHR);
  setCachedPointerState(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("upload guard before any request", () => {
  it("refuses a key-less upload when the pointer has moved, with no request sent", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(null);
    setCachedPointerState("moved");
    await expect(uploadToIpfsWithDelegation("{}", ADDRESS, DELEGATION)).rejects.toBeInstanceOf(PointerWriteRefusedError);
    expect(sentBodies).toHaveLength(0);
  });

  it("refuses a key-less upload while the pointer state is unknown", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(null);
    await expect(uploadToIpfsWithDelegation("{}", ADDRESS, DELEGATION)).rejects.toBeInstanceOf(PointerWriteRefusedError);
    expect(sentBodies).toHaveLength(0);
  });

  it("refuses the wallet-signature upload for a key-less device whose pointer has moved", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(null);
    setCachedPointerState("moved");
    await expect(uploadToIpfsWithWalletSig("{}", ADDRESS, "0xsig", "VaultKeepR:0x1")).rejects.toBeInstanceOf(PointerWriteRefusedError);
    expect(sentBodies).toHaveLength(0);
  });

  it("lets a key-less upload through while its pointer is active (passage pending)", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(null);
    setCachedPointerState("active");
    await expect(uploadToIpfsWithDelegation("{}", ADDRESS, DELEGATION)).resolves.toEqual({ cid: "bafy-test" });
    expect(sentBodies).toHaveLength(1);
  });

  it("lets a keyed device upload even when the pointer state was never read", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue("a".repeat(64));
    await expect(uploadToIpfsWithDelegation("{}", ADDRESS, DELEGATION)).resolves.toEqual({ cid: "bafy-test" });
    expect(sentBodies).toHaveLength(1);
  });
});
