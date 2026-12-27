import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The store reads this directory at first use, so it must be set before the import.
const SHARE_STORE_DIR = mkdtempSync(join(tmpdir(), "vk-share-"));
process.env.SHARE_STORE_DIR = SHARE_STORE_DIR;
process.env.TRUSTED_PROXY_IPS = "127.0.0.1";

let POST: typeof import("../route").POST;
let DELETE: typeof import("../[id]/route").DELETE;
let getShareStore: typeof import("../store").getShareStore;

beforeAll(async () => {
  ({ POST } = await import("../route"));
  ({ DELETE } = await import("../[id]/route"));
  ({ getShareStore } = await import("../store"));
});

afterAll(() => {
  rmSync(SHARE_STORE_DIR, { recursive: true, force: true });
  delete process.env.SHARE_STORE_DIR;
  delete process.env.TRUSTED_PROXY_IPS;
});

const PIN_HASH = "a".repeat(64);
const DELETE_TOKEN = "b".repeat(64);

let counter = 0;
const nextId = () => `share-${++counter}`;
// One IP per request so the 5/minute creation limit never interferes.
const nextIp = () => `10.0.0.${counter + 1}`;

function createShare(overrides: Record<string, unknown> = {}) {
  const body = {
    id: nextId(),
    blob: "ab".repeat(32),
    expiresAt: Date.now() + 60 * 60 * 1000,
    maxViews: 1,
    pinHash: PIN_HASH,
    deleteToken: DELETE_TOKEN,
    ...overrides
  };
  return POST(
    new NextRequest(new URL("http://localhost/api/share"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": nextIp() },
      body: JSON.stringify(body)
    })
  );
}

function deleteShare(id: string, headers: Record<string, string> = {}) {
  return DELETE(
    new NextRequest(new URL(`http://localhost/api/share/${id}`), {
      method: "DELETE",
      headers: { "x-real-ip": nextIp(), ...headers }
    }),
    { params: Promise.resolve({ id }) }
  );
}

describe("DELETE /api/share/[id]", () => {
  it("refuses to delete without the token, so a recipient cannot kill the share", async () => {
    const id = nextId();
    expect((await createShare({ id })).status).toBe(200);

    const res = await deleteShare(id);

    expect(res.status).toBe(403);
    expect(getShareStore().has(id)).toBe(true);
  });

  it("deletes with the token the creator kept", async () => {
    const id = nextId();
    expect((await createShare({ id })).status).toBe(200);

    const res = await deleteShare(id, { "x-delete-token": DELETE_TOKEN });

    expect(res.status).toBe(200);
    expect(getShareStore().has(id)).toBe(false);
  });

  it("still deletes a share created before the token existed", async () => {
    const id = nextId();
    expect((await createShare({ id, deleteToken: undefined })).status).toBe(200);

    const res = await deleteShare(id);

    expect(res.status).toBe(200);
    expect(getShareStore().has(id)).toBe(false);
  });
});

describe("POST /api/share bounds", () => {
  it("refuses to overwrite an existing share id", async () => {
    const id = nextId();
    expect((await createShare({ id })).status).toBe(200);

    const res = await createShare({ id, blob: "cd".repeat(64) });

    expect(res.status).toBe(409);
  });

  it("refuses a blob above the cap", async () => {
    const res = await createShare({ blob: "a".repeat(16 * 1024 * 1024 + 2) });

    expect(res.status).toBe(413);
  });

  it("refuses out-of-range views and absurd expiry", async () => {
    expect((await createShare({ maxViews: 10_000_000 })).status).toBe(400);
    expect((await createShare({ expiresAt: Date.now() + 200 * 365 * 24 * 3600 * 1000 })).status).toBe(400);
  });

  it("refuses a payload that is not a hex blob", async () => {
    expect((await createShare({ blob: "not-hex" })).status).toBe(400);
  });
});
