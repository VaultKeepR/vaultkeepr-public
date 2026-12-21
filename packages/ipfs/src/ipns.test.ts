import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createIpnsKey,
  publishIpnsName,
  publishToNode,
  resolveIpns,
  resolveIpnsOnNode,
  setPersonalIpnsGateway,
  unpinFromNode,
} from "./ipns";

const RPC = "http://127.0.0.1:5001";
const TOKEN = "abc123";
const CID_NEW = "bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le";
const CID_NEXT = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

function mockFetch(impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const spy = vi.fn(impl);
  vi.stubGlobal("fetch", spy);
  return spy;
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  setPersonalIpnsGateway("");
});

describe("IPNS transport — publishToNode", () => {
  it("returns the CID from /api/v0/add with a Bearer token", async () => {
    const spy = mockFetch(async () => jsonResponse({ Name: "vault.json", Hash: "bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le" }));
    const cid = await publishToNode(RPC, TOKEN, '{"vault":"x"}');
    expect(cid).toBe("bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le");
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v0/add");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it("sends a manual multipart body when FormData is missing", async () => {
    vi.stubGlobal("FormData", undefined);
    const spy = mockFetch(async () => jsonResponse({ Hash: "bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le" }));
    await publishToNode(RPC, TOKEN, '{"vault":"x"}');
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)["Content-Type"]).toContain("multipart/form-data; boundary=");
    expect(String(init.body)).toContain('name="file"');
  });

  it("maps network failure to ipfs-node-unreachable", async () => {
    mockFetch(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(publishToNode(RPC, TOKEN, "x")).rejects.toThrow("ipfs-node-unreachable");
  });

  it("maps 403 to ipfs-node-unauthorized (wrong/missing token)", async () => {
    mockFetch(async () => new Response("Kubo RPC Access Denied", { status: 403 }));
    await expect(publishToNode(RPC, TOKEN, "x")).rejects.toThrow("ipfs-node-unauthorized");
  });

  it("maps non-ok to ipfs-publish-failed-<status>", async () => {
    mockFetch(async () => new Response("err", { status: 502 }));
    await expect(publishToNode(RPC, TOKEN, "x")).rejects.toThrow("ipfs-publish-failed-502");
  });

  it("rejects a response without a Hash", async () => {
    mockFetch(async () => jsonResponse({}));
    await expect(publishToNode(RPC, TOKEN, "x")).rejects.toThrow("ipfs-publish-failed-200");
  });
});

describe("IPNS transport — publishIpnsName", () => {
  it("publishes arg=/ipfs/<cid>&key=<name>&resolve=false", async () => {
    const spy = mockFetch(async () => jsonResponse({ Name: "k2test", Value: "/ipfs/bafyabc" }));
    await publishIpnsName(RPC, TOKEN, "vaultkeepr-vault", "bafyabc");
    const [url] = spy.mock.calls[0] as unknown as [string];
    expect(url).toContain("/api/v0/name/publish");
    expect(url).toContain("arg=%2Fipfs%2Fbafyabc");
    expect(url).toContain("key=vaultkeepr-vault");
    expect(url).toContain("resolve=false");
  });

  it("maps errors to ipfs-publish-failed-<status>", async () => {
    mockFetch(async () => new Response("err", { status: 500 }));
    await expect(publishIpnsName(RPC, TOKEN, "k", "bafyabc")).rejects.toThrow("ipfs-publish-failed-500");
  });

  it("unpins via /api/v0/pin/rm and maps errors", async () => {
    const spy = mockFetch(async () => jsonResponse({ Pins: ["bafyabc"] }));
    await unpinFromNode(RPC, TOKEN, "bafyabc");
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v0/pin/rm");
    expect(url).toContain("arg=bafyabc");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    mockFetch(async () => new Response("err", { status: 500 }));
    await expect(unpinFromNode(RPC, TOKEN, "bafyabc")).rejects.toThrow("ipfs-unpin-failed-500");
  });

  it("resolves via RPC name/resolve nocache and strips the /ipfs/ path", async () => {
    const spy = mockFetch(async () => jsonResponse({ Path: `/ipfs/${CID_NEW}` }));
    expect(await resolveIpnsOnNode(RPC, TOKEN, "k2k4r8lz1tg2s10f")).toBe(CID_NEW);
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v0/name/resolve");
    expect(url).toContain("arg=%2Fipns%2Fk2k4r8lz1tg2s10f");
    expect(url).toContain("nocache=true");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it("maps RPC resolve errors typed", async () => {
    mockFetch(async () => new Response("err", { status: 500 }));
    await expect(resolveIpnsOnNode(RPC, TOKEN, "k2k4r8lz1tg2s10f")).rejects.toThrow("ipns-resolve-failed-500");
    mockFetch(async () => jsonResponse({}));
    await expect(resolveIpnsOnNode(RPC, TOKEN, "k2k4r8lz1tg2s10f")).rejects.toThrow("ipns-resolve-failed");
    mockFetch(async () => jsonResponse({ Path: "/ipfs/notacid" }));
    await expect(resolveIpnsOnNode(RPC, TOKEN, "k2k4r8lz1tg2s10f")).rejects.toThrow("ipns-resolve-failed");
  });
});

describe("IPNS transport — createIpnsKey", () => {
  it("generates an rsa-2048 key and returns its Id (flat kubo shape)", async () => {
    const spy = mockFetch(async () => jsonResponse({ Name: "vaultkeepr-vault", Id: "k2k4r8lz1tg2s10f4gh5j3c1wk0kegnc7l1zl4fl1u0wvgs60pyhp4dc" }));
    const id = await createIpnsKey(RPC, TOKEN, "vaultkeepr-vault");
    expect(id).toBe("k2k4r8lz1tg2s10f4gh5j3c1wk0kegnc7l1zl4fl1u0wvgs60pyhp4dc");
    const [url] = spy.mock.calls[0] as unknown as [string];
    expect(url).toContain("type=rsa");
    expect(url).toContain("size=2048");
  });

  it("accepts the documented {Keys:[...]} shape", async () => {
    mockFetch(async () => jsonResponse({ Keys: [{ Name: "vaultkeepr-vault", Id: "k51mtest" }] }));
    await expect(createIpnsKey(RPC, TOKEN, "vaultkeepr-vault")).resolves.toBe("k51mtest");
  });

  it("is idempotent: falls back to key/list when the key exists", async () => {
    const spy = mockFetch(async (url) => {
      if (String(url).includes("key/gen")) return new Response("key exists", { status: 500 });
      return jsonResponse({ Keys: [{ Name: "vaultkeepr-vault", Id: "k2existing" }] });
    });
    await expect(createIpnsKey(RPC, TOKEN, "vaultkeepr-vault")).resolves.toBe("k2existing");
    expect(spy.mock.calls.length).toBe(2);
    expect(String(spy.mock.calls[1][0])).toContain("key/list");
  });

  it("fails typed when generation and lookup both fail", async () => {
    mockFetch(async () => new Response("err", { status: 500 }));
    await expect(createIpnsKey(RPC, TOKEN, "vaultkeepr-vault")).rejects.toThrow("ipfs-keygen-failed-500");
  });
});

describe("IPNS transport — resolveIpns", () => {
  const NAME = "k2k4r8lz1tg2s10f4gh5j3c1wk0kegnc7l1zl4fl1u0wvgs60pyhp4dc";

  it("reads X-Ipfs-Roots from the personal gateway first", async () => {
    setPersonalIpnsGateway("http://127.0.0.1:8080/ipns/");
    const spy = mockFetch(async (url) => {
      expect(String(url)).toContain("http://127.0.0.1:8080/ipns/");
      return new Response('{"vault":1}', {
        status: 200,
        headers: { "X-Ipfs-Roots": "bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le" },
      });
    });
    await expect(resolveIpns(NAME)).resolves.toBe("bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le");
    expect(spy.mock.calls.length).toBe(1);
  });

  it("extracts the CID from a redirect final URL on public gateways", async () => {
    const spy = mockFetch(async (url) => {
      if (String(url).includes("127.0.0.1")) throw new TypeError("no node");
      const res = new Response('{"vault":1}', { status: 200 });
      Object.defineProperty(res, "url", { value: "https://ipfs.io/ipfs/bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le" });
      return res;
    });
    await expect(resolveIpns(NAME)).resolves.toBe("bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le");
    expect(String(spy.mock.calls[0][0])).toContain("https://ipfs.io/ipns/");
  });

  it("rotates gateways on failure", async () => {
    setPersonalIpnsGateway("http://127.0.0.1:8080/ipns");
    let calls = 0;
    mockFetch(async () => {
      calls += 1;
      if (calls < 3) return new Response("err", { status: 502 });
      const res = new Response("{}", { status: 200 });
      Object.defineProperty(res, "url", { value: `https://dweb.link/ipfs/${CID_NEXT}` });
      return res;
    });
    await expect(resolveIpns(NAME)).resolves.toBe(CID_NEXT);
    expect(calls).toBe(3);
  });

  it("maps total failure to ipns-resolve-failed", async () => {
    mockFetch(async () => new Response("err", { status: 429 }));
    await expect(resolveIpns(NAME)).rejects.toThrow("ipns-resolve-failed");
  });

  it("rejects an empty name", async () => {
    await expect(resolveIpns("  ")).rejects.toThrow();
  });
});