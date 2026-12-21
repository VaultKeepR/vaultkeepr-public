import { describe, it, expect, afterAll, beforeEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-cid-pv-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

// Offline: the legacy exact-message path verifies with viem locally, never over RPC.
vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: () => ({ verifyMessage: (args: Parameters<typeof actual.verifyMessage>[0]) => actual.verifyMessage(args) })
  };
});
// The route rate-limits per IP; a test file is one IP, so the limiter is neutralised
// (the limiter itself is covered by its own tests).
vi.mock("@/lib/rateLimit", () => ({
  checkRateLimit: () => ({ allowed: true, retryAfterMs: 0 }),
  getClientIp: () => "127.0.0.1",
  rateLimitResponse: () => new Response(null, { status: 429 })
}));
vi.mock("../ipfs/unpin", () => ({ unpinCid: vi.fn(async () => {}) }));
vi.mock("../ipfs/pinata", () => ({ pinataUnpin: vi.fn(async () => {}) }));

import { GET, POST } from "./route";
import { setCidForWallet } from "./store";
import { logger } from "@vaultkeepr/logger";

const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const CID2 = "bafybeibbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const CID3 = "bafybeicccccccccccccccccccccccccccccccccccccccccccccccccccc";

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
});

function freshOwner() {
  return privateKeyToAccount(generatePrivateKey());
}

function publish(body: Record<string, unknown>) {
  return POST(new NextRequest("http://localhost/api/vault-cid", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }));
}

function read(params: Record<string, string>) {
  const url = new URL("http://localhost/api/vault-cid");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return GET(new NextRequest(url));
}

type Owner = ReturnType<typeof freshOwner>;

/** Writes the pointer for `owner` with the versions the writer announces. */
async function write(owner: Owner, cid: string, extra: Record<string, unknown> = {}) {
  const message = `VaultKeepR CID Update:${cid}:${Date.now()}`;
  const signature = await owner.signMessage({ message });
  return publish({ walletAddress: owner.address, cid, signature, message, ...extra });
}

/** Reads the pointer with a proof the owner signed right now for the 'read' action. */
async function readAs(owner: Owner) {
  const message = `VaultKeepR:${owner.address}:read:${Date.now()}`;
  const signature = await owner.signMessage({ message });
  return read({ wallet: owner.address, signature, message });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/vault-cid: announced payload version", () => {
  it("stores the version a v5 writer announces and exposes the reader floor", async () => {
    const owner = freshOwner();
    const res = await write(owner, CID, { payloadVersion: 5, clientVersion: "1.8.13" });
    expect(res.status).toBe(200);
    expect((await res.json()).minReaderVersion).toBe("1.8.13");

    const readRes = await readAs(owner);
    expect(readRes.status).toBe(200);
    const body = await readRes.json();
    expect(body.cid).toBe(CID);
    expect(body.payloadVersion).toBe(5);
    expect(body.minReaderVersion).toBe("1.8.13");
    expect(body.clientVersion).toBe("1.8.13");
  });

  it("stores a v4 write with no reader floor", async () => {
    const owner = freshOwner();
    const res = await write(owner, CID, { payloadVersion: 4, clientVersion: "1.8.12" });
    expect(res.status).toBe(200);
    const body = await (await readAs(owner)).json();
    expect(body.payloadVersion).toBe(4);
    expect(body.minReaderVersion).toBeNull();
  });

  it("accepts the same version again", async () => {
    const owner = freshOwner();
    expect((await write(owner, CID, { payloadVersion: 5 })).status).toBe(200);
    expect((await write(owner, CID2, { payloadVersion: 5 })).status).toBe(200);
    expect((await (await readAs(owner)).json()).cid).toBe(CID2);
  });

  it("keeps the stored floor when an older build announces nothing", async () => {
    const owner = freshOwner();
    expect((await write(owner, CID, { payloadVersion: 5 })).status).toBe(200);
    expect((await write(owner, CID2)).status).toBe(200);

    const body = await (await readAs(owner)).json();
    expect(body.cid).toBe(CID2);
    expect(body.payloadVersion).toBe(5);
    expect(body.minReaderVersion).toBe("1.8.13");
  });

  it("exposes no version at all for an entry written before this lot", async () => {
    const owner = freshOwner();
    setCidForWallet(owner.address, CID, Date.now());
    const body = await (await readAs(owner)).json();
    expect(body.cid).toBe(CID);
    expect(body.payloadVersion).toBeNull();
    expect(body.minReaderVersion).toBeNull();
    expect(body.clientVersion).toBeUndefined();
  });
});

describe("POST /api/vault-cid: downgrade attempt", () => {
  it("refuses a payload version below the pointer with a 409 downgrade-attempt", async () => {
    const owner = freshOwner();
    expect((await write(owner, CID, { payloadVersion: 5, clientVersion: "1.8.13" })).status).toBe(200);

    const res = await write(owner, CID2, { payloadVersion: 4, clientVersion: "1.8.12" });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("downgrade-attempt");
    expect(body.announced).toEqual({ payloadVersion: 4, clientVersion: "1.8.12" });
    expect(body.stored).toEqual({ payloadVersion: 5, minReaderVersion: "1.8.13" });
  });

  it("leaves the pointer untouched after a refusal", async () => {
    const owner = freshOwner();
    expect((await write(owner, CID, { payloadVersion: 5 })).status).toBe(200);
    expect((await write(owner, CID2, { payloadVersion: 3 })).status).toBe(409);

    const body = await (await readAs(owner)).json();
    expect(body.cid).toBe(CID);
    expect(body.payloadVersion).toBe(5);
  });

  it("journalises the refusal before answering, comparing announced and stored versions", async () => {
    const entries: Array<Record<string, unknown>> = [];
    const errorSpy = vi.spyOn(logger, "error").mockImplementation((...args: unknown[]) => {
      entries.push((args[1] || {}) as Record<string, unknown>);
    });

    const owner = freshOwner();
    expect((await write(owner, CID, { payloadVersion: 5 })).status).toBe(200);
    const res = await write(owner, CID2, { payloadVersion: 2, clientVersion: "1.4.0" });
    expect(res.status).toBe(409);

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      event: "pq_pointer_downgrade_attempt",
      announcedPayloadVersion: 2,
      announcedClientVersion: "1.4.0",
      storedPayloadVersion: 5,
      versionDelta: -3,
      minReaderVersion: "1.8.13"
    });
    // The wallet is journalised, never in full.
    expect(String(entries[0].wallet)).not.toContain(owner.address.slice(2, 12));
  });

  it("does not journal anything for an accepted write", async () => {
    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
    const owner = freshOwner();
    expect((await write(owner, CID, { payloadVersion: 4 })).status).toBe(200);
    expect((await write(owner, CID2, { payloadVersion: 4 })).status).toBe(200);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("does not treat an announcement as a downgrade when the pointer has no version", async () => {
    const owner = freshOwner();
    setCidForWallet(owner.address, CID, Date.now());
    expect((await write(owner, CID2, { payloadVersion: 4 })).status).toBe(200);
    const body = await (await readAs(owner)).json();
    expect(body.cid).toBe(CID2);
    expect(body.payloadVersion).toBe(4);
  });

  it("never lets a version 1 writer touch a v5 pointer", async () => {
    const owner = freshOwner();
    expect((await write(owner, CID, { payloadVersion: 5 })).status).toBe(200);
    expect((await write(owner, CID3, { payloadVersion: 1 })).status).toBe(409);
    expect((await (await readAs(owner)).json()).cid).toBe(CID);
  });
});

describe("POST /api/vault-cid: malformed version fields", () => {
  it.each([0, -1, 6, 99, 4.5])("refuses payloadVersion %s", async (value) => {
    const owner = freshOwner();
    const res = await write(owner, CID, { payloadVersion: value });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("payloadVersion invalide");
    expect((await (await readAs(owner)).json()).cid).toBeNull();
  });

  it("refuses a payloadVersion sent as a string", async () => {
    const owner = freshOwner();
    const res = await write(owner, CID, { payloadVersion: "5" });
    expect(res.status).toBe(400);
  });

  it("refuses a clientVersion that is not a version string", async () => {
    const owner = freshOwner();
    for (const bad of ["1.8.13 beta", "<script>", "x".repeat(64)]) {
      const res = await write(owner, CID, { payloadVersion: 5, clientVersion: bad });
      expect(res.status, bad).toBe(400);
      expect((await res.json()).error).toBe("clientVersion invalide");
    }
    expect((await (await readAs(owner)).json()).cid).toBeNull();
  });
});
