import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Uploads no longer move the account pointer: the request body must say so (pointerWrite: false),
// and still carry its proof. The pointer is then written by a publish signed over the CID.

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

import { uploadToIpfsWithDelegation, uploadToIpfsWithWalletSig } from "./ipfsSync";
import { getStoredSecretKey } from "../storage/secretKeyStorage";

(globalThis as any).__DEV__ = false;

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
  vi.mocked(getStoredSecretKey).mockResolvedValue("a".repeat(64));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("upload bodies do not move the pointer", () => {
  it("delegation upload sends pointerWrite: false and keeps its proof", async () => {
    await uploadToIpfsWithDelegation("{}", ADDRESS, DELEGATION);
    expect(sentBodies).toHaveLength(1);
    const body = JSON.parse(sentBodies[0]);
    expect(body.pointerWrite).toBe(false);
    expect(body.delegationSignature).toBe("0xsig");
  });

  it("wallet-signature upload sends pointerWrite: false and keeps its proof", async () => {
    await uploadToIpfsWithWalletSig("{}", ADDRESS, "0xsig", "VaultKeepR:0x1");
    expect(sentBodies).toHaveLength(1);
    const body = JSON.parse(sentBodies[0]);
    expect(body.pointerWrite).toBe(false);
    expect(body.signature).toBe("0xsig");
  });
});
