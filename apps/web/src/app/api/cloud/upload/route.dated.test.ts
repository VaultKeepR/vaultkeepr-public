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
  isS3Cid: vi.fn(() => true),
  computeContentId: vi.fn(() => "s3_test"),
  cloudFragmentKey: vi.fn((wallet: string, cid: string) => `cloud/${wallet.toLowerCase()}/${cid}`),
  getWalletCloudUsage: vi.fn(async () => ({ totalBytes: 0, sizes: new Map<string, number>() }))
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

function upload(body: Record<string, unknown>) {
  return POST(new NextRequest("http://localhost/api/cloud/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }));
}

describe("POST /api/cloud/upload: dated owner proof", () => {
  it("uploads a fragment with a proof the owner signed now for 'cloud-upload'", async () => {
    const p = await proof("cloud-upload", Date.now());
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", ...p });
    expect(res.status).toBe(200);
    expect((await res.json()).cid).toBe("bafyCloudFragment");
  });

  it("refuses a proof made for 'cloud-delete' (an action of its own)", async () => {
    const p = await proof("cloud-delete", Date.now());
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", ...p });
    expect(res.status).toBe(403);
  });

  it("refuses a stale proof", async () => {
    const p = await proof("cloud-upload", Date.now() - FIVE_MIN - 1000);
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", ...p });
    expect(res.status).toBe(403);
  });

  it("refuses a proof signed by someone else", async () => {
    const p = await proof("cloud-upload", Date.now(), stranger);
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", ...p });
    expect(res.status).toBe(403);
  });

  it("refuses an upload that would exceed the free cloud quota", async () => {
    const s3 = await import("@/lib/s3Storage");
    vi.mocked(s3.getWalletCloudUsage).mockResolvedValueOnce({
      totalBytes: 10 * 1024 * 1024,
      sizes: new Map<string, number>()
    });
    const p = await proof("cloud-upload", Date.now());
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", ...p });
    expect(res.status).toBe(413);
    expect((await res.json()).code).toBe("cloud_quota_exceeded");
  });

  it("still accepts the legacy exact message during the transition", async () => {
    const message = cloudUploadMessage(owner.address);
    const signature = await owner.signMessage({ message });
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", signature, message });
    expect(res.status).toBe(200);
  });
});
