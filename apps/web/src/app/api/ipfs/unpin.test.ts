import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { unpinCid } from "./unpin";

const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const CID_V0 = "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const ORIGINAL_API_URL = process.env.IPFS_API_URL;

beforeEach(() => {
  process.env.IPFS_API_URL = "http://127.0.0.1:5999";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (ORIGINAL_API_URL === undefined) delete process.env.IPFS_API_URL;
  else process.env.IPFS_API_URL = ORIGINAL_API_URL;
});

function stubFetch(status = 200) {
  const spy = vi.fn(async () => new Response(null, { status }));
  vi.stubGlobal("fetch", spy);
  return spy;
}

describe("IPFS node unpin client", () => {
  it("sends validated CIDs to the configured node with an encoded query and redirects disabled", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const cid of [CID, CID_V0]) {
      const spy = stubFetch(200);
      await unpinCid(`  ${cid}  `);
      expect(spy).toHaveBeenCalledTimes(1);
      const [input, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
      expect(input).toBe(`http://127.0.0.1:5999/api/v0/pin/rm?arg=${encodeURIComponent(cid)}`);
      expect(init.method).toBe("POST");
      expect(init.redirect).toBe("error");
    }
  });

  it("refuses malformed CIDs, query/path injections and S3 identifiers without any request", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const invalid = [
      `${CID}&arg=other`,
      `${CID}/../../pin/rm`,
      "ba\\@evil.example",
      "bafybeig@evil.example",
      "baexample123",
      "s3_" + "a".repeat(64),
      ""
    ];
    for (const cid of invalid) {
      const spy = stubFetch(200);
      await unpinCid(cid);
      expect(spy).not.toHaveBeenCalled();
    }
  });

  it("handles a 404 without throwing", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    stubFetch(404);
    await expect(unpinCid(CID)).resolves.toBeUndefined();
  });
});
