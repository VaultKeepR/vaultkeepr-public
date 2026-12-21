import { describe, it, expect, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { formatProofMessage } from "@/lib/proofMessage";

import { PATCH } from "./route";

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

function mainToggle(body: Record<string, unknown>) {
  return PATCH(new NextRequest("http://localhost/api/alias/main", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }));
}

describe("PATCH /api/alias/main: dated owner proof", () => {
  it("switches the main alias with a proof the owner signed now for 'alias-main'", async () => {
    const message = formatProofMessage(owner.address, "alias-main", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await mainToggle({ walletAddress: owner.address, mainAliasActive: false, signature, message });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, mainAliasActive: false });
  });

  it("refuses a proof made for another action", async () => {
    const message = formatProofMessage(owner.address, "alias-list", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await mainToggle({ walletAddress: owner.address, mainAliasActive: false, signature, message });
    expect(res.status).toBe(403);
  });

  it("refuses a stale proof", async () => {
    const message = formatProofMessage(owner.address, "alias-main", Date.now() - FIVE_MIN - 1000);
    const signature = await owner.signMessage({ message });
    const res = await mainToggle({ walletAddress: owner.address, mainAliasActive: false, signature, message });
    expect(res.status).toBe(403);
  });
});
