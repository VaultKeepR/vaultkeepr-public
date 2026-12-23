import { describe, it, expect, beforeEach } from "vitest";

// In-memory browser storage: the real storage.js runs on top of it.
const mem = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async get(keys?: string | string[] | null) {
      const out: Record<string, unknown> = {};
      const list = keys == null ? [...m.keys()] : Array.isArray(keys) ? keys : [keys];
      for (const k of list) if (m.has(k)) out[k] = m.get(k);
      return out;
    },
    async set(obj: Record<string, unknown>) {
      for (const [k, v] of Object.entries(obj)) m.set(k, v);
    },
    async remove(keys: string | string[]) {
      for (const k of Array.isArray(keys) ? keys : [keys]) m.delete(k);
    },
  };
};
const local = mem();
const session = mem();
(globalThis as any).chrome = {
  storage: { local, session, onChanged: { addListener() {} } },
  runtime: { getURL: (p: string) => `chrome-extension://test/${p}`, id: "test" },
};

import { cacheSecretKeyInSession, getStoredSecretKey, isCommittedSecretKeyStored } from "../../background-src/storage.js";

// Storage key names, as defined in storage.js.
const SECRET_KEY = "vaultKeeperSecretKey";
const SESSION_KEY = "vaultKeeperSyncSecretKey";
const DEVICE_KEY = "vaultKeeperDeviceKey";

// Test values only, never a real account key.
const SK = "0123456789abcdef".repeat(4);
const OTHER_DEVICE_KEY = "fedcba9876543210".repeat(4);

beforeEach(() => {
  local.m.clear();
  session.m.clear();
});

describe("getStoredSecretKey", () => {
  it("returns the key sealed by this device, after the session is gone", async () => {
    expect(await cacheSecretKeyInSession(SK)).toBe(true);
    session.m.clear(); // as after a reload: only the encrypted copy remains
    expect(await getStoredSecretKey()).toBe(SK);
  });

  it("returns null, never the envelope text, when the envelope cannot be decrypted", async () => {
    await cacheSecretKeyInSession(SK);
    local.m.set(DEVICE_KEY, OTHER_DEVICE_KEY); // the device key was replaced
    session.m.clear();
    const result = await getStoredSecretKey();
    expect(result).toBeNull();
    expect(session.m.has(SESSION_KEY)).toBe(false);
  });

  it("does not mint a new device key while reading", async () => {
    local.m.set(SECRET_KEY, '{"v":1,"iv":"AAAAAAAAAAAAAAAA","ct":"AAAA"}');
    expect(await getStoredSecretKey()).toBeNull();
    expect(local.m.has(DEVICE_KEY)).toBe(false);
  });

  it("migrates a legacy plaintext key under encryption", async () => {
    local.m.set(SECRET_KEY, SK);
    expect(await getStoredSecretKey()).toBe(SK);
    expect(String(local.m.get(SECRET_KEY)).startsWith("{")).toBe(true);
  });

  it("refuses a legacy plaintext value that is not a key, and leaves it untouched", async () => {
    const junk = "plain text, not a key";
    local.m.set(SECRET_KEY, junk);
    expect(await getStoredSecretKey()).toBeNull();
    expect(local.m.get(SECRET_KEY)).toBe(junk);
  });

  it("drops an invalid value cached in the session", async () => {
    session.m.set(SESSION_KEY, "not-a-key");
    expect(await getStoredSecretKey()).toBeNull();
    expect(session.m.has(SESSION_KEY)).toBe(false);
  });
});

describe("cacheSecretKeyInSession", () => {
  it("refuses a value that is not a 64-hex key, and stores nothing", async () => {
    expect(await cacheSecretKeyInSession("0123 4567")).toBe(false);
    expect(local.m.has(SECRET_KEY)).toBe(false);
    expect(session.m.has(SESSION_KEY)).toBe(false);
  });
});

// A key in the format older clients stored: not 64-hex, but a single line of more than 32 characters.
const LEGACY_KEY = "legacy_account_key_" + "a1B2c3".repeat(8);

describe("account keys in the format of older clients", () => {
  it("stores and reads back such a key exactly as given", async () => {
    expect(await cacheSecretKeyInSession(LEGACY_KEY)).toBe(true);
    expect(await isCommittedSecretKeyStored(LEGACY_KEY)).toBe(true);
    session.m.clear();
    expect(await getStoredSecretKey()).toBe(LEGACY_KEY);
    expect(await isCommittedSecretKeyStored(LEGACY_KEY)).toBe(true);
  });

  it("stores a key that contains spaces exactly as given", async () => {
    const spaced = "legacy key with spaces " + "a1B2c3".repeat(6);
    expect(await cacheSecretKeyInSession(spaced)).toBe(true);
    session.m.clear();
    expect(await getStoredSecretKey()).toBe(spaced);
  });

  it("refuses JSON envelope text as a key", async () => {
    expect(await cacheSecretKeyInSession('{"v":1,"iv":"AAAAAAAAAAAAAAAA","ct":"AAAAAAAAAAAAAAAAAAAAAAAA"}')).toBe(false);
    expect(local.m.has(SECRET_KEY)).toBe(false);
  });

  it("stores an account key in the iPhone export format (iv and data fields) exactly as given", async () => {
    const exported = '{"iv":"' + "A".repeat(24) + '","data":"' + "B".repeat(260) + '"}';
    expect(await cacheSecretKeyInSession(exported)).toBe(true);
    expect(await isCommittedSecretKeyStored(exported)).toBe(true);
    session.m.clear();
    expect(await getStoredSecretKey()).toBe(exported);
    expect(await isCommittedSecretKeyStored(exported)).toBe(true);
  });

  it("refuses PGP armour as a key", async () => {
    expect(await cacheSecretKeyInSession("-----BEGIN PGP MESSAGE-----" + "A".repeat(40))).toBe(false);
    expect(local.m.has(SECRET_KEY)).toBe(false);
  });

  it("refuses a value shorter than 32 characters", async () => {
    expect(await cacheSecretKeyInSession("short-key-123")).toBe(false);
    expect(local.m.has(SECRET_KEY)).toBe(false);
  });

  it("keeps the standard 64-hex key durable and readable after the session is gone", async () => {
    expect(await cacheSecretKeyInSession(SK)).toBe(true);
    expect(await isCommittedSecretKeyStored(SK)).toBe(true);
    session.m.clear();
    expect(await getStoredSecretKey()).toBe(SK);
    expect(await isCommittedSecretKeyStored(SK)).toBe(true);
  });

  it("requires exact equality with the stored key, never a prefix or another key", async () => {
    expect(await isCommittedSecretKeyStored(LEGACY_KEY)).toBe(false);
    expect(await cacheSecretKeyInSession(LEGACY_KEY)).toBe(true);
    expect(await isCommittedSecretKeyStored("legacy_account_key_" + "a1B2c3".repeat(7))).toBe(false);
    expect(await isCommittedSecretKeyStored(SK)).toBe(false);
    const exported = '{"iv":"' + "A".repeat(24) + '","data":"' + "B".repeat(260) + '"}';
    expect(await isCommittedSecretKeyStored(exported)).toBe(false);
  });

  it("stays closed when the committed copy cannot be decrypted or the value is not a key shape", async () => {
    expect(await cacheSecretKeyInSession(LEGACY_KEY)).toBe(true);
    local.m.set(DEVICE_KEY, OTHER_DEVICE_KEY);
    expect(await isCommittedSecretKeyStored(LEGACY_KEY)).toBe(false);
    session.m.clear();
    expect(await getStoredSecretKey()).toBeNull();

    local.m.clear();
    session.m.clear();
    expect(await cacheSecretKeyInSession(SK)).toBe(true);
    expect(await isCommittedSecretKeyStored("short-key-123")).toBe(false);
    expect(await isCommittedSecretKeyStored("-----BEGIN PGP MESSAGE-----" + "A".repeat(40))).toBe(false);
    expect(await isCommittedSecretKeyStored('{"v":1,"iv":"AAAAAAAAAAAAAAAA","ct":"AAAA"}')).toBe(false);
    expect(await isCommittedSecretKeyStored("x".repeat(4097))).toBe(false);
    expect(await cacheSecretKeyInSession("x".repeat(4097))).toBe(false);
  });
});
