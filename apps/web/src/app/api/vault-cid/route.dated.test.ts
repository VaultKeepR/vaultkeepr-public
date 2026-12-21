import { describe, it, expect, afterAll, beforeAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-cid-dated-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

// Offline: the legacy exact-message path verifies with viem locally, never over RPC.
vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: () => ({ verifyMessage: (args: Parameters<typeof actual.verifyMessage>[0]) => actual.verifyMessage(args) })
  };
});
vi.mock("../ipfs/unpin", () => ({ unpinCid: vi.fn(async () => {}) }));
vi.mock("../ipfs/pinata", () => ({ pinataUnpin: vi.fn(async () => {}) }));

import { GET, POST } from "./route";
import { setCidForWallet } from "./store";

const owner = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());
const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const CID2 = "bafybeibbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const FIVE_MIN = 5 * 60 * 1000;

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
});

function publish(body: Record<string, unknown>) {
  return POST(new NextRequest("http://localhost/api/vault-cid", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }));
}

describe("POST /api/vault-cid: dated pointer update", () => {
  it("accepts an update the owner signed now, for the CID it names", async () => {
    const message = `VaultKeepR CID Update:${CID}:${Date.now()}`;
    const signature = await owner.signMessage({ message });
    const res = await publish({ walletAddress: owner.address, cid: CID, signature, message });
    expect(res.status).toBe(200);
    expect((await res.json()).cid).toBe(CID);
  });

  it("refuses an old update: a captured signature cannot move the pointer later", async () => {
    const message = `VaultKeepR CID Update:${CID2}:${Date.now() - FIVE_MIN - 1000}`;
    const signature = await owner.signMessage({ message });
    const res = await publish({ walletAddress: owner.address, cid: CID2, signature, message });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Signature invalide");
  });

  it("refuses an update whose message names another CID than the one published", async () => {
    const message = `VaultKeepR CID Update:${CID2}:${Date.now()}`;
    const signature = await owner.signMessage({ message });
    const res = await publish({ walletAddress: owner.address, cid: CID, signature, message });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Signature invalide");
  });

  it("refuses an update signed by someone else", async () => {
    const message = `VaultKeepR CID Update:${CID2}:${Date.now()}`;
    const signature = await stranger.signMessage({ message });
    const res = await publish({ walletAddress: owner.address, cid: CID2, signature, message });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Signature invalide");
  });

  it("still accepts the legacy exact message during the transition", async () => {
    const signature = await owner.signMessage({ message: `VaultKeepR CID Update:${CID2}` });
    const res = await publish({ walletAddress: owner.address, cid: CID2, signature });
    expect(res.status).toBe(200);
  });
});

function read(params: Record<string, string>) {
  const url = new URL("http://localhost/api/vault-cid");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return GET(new NextRequest(url));
}

describe("GET /api/vault-cid: dated read proof", () => {
  beforeAll(() => {
    setCidForWallet(owner.address, CID, Date.now());
  });

  it("reads the pointer with a proof the owner signed now for 'read'", async () => {
    const message = `VaultKeepR:${owner.address}:read:${Date.now()}`;
    const signature = await owner.signMessage({ message });
    const res = await read({ wallet: owner.address, signature, message });
    expect(res.status).toBe(200);
    expect((await res.json()).cid).toBe(CID);
  });

  it("refuses a proof made for another action (an upload proof cannot read the pointer)", async () => {
    const message = `VaultKeepR:${owner.address}:upload:${Date.now()}`;
    const signature = await owner.signMessage({ message });
    const res = await read({ wallet: owner.address, signature, message });
    expect(res.status).toBe(401);
    expect((await res.json()).cid).toBeUndefined();
  });

  it("refuses a stale read proof", async () => {
    const message = `VaultKeepR:${owner.address}:read:${Date.now() - FIVE_MIN - 1000}`;
    const signature = await owner.signMessage({ message });
    const res = await read({ wallet: owner.address, signature, message });
    expect(res.status).toBe(401);
    expect((await res.json()).cid).toBeUndefined();
  });

  it("refuses a read with no proof", async () => {
    const res = await read({ wallet: owner.address });
    expect(res.status).toBe(401);
  });

  it("still accepts the legacy opening message during the transition", async () => {
    const message = `VaultKeepR:${owner.address}`;
    const signature = await owner.signMessage({ message });
    const res = await read({ wallet: owner.address, signature, message });
    expect(res.status).toBe(200);
    expect((await res.json()).cid).toBe(CID);
  });
});
