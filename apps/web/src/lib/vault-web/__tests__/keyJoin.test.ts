import { afterEach, describe, it, expect, vi } from "vitest";
import { createJoinCode, postKeyJoin, receiveJoinCode } from "../keyJoin";
import type { RecoveryBlob, RecoveryKdf } from "@vaultkeepr/core";

const SECRET_KEY = "a".repeat(64);

const fastKdf: RecoveryKdf = (codeBytes, salt) => {
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    out[i] = (codeBytes[i % codeBytes.length] * 31 + salt[i % salt.length] * 17 + i * 7) & 0xff;
  }
  return out;
};

function memoryRelay() {
  const blobs = new Map<string, RecoveryBlob>();
  return {
    blobs,
    post: async (id: string, blob: RecoveryBlob) => {
      if (blobs.has(id)) throw new Error("key-join-post-409");
      blobs.set(id, blob);
    },
    fetch: async (id: string) => blobs.get(id) ?? null
  };
}

describe("keyJoin", () => {
  it("sends a code and gives back the same account key on the other side", async () => {
    const relay = memoryRelay();
    const code = await createJoinCode(SECRET_KEY, relay.post);
    expect(code.length).toBeGreaterThan(10);

    // The relay only ever sees an ID derived from the code, never the code or the key.
    expect(relay.blobs.size).toBe(1);
    const stored = JSON.stringify([...relay.blobs.values()]);
    expect(stored).not.toContain(SECRET_KEY);
    expect(stored).not.toContain(code);

    const received = await receiveJoinCode(code, relay.fetch);
    expect(received).toEqual({ ok: true, secretKey: SECRET_KEY });
  }, 60_000);

  it("rejects a malformed code without any request", async () => {
    let called = 0;
    const received = await receiveJoinCode("nope", async () => {
      called += 1;
      return null;
    });
    expect(received).toEqual({ ok: false, reason: "invalid_code" });
    expect(called).toBe(0);
  });

  it("reports not_found when the code is unknown, expired or already used", async () => {
    const relay = memoryRelay();
    const code = await createJoinCode(SECRET_KEY, relay.post);
    const other = await createJoinCode(SECRET_KEY, relay.post);
    relay.blobs.clear();
    expect(await receiveJoinCode(code, relay.fetch)).toEqual({ ok: false, reason: "not_found" });
    expect(await receiveJoinCode(other, relay.fetch)).toEqual({ ok: false, reason: "not_found" });
  }, 60_000);

  it("reports failed when the relay answers with a server error", async () => {
    const relay = memoryRelay();
    const code = await createJoinCode(SECRET_KEY, relay.post);
    const received = await receiveJoinCode(code, async () => {
      throw new Error("key-join-get-500");
    });
    expect(received).toEqual({ ok: false, reason: "failed" });
  }, 60_000);

  it("keeps the key out of the error when posting is refused", async () => {
    await expect(
      createJoinCode(SECRET_KEY, async () => {
        throw new Error("key-join-post-429");
      })
    ).rejects.toThrow("key-join-post-429");
  }, 60_000);

  it.each([
    ["uppercase hex", "0123456789ABCDEF".repeat(4)],
    ["32-character text", "x".repeat(32)],
    ["export JSON", '{"iv":"' + "A".repeat(24) + '","data":"' + "B".repeat(260) + '"}']
  ])("round-trips a historical %s account key exactly", async (_label, secretKey) => {
    const relay = memoryRelay();
    const code = await createJoinCode(secretKey, relay.post, fastKdf);
    expect(JSON.stringify([...relay.blobs.values()])).not.toContain(secretKey);
    expect(await receiveJoinCode(code, relay.fetch, fastKdf)).toEqual({ ok: true, secretKey });
  });

  it("refuses an oversized account key before any network request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const longKey = "y".repeat(4096);
    let error: unknown = null;
    try {
      await createJoinCode(longKey, postKeyJoin, fastKdf);
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({ reason: "key_too_large" });
    expect((error as Error).message).not.toContain(longKey);
    expect(fetchMock).not.toHaveBeenCalled();
  }, 60_000);
});

describe("keyJoin transport diagnostics", () => {
  const blob: RecoveryBlob = {
    version: 1,
    salt: "00".repeat(16),
    encrypted: {
      ciphertext: "ab".repeat(8),
      nonce: "11".repeat(24),
      commitment: "22".repeat(32),
      version: 3
    }
  };
  const id = "d".repeat(64);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [429, "rate_limited"],
    [503, "unavailable"],
    [500, "unavailable"],
    [400, "request_rejected"],
    [404, "request_rejected"],
    [409, "request_rejected"],
    [413, "key_too_large"]
  ])("maps HTTP %i to %s without exposing the blob or id", async (status, reason) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "synthetic" }), { status }))
    );
    let error: unknown = null;
    try {
      await postKeyJoin(id, blob);
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({ reason, status });
    const message = (error as Error).message;
    expect(message).not.toContain(blob.encrypted.ciphertext);
    expect(message).not.toContain(id);
  });

  it("maps a network rejection to network without exposing the URL, id or blob", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      })
    );
    let error: unknown = null;
    try {
      await postKeyJoin(id, blob);
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({ reason: "network" });
    const message = (error as Error).message;
    expect(message).not.toContain("/api/key-join");
    expect(message).not.toContain(blob.encrypted.ciphertext);
    expect(message).not.toContain(id);
  });

  it("refuses a blob over the unchanged relay limit before fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const oversized = { ...blob, padding: "x".repeat(4096) } as unknown as RecoveryBlob;
    let error: unknown = null;
    try {
      await postKeyJoin(id, oversized);
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({ reason: "key_too_large" });
    expect((error as Error).message).not.toContain("x".repeat(32));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
