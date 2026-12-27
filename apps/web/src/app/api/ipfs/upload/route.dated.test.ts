import { describe, it, expect, afterAll, beforeAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { formatProofMessage } from "@/lib/proofMessage";
import { getCidForWallet } from "@/app/api/vault-cid/store";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-ipfs-dated-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

const IPFS_CID = "bafyIpfsTestCid";
const FIVE_MIN = 5 * 60 * 1000;
// A vault payload must be the JSON envelope the route checks (hex ciphertext, nonce, salt; version >= 3).
const VAULT_PAYLOAD = JSON.stringify({ version: 3, ciphertext: "ab".repeat(32), nonce: "cd".repeat(24), salt: "ef".repeat(16) });

// Offline: the legacy exact-message path verifies with viem locally, never over RPC.
vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: () => ({ verifyMessage: (args: Parameters<typeof actual.verifyMessage>[0]) => actual.verifyMessage(args) })
  };
});
// Pinning, backups and the fragment register are stubbed: no network, no disk outside the test directory.
vi.mock("../pinata", () => ({ pinataPinByHash: vi.fn(async () => {}), pinataUnpin: vi.fn(async () => {}) }));
vi.mock("../unpin", () => ({ unpinCid: vi.fn(async () => {}) }));
vi.mock("../fragment-pins", () => ({ recordFragmentPin: vi.fn(), isFragmentPinOwner: vi.fn(() => false), countDocumentPinsForWallet: vi.fn(() => 0), removeFragmentPin: vi.fn() }));
vi.mock("@/lib/s3Storage", () => ({
  uploadVaultBackup: vi.fn(async () => {}),
  uploadCloudFragment: vi.fn(async () => "bafyCloud"),
  deleteCloudFragments: vi.fn(async () => {}),
  isS3Cid: vi.fn(() => true)
}));

import { POST } from "./route";

const owner = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());

beforeAll(() => {
  // The IPFS node answers the add call with the CID; any other call fails.
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    url.includes("/api/v0/add")
      ? new Response(JSON.stringify({ Hash: IPFS_CID }), { status: 200 })
      : new Response("not found", { status: 404 })
  ));
});

afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
});

async function proof(action: string, ms: number, signer = owner) {
  const message = formatProofMessage(owner.address, action, ms);
  const signature = await signer.signMessage({ message });
  return { message, signature };
}

function upload(body: Record<string, unknown>) {
  return POST(new NextRequest("http://localhost/api/ipfs/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }));
}

describe("POST /api/ipfs/upload: document fragments, dated owner proof", () => {
  it("stores a fragment with a proof the owner signed now for 'upload'", async () => {
    const p = await proof("upload", Date.now());
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", isDocumentFragment: true, ...p });
    expect(res.status).toBe(200);
    expect((await res.json()).cid).toBe(IPFS_CID);
  });

  it("refuses a proof made for another action", async () => {
    const p = await proof("alias-list", Date.now());
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", isDocumentFragment: true, ...p });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Authentification requise (delegation ou signature)");
  });

  it("refuses a stale proof", async () => {
    const p = await proof("upload", Date.now() - FIVE_MIN - 1000);
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", isDocumentFragment: true, ...p });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Authentification requise (delegation ou signature)");
  });

  it("refuses a fragment with no proof", async () => {
    const res = await upload({ walletAddress: owner.address, encryptedPayload: "AAAA", isDocumentFragment: true });
    expect(res.status).toBe(403);
  });
});

describe("POST /api/ipfs/upload: vault, dated owner proof", () => {
  it("stores the vault with a proof the owner signed now for 'upload', and moves the pointer", async () => {
    const p = await proof("upload", Date.now());
    const res = await upload({ walletAddress: owner.address, encryptedPayload: VAULT_PAYLOAD, ...p });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.cid).toBe(IPFS_CID);
    expect(body.pointerWritten).toBe(true);
    expect(getCidForWallet(owner.address)?.cid).toBe(IPFS_CID);
  });

  it("refuses a stale proof", async () => {
    const p = await proof("upload", Date.now() - FIVE_MIN - 1000);
    const res = await upload({ walletAddress: owner.address, encryptedPayload: VAULT_PAYLOAD, ...p });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Delegation invalide");
  });

  it("refuses a proof made for another action", async () => {
    const p = await proof("cloud-upload", Date.now());
    const res = await upload({ walletAddress: owner.address, encryptedPayload: VAULT_PAYLOAD, ...p });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Delegation invalide");
  });

  it("refuses a proof signed by someone else", async () => {
    const p = await proof("upload", Date.now(), stranger);
    const res = await upload({ walletAddress: owner.address, encryptedPayload: VAULT_PAYLOAD, ...p });
    expect(res.status).toBe(403);
  });

  it("still accepts the legacy opening message during the transition", async () => {
    const message = `VaultKeepR:${owner.address}`;
    const signature = await owner.signMessage({ message });
    const res = await upload({ walletAddress: owner.address, encryptedPayload: VAULT_PAYLOAD, signature, message });
    expect(res.status).toBe(200);
  });
});
