import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchFromIpfs,
  fetchFromStorage,
  isIpfsCid,
  isS3Cid,
  normalizeVaultLocation,
  normalizeCid,
  setIpfsGateways } from
"./index";

const CID_V0 = "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const CID_V1 = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const CID_V1_RAW = "bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le";

afterEach(() => {
  vi.unstubAllGlobals();
  setIpfsGateways([]);
});

describe("IPFS — isIpfsCid", () => {
  it("returns true for Qm-prefixed CIDs (CIDv0)", () => {
    expect(isIpfsCid(CID_V0)).toBe(true);
  });

  it("returns true for valid bafy-prefixed CIDs (CIDv1 base32)", () => {
    expect(isIpfsCid(CID_V1)).toBe(true);
  });

  it("returns true for other valid CIDv1 base32 codecs", () => {
    expect(isIpfsCid(CID_V1_RAW)).toBe(true);
  });

  it("rejects malformed ba-prefixed strings", () => {
    expect(isIpfsCid("baexample123")).toBe(false);
  });

  it("rejects path, query, fragment, backslash and authority injections", () => {
    expect(isIpfsCid(`${CID_V1}/../../secret`)).toBe(false);
    expect(isIpfsCid(`${CID_V1}?target=https://evil.example`)).toBe(false);
    expect(isIpfsCid(`${CID_V1}#fragment`)).toBe(false);
    expect(isIpfsCid(`ba\\@evil.example`)).toBe(false);
    expect(isIpfsCid(`bafybeig@evil.example`)).toBe(false);
    expect(isIpfsCid(`${CID_V1}%2f..`)).toBe(false);
  });

  it("rejects malformed CIDv0 and base32 payloads", () => {
    expect(isIpfsCid("Qm123")).toBe(false);
    expect(isIpfsCid("Qm" + "0".repeat(44))).toBe(false);
    expect(isIpfsCid("bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbz0")).toBe(false);
    expect(isIpfsCid("bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbz")).toBe(false);
  });

  it("returns false for non-CID IDs and S3 identifiers", () => {
    expect(isIpfsCid("abc123def456")).toBe(false);
    expect(isIpfsCid("s3_" + "a".repeat(64))).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(isIpfsCid("")).toBe(false);
  });

  it("recognizes S3 identifiers separately", () => {
    expect(isS3Cid("s3_abcdef")).toBe(true);
    expect(isS3Cid(CID_V1)).toBe(false);
  });
});

describe("IPFS — normalizeVaultLocation", () => {
  it("trims whitespace", () => {
    expect(normalizeVaultLocation("  abc  ")).toBe("abc");
  });

  it("throws on empty string", () => {
    expect(() => normalizeVaultLocation("")).toThrow();
  });

  it("throws on whitespace-only string", () => {
    expect(() => normalizeVaultLocation("   ")).toThrow();
  });

  it("passes through valid IDs", () => {
    expect(normalizeVaultLocation("QmTest123")).toBe("QmTest123");
  });
});

describe("IPFS — normalizeCid", () => {
  it("delegates to normalizeVaultLocation", () => {
    expect(normalizeCid("  test  ")).toBe("test");
  });
});

describe("IPFS — setIpfsGateways", () => {
  it("does not throw with empty array", () => {
    expect(() => setIpfsGateways([])).not.toThrow();
  });

  it("does not throw with valid gateways", () => {
    expect(() => setIpfsGateways(["https://my-gateway.com/ipfs"])).not.toThrow();
  });
});

function stubFetch(impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const spy = vi.fn(impl);
  vi.stubGlobal("fetch", spy);
  return spy;
}

function requestedUrls(spy: ReturnType<typeof vi.fn>): string[] {
  return spy.mock.calls.map((call) => String(call[0]));
}

describe("IPFS — fetchFromStorage destination validation", () => {
  it("refuses malformed CID-like input before any network call", async () => {
    setIpfsGateways(["https://gw.example/ipfs"]);
    const spy = stubFetch(async () => new Response("ok", { status: 200 }));
    for (const bad of [
      `${CID_V1}/../../metadata`,
      `${CID_V1}?x=1`,
      `${CID_V1}#x`,
      "ba\\\\@evil.example",
      "baexample123",
      "abc123"
    ]) {
      await expect(fetchFromStorage(bad)).rejects.toThrow("Identifiant de stockage non reconnu");
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it("routes S3 identifiers only through the app download query path", async () => {
    setIpfsGateways(["https://gw.example/ipfs"]);
    const spy = stubFetch(async (input) => {
      const url = String(input);
      if (url.includes("/api/cloud/download?")) return new Response("s3 body", { status: 200 });
      return new Response("unavailable", { status: 503 });
    });
    await expect(fetchFromStorage("s3_fragment/with spaces")).resolves.toBe("s3 body");
    const urls = requestedUrls(spy);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("/api/cloud/download?");
    expect(urls[0]).toContain("cid=s3_fragment%2Fwith+spaces");
    expect(urls[0]).not.toContain("/ipfs/");
  });

  it("keeps documented and self-hosted HTTP gateways while dropping invalid gateway bases", async () => {
    setIpfsGateways([
      "http://192.168.1.50:8080/ipfs/",
      "javascript:alert(1)",
      "data:text/plain,boom",
      "https://user:pass@gw.example/ipfs",
      "https://gw.example/ipfs?x=1",
      ""
    ]);
    const spy = stubFetch(async (input) => {
      const url = String(input);
      if (url.startsWith("http://192.168.1.50:8080/ipfs/")) return new Response("local-body", { status: 200 });
      return new Response("unavailable", { status: 503 });
    });
    await expect(fetchFromStorage(CID_V1)).resolves.toBe("local-body");
    const urls = requestedUrls(spy);
    expect(urls).toContain(`http://192.168.1.50:8080/ipfs/${CID_V1}`);
    expect(
      urls.some((u) => {
        const parsed = new URL(u);
        return (
          parsed.protocol === "javascript:" ||
          parsed.protocol === "data:" ||
          parsed.protocol === "vbscript:" ||
          parsed.username !== "" ||
          parsed.password !== ""
        );
      })
    ).toBe(false);
  });

  it("builds the gateway URL from a validated CID even when called with surrounding whitespace", async () => {
    setIpfsGateways(["https://gw.example/ipfs"]);
    const spy = stubFetch(async (input) => {
      const url = String(input);
      if (url.startsWith("https://gw.example/ipfs/")) return new Response("vault", { status: 200 });
      return new Response("unavailable", { status: 503 });
    });
    await expect(fetchFromIpfs(`  ${CID_V0}  `)).resolves.toBe("vault");
    const urls = requestedUrls(spy);
    expect(urls).toContain(`https://gw.example/ipfs/${CID_V0}`);
  });
});

describe("IPFS — fetchFromStorage redirect controls (server runtime)", () => {
  function gatewayFetchWith(handler: (url: string, init?: RequestInit) => Response) {
    return stubFetch(async (input, init) => {
      const url = String(input);
      if (url.startsWith("https://gw.example/")) return handler(url, init);
      return new Response("unavailable", { status: 503 });
    });
  }

  it("follows a same-host redirect with manual redirect handling", async () => {
    setIpfsGateways(["https://gw.example/ipfs"]);
    const calls: Array<{ url: string; redirect: string | undefined }> = [];
    const spy = gatewayFetchWith((url, init) => {
      calls.push({ url, redirect: init?.redirect });
      if (url.endsWith(`/${CID_V1}`)) {
        return new Response(null, { status: 302, headers: { location: "/ipfs/moved" } });
      }
      return new Response("moved-body", { status: 200 });
    });
    await expect(fetchFromStorage(CID_V1)).resolves.toBe("moved-body");
    expect(calls.map((c) => c.redirect)).toEqual(["manual", "manual"]);
    expect(calls[1].url).toBe("https://gw.example/ipfs/moved");
    expect(requestedUrls(spy).some((u) => u.includes("evil"))).toBe(false);
  });

  it("allows a documented HTTPS gateway subdomain redirect", async () => {
    setIpfsGateways(["https://gw.example/ipfs"]);
    const seen: string[] = [];
    stubFetch(async (input) => {
      const url = String(input);
      if (!url.endsWith(".gw.example/") && !url.startsWith("https://gw.example/")) {
        return new Response("unavailable", { status: 503 });
      }
      seen.push(url);
      if (url === `https://gw.example/ipfs/${CID_V1}`) {
        return new Response(null, {
          status: 301,
          headers: { location: `https://${CID_V1}.ipfs.gw.example/` }
        });
      }
      if (url === `https://${CID_V1}.ipfs.gw.example/`) return new Response("subdomain-body", { status: 200 });
      return new Response("unexpected", { status: 500 });
    });
    await expect(fetchFromStorage(CID_V1)).resolves.toBe("subdomain-body");
    expect(seen).toContain(`https://${CID_V1}.ipfs.gw.example/`);
  });

  it("refuses cross-host, downgrade and credentialed redirects without calling the target", async () => {
    const targets = [
      "https://evil.example/steal",
      "http://gw.example/ipfs/downgrade",
      "https://user:pass@gw.example/ipfs/creds"
    ];
    for (const target of targets) {
      setIpfsGateways(["https://gw.example/ipfs"]);
      const spy = gatewayFetchWith((url) => {
        if (url === `https://gw.example/ipfs/${CID_V1}`) {
          return new Response(null, { status: 302, headers: { location: target } });
        }
        return new Response("unexpected", { status: 500 });
      });
      await expect(fetchFromStorage(CID_V1)).rejects.toThrow("Impossible de récupérer le contenu depuis IPFS.");
      const urls = requestedUrls(spy);
      expect(urls.some((u) => new URL(u).hostname === "evil.example")).toBe(false);
      expect(
        urls.some((u) => {
          const parsed = new URL(u);
          return parsed.protocol === "http:" && parsed.hostname === "gw.example";
        })
      ).toBe(false);
      expect(urls.some((u) => new URL(u).username !== "" || new URL(u).password !== "")).toBe(false);
    }
  });

  it("refuses redirect responses without a Location header", async () => {
    setIpfsGateways(["https://gw.example/ipfs"]);
    gatewayFetchWith(() => new Response(null, { status: 302 }));
    await expect(fetchFromStorage(CID_V1)).rejects.toThrow("Impossible de récupérer le contenu depuis IPFS.");
  });

  it("caps redirect chains", async () => {
    setIpfsGateways(["https://gw.example/ipfs"]);
    let customCalls = 0;
    gatewayFetchWith(() => {
      customCalls += 1;
      return new Response(null, { status: 302, headers: { location: "/loop" } });
    });
    await expect(fetchFromStorage(CID_V1)).rejects.toThrow("Impossible de récupérer le contenu depuis IPFS.");
    expect(customCalls).toBe(6);
  });
});
