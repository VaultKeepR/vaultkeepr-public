import { describe, it, expect } from "vitest";
import { createMemoryVaultStore } from "../store";

const blob = {
  payloadJson: '{"ciphertext":"aa","nonce":"bb","envelope":{},"version":1}',
  kdfMode: "password" as const,
  prfCredentialId: null,
  prfSaltHex: null,
  kdfSaltHex: null,
  pairWalletAddress: null,
  syncWalletAddress: null,
  syncLastUpdatedAt: null,
  syncBaseJson: null,
  pairSecretKey: null,
  createdAt: 1,
  updatedAt: 2,
  cloudCid: null
};

describe("MemoryVaultStore", () => {
  it("returns null when empty", async () => {
    const store = createMemoryVaultStore();
    expect(await store.get()).toBeNull();
  });

  it("persists and overwrites the blob", async () => {
    const store = createMemoryVaultStore();
    await store.put(blob);
    expect(await store.get()).toEqual(blob);
    await store.put({ ...blob, updatedAt: 3 });
    expect((await store.get())?.updatedAt).toBe(3);
  });

  it("clear() empties the store", async () => {
    const store = createMemoryVaultStore();
    await store.put(blob);
    await store.clear();
    expect(await store.get()).toBeNull();
  });

  it("round-trips sync metadata fields", async () => {
    const store = createMemoryVaultStore();
    await store.put({
      ...blob,
      syncWalletAddress: "0xAbC0000000000000000000000000000000000001",
      syncLastUpdatedAt: 42,
      syncBaseJson: '{"version":2}',
      pairSecretKey: "pair-secret"
    });
    const stored = await store.get();
    expect(stored?.syncWalletAddress).toBe("0xAbC0000000000000000000000000000000000001");
    expect(stored?.syncLastUpdatedAt).toBe(42);
    expect(stored?.syncBaseJson).toBe('{"version":2}');
    expect(stored?.pairSecretKey).toBe("pair-secret");
  });
});