import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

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
      },
      __store: store
    }
  };
});

vi.mock("@vaultkeepr/ipfs", () => ({
  normalizeCid: (cid: string) => {
    if (!cid || typeof cid !== "string") throw new Error("Invalid CID");
    return cid.trim();
  }
}));

vi.mock("../storage/secretKeyStorage", () => ({
  getStoredSecretKey: vi.fn(async () => null),
  setStoredSecretKey: vi.fn(),
  generateSecretKey: vi.fn()
}));

vi.mock("./autosaveDelegation", () => ({
  getStoredAutosaveDelegation: vi.fn(async () => ({
    signature: "0xdeleg",
    sessionId: "s1",
    expiryTimestamp: 1893456000
  })),
  clearStoredAutosaveDelegation: vi.fn()
}));

(global as any).__DEV__ = false;

import AsyncStorage from "@react-native-async-storage/async-storage";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import {
  getPointerMarker,
  resolvePointerAddress,
  runKeyedMigration,
  setPointerMarker
} from "./pointerAddress";
import { publishVaultCid } from "./cidPointer";

const OWNER = "0x3b32000000000000000000000000000000000321";
const SA = "0xc8eb00000000000000000000000000000000a544";

const store = (AsyncStorage as unknown as { __store: Map<string, string> }).__store;
let bodies: Array<Record<string, unknown>>;

beforeEach(() => {
  store.clear();
  bodies = [];
  vi.mocked(getStoredSecretKey).mockResolvedValue("c3".repeat(32) as never);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: { body?: string }) => {
      bodies.push(JSON.parse(String(init?.body ?? "{}")));
      return { ok: true, status: 200, json: async () => ({}), text: async () => "" };
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("iOS pointer address, flag off", () => {
  it("resolves to the owner until a marker exists, and ignores a malformed marker", async () => {
    expect(await resolvePointerAddress(OWNER)).toBe(OWNER.toLowerCase());
    store.set(`vaultKeeperPointerSA_${OWNER.toLowerCase()}`, "not-an-address");
    expect(await getPointerMarker(OWNER)).toBeNull();
    expect(await resolvePointerAddress(OWNER)).toBe(OWNER.toLowerCase());
  });

  it("records a valid marker and refuses a malformed address", async () => {
    await setPointerMarker(OWNER, SA);
    expect(await resolvePointerAddress(OWNER)).toBe(SA.toLowerCase());
    await expect(setPointerMarker("0x12", SA)).rejects.toThrow("invalid address");
  });

  it("does nothing when the flag is off", async () => {
    expect(await runKeyedMigration("c3".repeat(32), "https://app.test", OWNER)).toBe("off");
    expect(bodies).toHaveLength(0);
  });

  it("publishes the legacy pointer with the owner signature when there is no marker", async () => {
    const ok = await publishVaultCid(OWNER, "bafy-test", { signature: "0xpersonal", message: "VaultKeepR CID Update:bafy-test:1" });
    expect(ok).toBe(true);
    expect(bodies[0]).toEqual({ walletAddress: OWNER.toLowerCase(), cid: "bafy-test", signature: "0xpersonal", message: "VaultKeepR CID Update:bafy-test:1" });
  });

  it("publishes the Smart Account pointer with the owner delegation, never a personal signature", async () => {
    await setPointerMarker(OWNER, SA);
    const ok = await publishVaultCid(OWNER, "bafy-test", { signature: "0xpersonal", message: "VaultKeepR CID Update:bafy-test:1" });
    expect(ok).toBe(true);
    expect(bodies[0]).toEqual({
      walletAddress: SA.toLowerCase(),
      cid: "bafy-test",
      delegationSignature: "0xdeleg",
      sessionId: "s1",
      expiryTimestamp: 1893456000
    });
  });
});
