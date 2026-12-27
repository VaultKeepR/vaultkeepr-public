import { describe, it, expect, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-dated-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;

// Offline: a dated proof is verified locally with viem, never over RPC.
vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: () => ({ verifyMessage: (args: Parameters<typeof actual.verifyMessage>[0]) => actual.verifyMessage(args) })
  };
});

import { POST } from "./route";
import { formatProofMessage } from "@/lib/proofMessage";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";

const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
const stranger = privateKeyToAccount(generatePrivateKey());
const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const FIVE_MIN = 5 * 60 * 1000;

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
});

async function proof(signer: typeof owner, address: string, action: string, at: number) {
  const message = formatProofMessage(address, action, at);
  return { signature: await signer.signMessage({ message }), message };
}

// The route checks that the authenticated wallet is the owner: the client sends both, as the package does.
function store(body: { owner: string; cid: string } & Record<string, unknown>) {
  return POST(new NextRequest("http://localhost/api/legacy/beneficiaries-cid", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ walletAddress: body.owner, ...body })
  }));
}

describe("legacy beneficiaries store: a dated proof for 'legacy-beneficiaries'", () => {
  it("accepts a proof the owner signed now for this action", async () => {
    const p = await proof(owner, owner.address, "legacy-beneficiaries", Date.now());
    const res = await store({ owner: owner.address, cid: CID, ...p });
    expect(res.status).toBe(200);
    expect((await res.json()).cid).toBe(CID);
  });

  it("refuses a proof for another action (the upload's)", async () => {
    const p = await proof(owner, owner.address, "upload", Date.now());
    expect((await store({ owner: owner.address, cid: CID, ...p })).status).toBe(403);
  });

  it("refuses a proof outside the five-minute window", async () => {
    const p = await proof(owner, owner.address, "legacy-beneficiaries", Date.now() - FIVE_MIN - 60_000);
    expect((await store({ owner: owner.address, cid: CID, ...p })).status).toBe(403);
  });

  it("refuses a proof signed by another account", async () => {
    const p = await proof(stranger, owner.address, "legacy-beneficiaries", Date.now());
    expect((await store({ owner: owner.address, cid: CID, ...p })).status).toBe(403);
  });

  it("refuses a request without any proof", async () => {
    expect((await store({ owner: owner.address, cid: CID })).status).toBe(403);
  });
});
