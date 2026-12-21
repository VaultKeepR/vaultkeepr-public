import { describe, it, expect, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-alias-dated-"));
process.env.PREMIUM_STORE_DIR = TMP_DIR;

// The alias package needs a database: the listing path is tested with its answers stubbed.
vi.mock("@vaultkeepr/alias", () => ({
  findUserByWallet: vi.fn(async () => ({ id: 1, username: "abc", main_alias_active: true })),
  listAliasesByUserId: vi.fn(async () => []),
  ensureUser: vi.fn(async () => ({ id: 1 })),
  createAlias: vi.fn(async (_uid: number, local: string, site: string) => ({ id: 5, local_part: local, site_name: site, active: true })),
  generateRandomAlias: vi.fn(() => "x"),
  isLocalPartTaken: vi.fn(async () => false)
}));

import { formatProofMessage } from "@/lib/proofMessage";
import { GET, POST } from "./route";
import { getPremiumStore } from "../premium/store";

const owner = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());
const FIVE_MIN = 5 * 60 * 1000;

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.PREMIUM_STORE_DIR;
});

function list(params: Record<string, string>) {
  const url = new URL("http://localhost/api/alias");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return GET(new NextRequest(url));
}

describe("GET /api/alias: dated owner proof", () => {
  it("lists the aliases with a proof the owner signed now for 'alias-list'", async () => {
    const message = `VaultKeepR:${owner.address}:alias-list:${Date.now()}`;
    const signature = await owner.signMessage({ message });
    const res = await list({ wallet: owner.address, signature, message });
    expect(res.status).toBe(200);
    expect((await res.json()).mainAddress).toMatch(/^abc@/);
  });

  it("refuses a proof made for another action (a read proof cannot list aliases)", async () => {
    const message = `VaultKeepR:${owner.address}:read:${Date.now()}`;
    const signature = await owner.signMessage({ message });
    const res = await list({ wallet: owner.address, signature, message });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Signature invalide");
  });

  it("refuses a stale proof", async () => {
    const message = `VaultKeepR:${owner.address}:alias-list:${Date.now() - FIVE_MIN - 1000}`;
    const signature = await owner.signMessage({ message });
    const res = await list({ wallet: owner.address, signature, message });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Signature invalide");
  });

  it("refuses a proof signed by someone else", async () => {
    const message = `VaultKeepR:${owner.address}:alias-list:${Date.now()}`;
    const signature = await stranger.signMessage({ message });
    const res = await list({ wallet: owner.address, signature, message });
    expect(res.status).toBe(403);
  });

  it("refuses a request with no proof", async () => {
    const res = await list({ wallet: owner.address });
    expect(res.status).toBe(400);
  });

  it("still accepts a legacy signed message during the transition", async () => {
    const message = "VaultKeepR alias legacy";
    const signature = await owner.signMessage({ message });
    const res = await list({ wallet: owner.address, signature, message });
    expect(res.status).toBe(200);
  });
});


function create(body: Record<string, unknown>) {
  return POST(new NextRequest("http://localhost/api/alias", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }));
}

describe("POST /api/alias: dated owner proof", () => {
  // Creating an alias needs a licence: the licence is set for this account (store of the test dir).
  getPremiumStore().set(owner.address.toLowerCase(), "2099-01-01T00:00:00.000Z");

  it("creates an alias with a proof the owner signed now for 'alias-create'", async () => {
    const message = formatProofMessage(owner.address, "alias-create", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await create({ walletAddress: owner.address, realDestination: "dest@example.com", siteName: "example.com", signature, message });
    expect(res.status).toBe(200);
    expect((await res.json()).siteName).toBe("example.com");
  });

  it("refuses a proof made for 'alias-list' (another action)", async () => {
    const message = formatProofMessage(owner.address, "alias-list", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await create({ walletAddress: owner.address, realDestination: "dest@example.com", siteName: "example.com", signature, message });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("signature, message requis ou invalides");
  });

  it("refuses a stale proof", async () => {
    const message = formatProofMessage(owner.address, "alias-create", Date.now() - FIVE_MIN - 1000);
    const signature = await owner.signMessage({ message });
    const res = await create({ walletAddress: owner.address, realDestination: "dest@example.com", siteName: "example.com", signature, message });
    expect(res.status).toBe(403);
  });
});
