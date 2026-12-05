import { describe, it, expect, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import {
  STORAGE_KEYS,
  cacheSecretKeyInSession,
  clearPassageStateCache,
  createPendingKeyAdapter,
  forgetSessionSecretKey,
  getPassageStateCache,
  getStoredSecretKey,
  isCommittedSecretKeyStored,
  pendingSecretKeyStorage,
  setPassageStateCache } from
"../../background-src/storage.js";

const PENDING = "1f".repeat(32);
const COMMITTED = "c3".repeat(32);
const ADDR = "0x1234567890abcdef1234567890abcdef12345678";

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
});

describe("pending key storage adapter", () => {
  it("is stored under vaultKeeperPendingSecretKey", () => {
    expect(STORAGE_KEYS.PENDING_SECRET_KEY).toBe("vaultKeeperPendingSecretKey");
  });

  it("reads null when nothing is stored", async () => {
    expect(await pendingSecretKeyStorage.read()).toBeNull();
  });

  it("round-trips the key, and stores it encrypted (no plain key on disk)", async () => {
    await pendingSecretKeyStorage.write(PENDING);
    expect(await pendingSecretKeyStorage.read()).toBe(PENDING);

    const stored = mock.storage.local._store[STORAGE_KEYS.PENDING_SECRET_KEY];
    expect(typeof stored).toBe("string");
    expect((stored as string).startsWith("{")).toBe(true);
    expect(stored as string).not.toContain(PENDING);
  });

  it("refuses a value that is not a 32-byte hex key, and stores nothing", async () => {
    const bad = ["", "abc", "g".repeat(64), "1".repeat(63), 12345 as unknown as string];
    for (const value of bad) {
      await expect(pendingSecretKeyStorage.write(value)).rejects.toThrow("invalid key");
    }
    expect(mock.storage.local._store[STORAGE_KEYS.PENDING_SECRET_KEY]).toBeUndefined();
  });

  it("reads null for an envelope that does not decrypt", async () => {
    mock.storage.local._store[STORAGE_KEYS.PENDING_SECRET_KEY] =
    "{\"v\":1,\"iv\":\"AAAAAAAAAAAAAAAA\",\"ct\":\"AAAA\"}";
    expect(await pendingSecretKeyStorage.read()).toBeNull();
  });

  it("clear removes the pending key and leaves the account key alone", async () => {
    await cacheSecretKeyInSession(COMMITTED);
    await pendingSecretKeyStorage.write(PENDING);
    await pendingSecretKeyStorage.clear();
    expect(await pendingSecretKeyStorage.read()).toBeNull();
    expect(await isCommittedSecretKeyStored(COMMITTED)).toBe(true);
  });

  it("is never the account identity: getStoredSecretKey ignores it", async () => {
    await pendingSecretKeyStorage.write(PENDING);
    expect(await getStoredSecretKey()).toBeNull();
    expect(await isCommittedSecretKeyStored(PENDING)).toBe(false);
  });

  it("fails, and removes the copy, when the stored value does not read back", async () => {
    const adapter = createPendingKeyAdapter({
      getStorage: () => mock.storage.local,
      encrypt: async (plain: string) => `enc:${plain}`,
      decrypt: async () => "2".repeat(64)
    } as any);
    await expect(adapter.write(PENDING)).rejects.toThrow("does not match");
    expect(mock.storage.local._store[STORAGE_KEYS.PENDING_SECRET_KEY]).toBeUndefined();
  });

  it("fails without storing when encryption returns nothing", async () => {
    const adapter = createPendingKeyAdapter({
      getStorage: () => mock.storage.local,
      encrypt: async () => null,
      decrypt: async () => null
    } as any);
    await expect(adapter.write(PENDING)).rejects.toThrow("encryption failed");
    expect(mock.storage.local._store[STORAGE_KEYS.PENDING_SECRET_KEY]).toBeUndefined();
  });
});

describe("committed key durability check (activation)", () => {
  it("is true only once the encrypted copy decrypts to that key", async () => {
    expect(await isCommittedSecretKeyStored(COMMITTED)).toBe(false);
    await cacheSecretKeyInSession(COMMITTED);
    expect(await isCommittedSecretKeyStored(COMMITTED)).toBe(true);
    expect(await isCommittedSecretKeyStored(PENDING)).toBe(false);
  });

  it("is false when the local copy is missing, even if the session copy exists", async () => {
    await cacheSecretKeyInSession(COMMITTED);
    delete mock.storage.local._store[STORAGE_KEYS.SECRET_KEY];
    expect(await isCommittedSecretKeyStored(COMMITTED)).toBe(false);
  });

  it("forgetSessionSecretKey drops the session copy and keeps the stored one", async () => {
    await cacheSecretKeyInSession(COMMITTED);
    await forgetSessionSecretKey();
    expect(mock.storage.session._store[STORAGE_KEYS.SECRET_KEY_SESSION]).toBeUndefined();
    expect(await isCommittedSecretKeyStored(COMMITTED)).toBe(true);
  });
});

describe("passage state cache (session)", () => {
  it("stores the account address lowercased, with the state", async () => {
    await setPassageStateCache({ address: "0xABCDEF0000000000000000000000000000000001", kind: "pass_to_key" });
    expect(await getPassageStateCache()).toEqual({
      address: "0xabcdef0000000000000000000000000000000001",
      kind: "pass_to_key"
    });
  });

  it("is null when empty, after clear, or when the stored state is not a key-less state", async () => {
    expect(await getPassageStateCache()).toBeNull();
    mock.storage.session._store[STORAGE_KEYS.PASSAGE_STATE] = { address: ADDR, kind: "ready" };
    expect(await getPassageStateCache()).toBeNull();
    await setPassageStateCache({ address: ADDR, kind: "pair_required" });
    await clearPassageStateCache();
    expect(await getPassageStateCache()).toBeNull();
  });

  it("refuses to store a state that is not a key-less state", async () => {
    await expect(setPassageStateCache({ address: ADDR, kind: "ready" as any })).rejects.toThrow("invalid value");
    await expect(setPassageStateCache({ address: "", kind: "pass_to_key" })).rejects.toThrow("invalid value");
  });
});
