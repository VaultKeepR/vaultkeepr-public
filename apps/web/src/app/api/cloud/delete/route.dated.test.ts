import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { formatProofMessage } from "@/lib/proofMessage";
import { cloudUploadMessage, cloudDeleteMessage } from "@/lib/walletAuth";

// Offline: the legacy exact-message path verifies with viem locally, never over RPC.
vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: () => ({ verifyMessage: (args: Parameters<typeof actual.verifyMessage>[0]) => actual.verifyMessage(args) })
  };
});
// S3 is stubbed: no network, no bucket.
vi.mock("@/lib/s3Storage", () => ({
  uploadCloudFragment: vi.fn(async () => "bafyCloudFragment"),
  deleteCloudFragments: vi.fn(async () => {}),
  isS3Cid: vi.fn(() => true)
}));

const owner = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());
const FIVE_MIN = 5 * 60 * 1000;

async function proof(action: string, ms: number, signer = owner) {
  const message = formatProofMessage(owner.address, action, ms);
  const signature = await signer.signMessage({ message });
  return { message, signature };
}

import { POST } from "./route";

const CID_A = "s3:bafyCloudA";

function remove(body: Record<string, unknown>) {
  return POST(new NextRequest("http://localhost/api/cloud/delete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }));
}

describe("POST /api/cloud/delete: dated owner proof", () => {
  it("deletes fragments with a proof the owner signed now for 'cloud-delete'", async () => {
    const p = await proof("cloud-delete", Date.now());
    const res = await remove({ walletAddress: owner.address, cids: [CID_A], ...p });
    expect(res.status).toBe(200);
  });

  it("refuses a proof made for 'cloud-upload' (an action of its own)", async () => {
    const p = await proof("cloud-upload", Date.now());
    const res = await remove({ walletAddress: owner.address, cids: [CID_A], ...p });
    expect(res.status).toBe(403);
  });

  it("refuses a stale proof", async () => {
    const p = await proof("cloud-delete", Date.now() - FIVE_MIN - 1000);
    const res = await remove({ walletAddress: owner.address, cids: [CID_A], ...p });
    expect(res.status).toBe(403);
  });
});
