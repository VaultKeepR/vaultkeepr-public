import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { prepareKeyJoin, joinWithKeyCode, generateRecoveryCode, type RecoveryBlob } from "@vaultkeepr/core";
import { GET, POST } from "./route";
import { JOIN_MAX_ENTRIES, joinCount, putJoin, takeJoin } from "./store";

const SK = "0123456789abcdef".repeat(4);

function postRequest(body: unknown): NextRequest {
  return new NextRequest("https://app.test/api/key-join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function getRequest(query: string): NextRequest {
  return new NextRequest(`https://app.test/api/key-join?${query}`);
}

// The real route handlers and the real client functions, with the real Argon2id parameters.
const postToServer = async (id: string, blob: unknown): Promise<void> => {
  const res = await POST(postRequest({ id, blob }));
  if (res.status !== 201) throw new Error(`post refused: ${res.status}`);
};

const fetchFromServer = async (id: string): Promise<RecoveryBlob | null> => {
  const res = await GET(getRequest(`id=${id}`));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`get refused: ${res.status}`);
  return ((await res.json()) as { blob: RecoveryBlob }).blob;
};

describe("POST and GET /api/key-join: the phrase flow through the real routes", () => {
  it("moves the secret key from one device to another, and only once", async () => {
    const { code } = await prepareKeyJoin(SK, postToServer);

    expect(await joinWithKeyCode(code, fetchFromServer)).toBe(SK);
    await expect(joinWithKeyCode(code, fetchFromServer)).rejects.toMatchObject({ code: "not_found" });
  }, 120_000);

  it("keeps the real blob when someone reads with another code", async () => {
    const { code } = await prepareKeyJoin(SK, postToServer);
    await expect(joinWithKeyCode(generateRecoveryCode(), fetchFromServer)).rejects.toMatchObject({
      code: "not_found",
    });

    expect(await joinWithKeyCode(code, fetchFromServer)).toBe(SK);
  }, 120_000);

  it("refuses a second blob under the same ID with 409", async () => {
    const id = "c".repeat(64);
    const blob = { version: 1, salt: "00", encrypted: { nonce: "00", ciphertext: "00" } };

    expect((await POST(postRequest({ id, blob }))).status).toBe(201);
    expect((await POST(postRequest({ id, blob }))).status).toBe(409);
  });

  it("refuses a malformed ID, a missing blob, and an oversized blob", async () => {
    const blob = { version: 1, salt: "00", encrypted: { nonce: "00", ciphertext: "00" } };

    expect((await POST(postRequest({ id: "not-hex", blob }))).status).toBe(400);
    expect((await POST(postRequest({ id: "d".repeat(64) }))).status).toBe(400);
    expect((await POST(postRequest({ id: "e".repeat(64), blob: "text" }))).status).toBe(400);
    const big = { version: 1, padding: "x".repeat(5000) };
    expect((await POST(postRequest({ id: "f".repeat(64), blob: big }))).status).toBe(413);
  });

  it("answers GET with 400 for a malformed ID, and 404 for an unknown one", async () => {
    expect((await GET(getRequest("id=short"))).status).toBe(400);
    expect((await GET(getRequest(`id=${"9".repeat(64)}`))).status).toBe(404);
  });

  it("never caches an answer", async () => {
    const res = await GET(getRequest(`id=${"8".repeat(64)}`));
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("answers 429 once the POST rate limit is exhausted for one client", async () => {
    const ip = "203.0.113.42";
    const request = () =>
      new NextRequest("https://app.test/api/key-join", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-ray": "test", "cf-connecting-ip": ip },
        body: "{}"
      });
    for (let i = 0; i < 20; i += 1) {
      expect((await POST(request())).status).toBe(400);
    }
    const limited = await POST(request());
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  it("answers 503 when the in-memory store is full", async () => {
    const added: string[] = [];
    for (let i = 0; joinCount() < JOIN_MAX_ENTRIES; i += 1) {
      const id = `9${i.toString(16).padStart(63, "0")}`;
      expect(putJoin(id, { version: 1 })).toBe("stored");
      added.push(id);
    }
    try {
      const res = await POST(
        new NextRequest("https://app.test/api/key-join", {
          method: "POST",
          headers: { "content-type": "application/json", "cf-ray": "test", "cf-connecting-ip": "203.0.113.43" },
          body: JSON.stringify({
            id: "f".repeat(64),
            blob: { version: 1, salt: "00", encrypted: { nonce: "00", ciphertext: "00" } }
          })
        })
      );
      expect(res.status).toBe(503);
    } finally {
      for (const id of added) takeJoin(id);
    }
  });
});
