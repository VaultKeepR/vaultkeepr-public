import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pinataPinByHash, pinataUnpin } from "./pinata";

const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const CID_V0 = "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const ORIGINAL_JWT = process.env.PINATA_JWT;

beforeEach(() => {
  process.env.PINATA_JWT = "synthetic-test-jwt";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (ORIGINAL_JWT === undefined) delete process.env.PINATA_JWT;
  else process.env.PINATA_JWT = ORIGINAL_JWT;
});

function stubFetch(status = 200) {
  const spy = vi.fn(async () => new Response(null, { status }));
  vi.stubGlobal("fetch", spy);
  return spy;
}

describe("Pinata client — validated destinations", () => {
  it("sends a valid CIDv0/CIDv1 unpin to the fixed Pinata endpoint with redirects disabled", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const cid of [CID, CID_V0]) {
      const spy = stubFetch(200);
      await pinataUnpin(`  ${cid}  `);
      expect(spy).toHaveBeenCalledTimes(1);
      const [input, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
      expect(input).toBe(`https://api.pinata.cloud/pinning/unpin/${cid}`);
      expect(init.method).toBe("DELETE");
      expect(init.redirect).toBe("error");
      expect((init.headers as Record<string, string>).Authorization).toBe("Bearer synthetic-test-jwt");
    }
  });

  it("pins a valid CID by hash on the fixed endpoint with redirects disabled", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const spy = stubFetch(200);
    await pinataPinByHash(CID, "vault");
    expect(spy).toHaveBeenCalledTimes(1);
    const [input, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(input).toBe("https://api.pinata.cloud/pinning/pinByHash");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    const body = JSON.parse(String(init.body)) as { hashToPin: string; pinataMetadata: { name: string } };
    expect(body.hashToPin).toBe(CID);
    expect(body.pinataMetadata.name).toBe("vault");
  });

  it("uses the validated CID prefix for the default pin name", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const spy = stubFetch(200);
    await pinataPinByHash(CID);
    const [, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { pinataMetadata: { name: string } };
    expect(body.pinataMetadata.name).toBe(`vaultkeepr-${CID.slice(0, 8)}`);
  });

  it("refuses malformed CIDs, path injections and S3 identifiers without any request", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const invalid = [
      `${CID}/../../pinning/unpin/${CID}`,
      `${CID}?redirect=https://evil.example`,
      `${CID}#fragment`,
      "ba\\@evil.example",
      "bafybeig@evil.example",
      "baexample123",
      "s3_" + "a".repeat(64),
      ""
    ];
    for (const cid of invalid) {
      const spy = stubFetch(200);
      await pinataUnpin(cid);
      await pinataPinByHash(cid, "vault");
      expect(spy).not.toHaveBeenCalled();
    }
  });

  it("does nothing when no Pinata token is configured", async () => {
    delete process.env.PINATA_JWT;
    const spy = stubFetch(200);
    await pinataUnpin(CID);
    await pinataPinByHash(CID);
    expect(spy).not.toHaveBeenCalled();
  });
});
