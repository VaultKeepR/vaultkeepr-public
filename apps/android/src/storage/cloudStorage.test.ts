import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// The owner proof comes from the key: it is stubbed here, the requests are what is tested.
const proofFor = vi.hoisted(() =>
  vi.fn(async (address: string, action: string) => ({ signature: `0xsig-${action}`, message: `VaultKeepR:${address}:${action}:1` }))
);
vi.mock("../sync/ownerProof", () => ({ ownerProofOrNull: proofFor }));
vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromStorage: vi.fn() }));

import { uploadCloudFragment, deleteCloudFragments } from "./cloudStorage";

const ADDRESS = "0x" + "ab".repeat(20);
const fetchMock = vi.fn(async () => new Response('{"cid":"bafyUploaded"}', { status: 200 }));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockClear();
  proofFor.mockClear();
});

function bodyOf(call: number): Record<string, unknown> {
  return JSON.parse(String((fetchMock.mock.calls[call] as unknown as [string, { body: string }])[1].body));
}

describe("uploadCloudFragment: owner proof, no delegation", () => {
  it("sends a proof signed now for 'cloud-upload', and no delegation", async () => {
    const cid = await uploadCloudFragment(new Uint8Array([1, 2, 3]), ADDRESS);
    expect(cid).toBe("bafyUploaded");
    expect(proofFor).toHaveBeenCalledWith(ADDRESS, "cloud-upload");
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toMatch(/\/api\/cloud\/upload$/);
    const body = bodyOf(0);
    expect(body.signature).toBe("0xsig-cloud-upload");
    expect(body.message).toBe(`VaultKeepR:${ADDRESS}:cloud-upload:1`);
    expect(body).not.toHaveProperty("delegationSignature");
  });

  it("sends nothing when the account key is not readable", async () => {
    proofFor.mockResolvedValueOnce(null as never);
    await expect(uploadCloudFragment(new Uint8Array([1]), ADDRESS)).rejects.toThrow("clé du compte absente");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("deleteCloudFragments: one proof per request", () => {
  it("deletes the S3 fragments with 'cloud-delete' and unpins the IPFS ones with 'unpin'", async () => {
    await deleteCloudFragments(["s3_one", "bafyIpfs"], ADDRESS);
    expect(proofFor).toHaveBeenCalledWith(ADDRESS, "cloud-delete");
    expect(proofFor).toHaveBeenCalledWith(ADDRESS, "unpin");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toMatch(/\/api\/cloud\/delete$/);
    expect(String((fetchMock.mock.calls[1] as unknown as [string])[0])).toMatch(/\/api\/ipfs\/unpin$/);
    expect(bodyOf(0).message).toBe(`VaultKeepR:${ADDRESS}:cloud-delete:1`);
    expect(bodyOf(1).message).toBe(`VaultKeepR:${ADDRESS}:unpin:1`);
    expect(bodyOf(0)).not.toHaveProperty("delegationSignature");
    expect(bodyOf(1)).not.toHaveProperty("delegationSignature");
  });

  it("sends nothing when the account key is not readable", async () => {
    proofFor.mockResolvedValueOnce(null as never);
    await expect(deleteCloudFragments(["s3_one"], ADDRESS)).rejects.toThrow("clé du compte absente");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
