import { describe, it, expect, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { formatProofMessage } from "@/lib/proofMessage";

import { PATCH, DELETE } from "./route";

// The alias package needs a database: its answers are stubbed here.
vi.mock("@vaultkeepr/alias", () => ({
  findUserByWallet: vi.fn(async () => ({ id: 1, username: "abc", main_alias_active: true })),
  listAliasesByUserId: vi.fn(async () => []),
  ensureUser: vi.fn(async () => ({ id: 1 })),
  createAlias: vi.fn(async (_uid: number, local: string, site: string) => ({ id: 5, local_part: local, site_name: site, active: true })),
  generateRandomAlias: vi.fn(() => "x"),
  isLocalPartTaken: vi.fn(async () => false),
  setMainAliasActive: vi.fn(async () => true),
  setAliasActive: vi.fn(async () => true),
  deleteAlias: vi.fn(async () => true)
}));

const FIVE_MIN = 5 * 60 * 1000;

const owner = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());

const params = (id: string) => ({ params: Promise.resolve({ id }) });

function toggle(body: Record<string, unknown>) {
  return PATCH(new NextRequest("http://localhost/api/alias/7", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }), params("7"));
}

function remove(query: Record<string, string>) {
  const url = new URL("http://localhost/api/alias/7");
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  return DELETE(new NextRequest(url, { method: "DELETE" }), params("7"));
}

describe("PATCH /api/alias/[id]: dated owner proof", () => {
  it("toggles an alias with a proof the owner signed now for 'alias-toggle'", async () => {
    const message = formatProofMessage(owner.address, "alias-toggle", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await toggle({ walletAddress: owner.address, active: true, signature, message });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, active: true });
  });

  it("refuses a proof made for another action", async () => {
    const message = formatProofMessage(owner.address, "alias-list", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await toggle({ walletAddress: owner.address, active: true, signature, message });
    expect(res.status).toBe(403);
  });
});

describe("DELETE /api/alias/[id]: dated owner proof", () => {
  it("deletes an alias with a proof the owner signed now for 'alias-delete'", async () => {
    const message = formatProofMessage(owner.address, "alias-delete", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await remove({ wallet: owner.address, signature, message });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("refuses a stale proof", async () => {
    const message = formatProofMessage(owner.address, "alias-delete", Date.now() - FIVE_MIN - 1000);
    const signature = await owner.signMessage({ message });
    const res = await remove({ wallet: owner.address, signature, message });
    expect(res.status).toBe(403);
  });
});
