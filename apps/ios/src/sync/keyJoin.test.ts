import {describe, it, expect} from "vitest";
import type {RecoveryKdf} from "@vaultkeepr/core";
import {createJoinCodeIos, receiveJoinCodeIos} from "./keyJoin";

// A fast deterministic KDF: the flow is under test here. On the device the real Argon2 runs in the WebView.
const testKdf: RecoveryKdf = (code, salt) =>
  Uint8Array.from({length: 32}, (_, i) => (code[i % code.length] ^ salt[i % salt.length]) & 0xff);

const SK = "0123456789abcdef".repeat(4);
const OTHER_SK = "fedcba9876543210".repeat(4);
const LEGACY_SK = '{"iv":"' + "A".repeat(24) + '","data":"' + "B".repeat(260) + '"}';

// One blob per ID; a read forgets the blob, so a code works once.
function fakeServer() {
  const blobs = new Map<string, unknown>();
  return {
    blobs,
    post: async (id: string, blob: unknown) => {
      if (blobs.has(id)) throw new Error("already used");
      blobs.set(id, blob);
    },
    fetch: async (id: string) => {
      const blob = blobs.get(id) ?? null;
      blobs.delete(id);
      return blob as never;
    },
  };
}

const syncOk = async () => ({ok: true});

describe("iOS key join: making a code", () => {
  it("makes no code when the sync fails, and posts nothing", async () => {
    const server = fakeServer();
    const res = await createJoinCodeIos({secretKey: SK, syncBeforeCode: async () => ({ok: false}), kdf: testKdf, post: server.post});
    expect(res).toEqual({ok: false, error: "sync_failed"});
    expect(server.blobs.size).toBe(0);
  });

  it("treats a sync that throws as a failed sync", async () => {
    const server = fakeServer();
    const res = await createJoinCodeIos({
      secretKey: SK,
      syncBeforeCode: async () => { throw new Error("offline"); },
      kdf: testKdf,
      post: server.post,
    });
    expect(res).toEqual({ok: false, error: "sync_failed", syncError: "unknown"});
    expect(server.blobs.size).toBe(0);
  });

  it("posts a sealed blob that never contains the key, and returns a code", async () => {
    const server = fakeServer();
    const res = await createJoinCodeIos({secretKey: SK, syncBeforeCode: syncOk, kdf: testKdf, post: server.post});
    expect(res.ok).toBe(true);
    expect(server.blobs.size).toBe(1);
    expect(JSON.stringify([...server.blobs.values()]).includes(SK)).toBe(false);
  });
});

describe("iOS key join: typing a code", () => {
  it("lets a device without a key adopt the account key sealed under the code", async () => {
    const server = fakeServer();
    const stored: string[] = [];
    const made = await createJoinCodeIos({secretKey: SK, syncBeforeCode: syncOk, kdf: testKdf, post: server.post});
    if (!made.ok) throw new Error("no code");
    const res = await receiveJoinCodeIos({
      input: made.code,
      deviceKey: null,
      storeKey: async (k) => { stored.push(k); },
      kdf: testKdf,
      fetchBlob: server.fetch,
    });
    expect(res).toEqual({ok: true, action: "join_with_file_key"});
    expect(stored).toEqual([SK]);
  });

  it("keeps the device key when the same key arrives, and stores nothing", async () => {
    const server = fakeServer();
    const stored: string[] = [];
    const made = await createJoinCodeIos({secretKey: SK, syncBeforeCode: syncOk, kdf: testKdf, post: server.post});
    if (!made.ok) throw new Error("no code");
    const res = await receiveJoinCodeIos({
      input: made.code,
      deviceKey: SK,
      storeKey: async (k) => { stored.push(k); },
      kdf: testKdf,
      fetchBlob: server.fetch,
    });
    expect(res).toEqual({ok: true, action: "keep_device_key"});
    expect(stored).toEqual([]);
  });

  it("refuses another account's key and stores nothing", async () => {
    const server = fakeServer();
    const stored: string[] = [];
    const made = await createJoinCodeIos({secretKey: OTHER_SK, syncBeforeCode: syncOk, kdf: testKdf, post: server.post});
    if (!made.ok) throw new Error("no code");
    const res = await receiveJoinCodeIos({
      input: made.code,
      deviceKey: SK,
      storeKey: async (k) => { stored.push(k); },
      kdf: testKdf,
      fetchBlob: server.fetch,
    });
    expect(res).toEqual({ok: false, error: "refused_other_account"});
    expect(stored).toEqual([]);
  });

  it("keeps an account key in the export format exactly as it was sealed", async () => {
    const server = fakeServer();
    const stored: string[] = [];
    const made = await createJoinCodeIos({secretKey: LEGACY_SK, syncBeforeCode: syncOk, kdf: testKdf, post: server.post});
    if (!made.ok) throw new Error("no code");
    await receiveJoinCodeIos({
      input: made.code,
      deviceKey: null,
      storeKey: async (k) => { stored.push(k); },
      kdf: testKdf,
      fetchBlob: server.fetch,
    });
    expect(stored).toEqual([LEGACY_SK]);
  });

  it("reports a code with no blob, and stores nothing", async () => {
    const server = fakeServer();
    const stored: string[] = [];
    const made = await createJoinCodeIos({secretKey: SK, syncBeforeCode: syncOk, kdf: testKdf, post: server.post});
    if (!made.ok) throw new Error("no code");
    // The first typing uses the blob; the second finds none.
    await receiveJoinCodeIos({input: made.code, deviceKey: null, storeKey: async () => {}, kdf: testKdf, fetchBlob: server.fetch});
    const res = await receiveJoinCodeIos({
      input: made.code,
      deviceKey: null,
      storeKey: async (k) => { stored.push(k); },
      kdf: testKdf,
      fetchBlob: server.fetch,
    });
    expect(res).toEqual({ok: false, error: "not_found"});
    expect(stored).toEqual([]);
  });

  it("rejects a malformed code before any request", async () => {
    let requests = 0;
    const res = await receiveJoinCodeIos({
      input: "not-a-code",
      deviceKey: null,
      storeKey: async () => {},
      kdf: testKdf,
      fetchBlob: async () => { requests += 1; return null as never; },
    });
    expect(res).toEqual({ok: false, error: "invalid_code"});
    expect(requests).toBe(0);
  });
});
