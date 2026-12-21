import { describe, it, expect, afterAll, beforeAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { formatProofMessage } from "@/lib/proofMessage";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-unpin-dated-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

vi.mock("../unpin", () => ({ unpinCid: vi.fn(async () => {}) }));
vi.mock("../pinata", () => ({ pinataUnpin: vi.fn(async () => {}) }));

import { POST } from "./route";
import { unpinCid } from "../unpin";
import { pinataUnpin } from "../pinata";
import { setCidForWallet } from "../../vault-cid/store";

const owner = privateKeyToAccount(generatePrivateKey());
const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const NOT_OWNED = "bafybeizzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz";
const FIVE_MIN = 5 * 60 * 1000;

beforeAll(() => {
  setCidForWallet(owner.address, CID, Date.now());
});

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
});

function unpin(body: Record<string, unknown>) {
  return POST(new NextRequest("http://localhost/api/ipfs/unpin", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }));
}

async function proofFor(action: string, ms: number, signer = owner) {
  const message = formatProofMessage(owner.address, action, ms);
  const signature = await signer.signMessage({ message });
  return { signature, message };
}

describe("POST /api/ipfs/unpin: dated owner proof", () => {
  it("unpins a CID the account owns, with a proof it signed now for 'unpin'", async () => {
    vi.mocked(unpinCid).mockClear();
    const p = await proofFor("unpin", Date.now());
    const res = await unpin({ walletAddress: owner.address, cids: [CID], ...p });
    expect(res.status).toBe(200);
    expect((await res.json()).unpinned).toBe(1);
    expect(unpinCid).toHaveBeenCalledWith(CID);
  });

  it("refuses a stale proof and unpins nothing", async () => {
    vi.mocked(unpinCid).mockClear();
    const p = await proofFor("unpin", Date.now() - FIVE_MIN - 1000);
    const res = await unpin({ walletAddress: owner.address, cids: [CID], ...p });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Preuve invalide");
    expect(unpinCid).not.toHaveBeenCalled();
  });

  it("refuses a proof made for another action (an upload proof cannot unpin)", async () => {
    vi.mocked(unpinCid).mockClear();
    const p = await proofFor("upload", Date.now());
    const res = await unpin({ walletAddress: owner.address, cids: [CID], ...p });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Preuve invalide");
    expect(unpinCid).not.toHaveBeenCalled();
  });

  it("keeps the ownership check: a valid proof does not unpin a CID the account does not own", async () => {
    vi.mocked(unpinCid).mockClear();
    const p = await proofFor("unpin", Date.now());
    const res = await unpin({ walletAddress: owner.address, cids: [NOT_OWNED], ...p });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Certains CIDs n'appartiennent pas à ce compte");
    expect(unpinCid).not.toHaveBeenCalled();
  });

  it("without any proof or delegation, the request is still refused", async () => {
    const res = await unpin({ walletAddress: owner.address, cids: [CID] });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Authentification requise (delegation)");
  });

  it("keeps non-IPFS S3 identifiers out of the IPFS node and Pinata unpin paths", async () => {
    vi.mocked(unpinCid).mockClear();
    vi.mocked(pinataUnpin).mockClear();
    const s3Owner = privateKeyToAccount(generatePrivateKey());
    const s3Cid = "s3_" + "ab".repeat(32);
    setCidForWallet(s3Owner.address, s3Cid, Date.now());
    const message = formatProofMessage(s3Owner.address, "unpin", Date.now());
    const signature = await s3Owner.signMessage({ message });
    const res = await unpin({ walletAddress: s3Owner.address, cids: [s3Cid], signature, message });
    expect(res.status).toBe(200);
    expect(unpinCid).not.toHaveBeenCalled();
    expect(pinataUnpin).not.toHaveBeenCalled();
  });
});
