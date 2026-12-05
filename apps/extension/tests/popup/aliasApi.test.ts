


import { describe, it, expect, vi, beforeEach } from "vitest";


const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);


(window as any).VAULT_APP_URL = "https://test.example.com";

beforeEach(() => {
  mockFetch.mockReset();
});

describe("aliasApi.ts — authParams (via fetchAliases)", () => {
  it("builds query params for signature auth", async () => {
    const { fetchAliases } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ mainAddress: null, aliases: [] })
    });

    await fetchAliases("0xWALLET", { signature: "sig", message: "msg" });

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("wallet=0xWALLET");
    expect(url).toContain("signature=sig");
    expect(url).toContain("message=msg");
    expect(url).not.toContain("delegationSignature");
  });

  it("builds query params for delegation auth", async () => {
    const { fetchAliases } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ mainAddress: null, aliases: [] })
    });

    await fetchAliases("0xWALLET", {
      delegationSignature: "dsig",
      sessionId: "sess123",
      expiryTimestamp: 1234567890
    });

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("delegationSignature=dsig");
    expect(url).toContain("sessionId=sess123");
    expect(url).toContain("expiryTimestamp=1234567890");
  });
});

describe("aliasApi.ts — fetchAliases", () => {
  it("returns alias list on success", async () => {
    const { fetchAliases } = await import("../../popup-src/src/lib/aliasApi");
    const data = { mainAddress: "0xABC", aliases: [{ id: "1", address: "alias@test.com", siteName: null, active: true }] };
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => data });

    const result = await fetchAliases("0xWALLET", { signature: "sig", message: "msg" });
    expect(result.mainAddress).toBe("0xABC");
    expect(result.aliases).toHaveLength(1);
  });

  it("throws on HTTP error", async () => {
    const { fetchAliases } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ error: "Unauthorized" })
    });

    await expect(
      fetchAliases("0xWALLET", { signature: "sig", message: "msg" })
    ).rejects.toThrow("Unauthorized");
  });

  it("throws on HTTP error with detail", async () => {
    const { fetchAliases } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: "Bad Request", detail: "Invalid wallet" })
    });

    await expect(
      fetchAliases("0xWALLET", { signature: "sig", message: "msg" })
    ).rejects.toThrow("Bad Request\nInvalid wallet");
  });

  it("throws on HTTP error without detail", async () => {
    const { fetchAliases } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({})
    });

    await expect(
      fetchAliases("0xWALLET", { signature: "sig", message: "msg" })
    ).rejects.toThrow("HTTP 500");
  });
});

describe("aliasApi.ts — createAlias", () => {
  it("sends POST with correct body (signature auth)", async () => {
    const { createAlias } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: "new-1", address: "alias@test.com", siteName: "test.com", active: true })
    });

    const result = await createAlias("0xWALLET", { signature: "sig", message: "msg" }, "real@test.com", "test.com");
    expect(result.id).toBe("new-1");

    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toContain("/api/alias");
    expect(opts.method).toBe("POST");
    const body = JSON.parse(opts.body);
    expect(body.walletAddress).toBe("0xWALLET");
    expect(body.realDestination).toBe("real@test.com");
    expect(body.siteName).toBe("test.com");
    expect(body.signature).toBe("sig");
  });

  it("includes licenseKey when provided", async () => {
    const { createAlias } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: "new-2", address: "a@b.com", siteName: null, active: true })
    });

    await createAlias("0xWALLET", { signature: "sig", message: "msg" }, "r@b.com", null, "LIC-KEY");
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.licenseKey).toBe("LIC-KEY");
  });

  it("sends POST with delegation auth", async () => {
    const { createAlias } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: "new-3", address: "a@b.com", siteName: null, active: true })
    });

    await createAlias("0xWALLET", { delegationSignature: "dsig", sessionId: "s1", expiryTimestamp: 999 }, "r@b.com");
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.delegationSignature).toBe("dsig");
    expect(body.sessionId).toBe("s1");
  });

  it("throws on HTTP error with empty body", async () => {
    const { createAlias } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => {throw new Error("Bad JSON");}
    });

    await expect(
      createAlias("0xWALLET", { signature: "sig", message: "msg" }, "r@b.com")
    ).rejects.toThrow();
  });
});

describe("aliasApi.ts — setMainAliasActive", () => {
  it("sends PATCH with correct body", async () => {
    const { setMainAliasActive } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true, mainAliasActive: true })
    });

    const result = await setMainAliasActive("0xWALLET", { signature: "sig", message: "msg" }, true);
    expect(result.ok).toBe(true);
    expect(result.mainAliasActive).toBe(true);

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.mainAliasActive).toBe(true);
  });
});

describe("aliasApi.ts — setAliasActive", () => {
  it("sends PATCH to correct endpoint", async () => {
    const { setAliasActive } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true, active: false })
    });

    await setAliasActive("alias-123", "0xWALLET", { signature: "sig", message: "msg" }, false);
    const url = mockFetch.mock.calls[0][0];
    expect(url).toContain("/api/alias/alias-123");
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.active).toBe(false);
  });
});

describe("aliasApi.ts — deleteAlias", () => {
  it("sends DELETE with correct URL", async () => {
    const { deleteAlias } = await import("../../popup-src/src/lib/aliasApi");
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true })
    });

    const result = await deleteAlias("alias-123", "0xWALLET", { signature: "sig", message: "msg" });
    expect(result.ok).toBe(true);
    const url = mockFetch.mock.calls[0][0];
    expect(url).toContain("/api/alias/alias-123");
    expect(mockFetch.mock.calls[0][1].method).toBe("DELETE");
  });
});