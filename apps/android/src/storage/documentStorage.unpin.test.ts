import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// The owner proof comes from the key: it is stubbed here, the request is what is tested.
const proofFor = vi.hoisted(() =>
  vi.fn(async (address: string, action: string) => ({ signature: `0xsig-${action}`, message: `VaultKeepR:${address}:${action}:1` }))
);
vi.mock("../sync/ownerProof", () => ({ ownerProofOrNull: proofFor }));
vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromStorage: vi.fn() }));
vi.mock("@vaultkeepr/logger", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { unpinDocumentFragments } from "./documentStorage";

const ADDRESS = "0x" + "ab".repeat(20);
const CID = "bafy" + "x".repeat(40);
const sent: { url: string; body: string }[] = [];

// The module sends with XMLHttpRequest: a minimal stand-in records the request and answers 200.
class FakeXHR {
  status = 200;
  responseText = "{}";
  timeout = 0;
  url = "";
  onload?: () => void;
  onerror?: () => void;
  ontimeout?: () => void;
  open(_method: string, url: string) { this.url = url; }
  setRequestHeader() {}
  send(body: string) {
    sent.push({ url: this.url, body });
    queueMicrotask(() => this.onload?.());
  }
}

beforeEach(() => {
  vi.stubGlobal("XMLHttpRequest", FakeXHR);
});

afterEach(() => {
  vi.unstubAllGlobals();
  sent.length = 0;
  proofFor.mockClear();
});

describe("unpinDocumentFragments: owner proof for 'unpin', no delegation", () => {
  it("unpins with a proof the owner signed now for 'unpin'", async () => {
    await unpinDocumentFragments([CID], ADDRESS);
    expect(proofFor).toHaveBeenCalledWith(ADDRESS, "unpin");
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toMatch(/\/api\/ipfs\/unpin$/);
    const body = JSON.parse(sent[0].body);
    expect(body.signature).toBe("0xsig-unpin");
    expect(body.message).toBe(`VaultKeepR:${ADDRESS}:unpin:1`);
    expect(body).not.toHaveProperty("delegationSignature");
  });

  it("sends nothing without a readable key", async () => {
    proofFor.mockResolvedValueOnce(null as never);
    await unpinDocumentFragments([CID], ADDRESS);
    expect(sent).toHaveLength(0);
  });
});
