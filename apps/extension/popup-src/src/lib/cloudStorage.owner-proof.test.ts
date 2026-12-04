import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// The proof comes from the background (the key stays there): the message is stubbed, the requests are tested.
const sendMessage = vi.hoisted(() => vi.fn());
vi.mock("./chromeMessaging", () => ({ sendMessage }));
vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromStorage: vi.fn(), setIpfsGateways: vi.fn() }));

import { uploadCloudFragments, deleteCloudFragments } from "./cloudStorage";

const ADDRESS = "0x" + "ab".repeat(20);
const fetchMock = vi.fn(async () => new Response('{"cid":"bafyUploaded"}', { status: 200 }));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  sendMessage.mockImplementation(async (msg: { action: string; address: string }) => ({
    ok: true,
    signature: `0xsig-${msg.action}`,
    message: `VaultKeepR:${msg.address}:${msg.action}:1`
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockClear();
  sendMessage.mockReset();
});

function bodyOf(call: number): Record<string, unknown> {
  return JSON.parse(String((fetchMock.mock.calls[call] as unknown as [string, { body: string }])[1].body));
}

describe("popup cloud: one proof per request, asked to the background", () => {
  it("uploads a fragment with a proof for 'cloud-upload', and no delegation", async () => {
    const [cid] = await uploadCloudFragments([new Uint8Array([1, 2, 3])], ADDRESS);
    expect(cid).toBe("bafyUploaded");
    expect(sendMessage).toHaveBeenCalledWith({ type: "OWNER_PROOF", action: "cloud-upload", address: ADDRESS });
    const body = bodyOf(0);
    expect(body.signature).toBe("0xsig-cloud-upload");
    expect(body).not.toHaveProperty("delegationSignature");
  });

  it("deletes S3 fragments with 'cloud-delete' and unpins IPFS ones with 'unpin'", async () => {
    await deleteCloudFragments(["s3_one", "bafyIpfs"], ADDRESS);
    expect(sendMessage).toHaveBeenCalledWith({ type: "OWNER_PROOF", action: "cloud-delete", address: ADDRESS });
    expect(sendMessage).toHaveBeenCalledWith({ type: "OWNER_PROOF", action: "unpin", address: ADDRESS });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodyOf(0).signature).toBe("0xsig-cloud-delete");
    expect(bodyOf(1).signature).toBe("0xsig-unpin");
  });

  it("sends nothing when the background answers locked", async () => {
    sendMessage.mockResolvedValue({ ok: false, error: "locked" });
    await expect(uploadCloudFragments([new Uint8Array([1])], ADDRESS)).rejects.toThrow("clé du compte absente");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
