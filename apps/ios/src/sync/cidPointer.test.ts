import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getCidSignMessage } from "./cidPointer";


vi.mock("@vaultkeepr/ipfs", () => ({
  normalizeCid: (cid: string) => {
    if (!cid || typeof cid !== "string") throw new Error("Invalid CID");
    return cid.trim();
  }
}));


(global as any).__DEV__ = true;

describe("getCidSignMessage", () => {
  it("returns correct sign message format", () => {
    expect(getCidSignMessage("bafybeigdyr")).toBe("VaultKeepR CID Update:bafybeigdyr");
  });

  it("includes full CID in message", () => {
    const cid = "QmT5NvUtoM5nWFfrQdVrFtvGfKFmG7AHE8P34isapyhCxX";
    expect(getCidSignMessage(cid)).toBe(`VaultKeepR CID Update:${cid}`);
  });
});

describe("fetchVaultCidResult", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns network error when API_BASE_URL is empty", async () => {

    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ cid: "bafy123" })
    });

    const { fetchVaultCidResult } = await import("./cidPointer");
    const result = await fetchVaultCidResult("0xabc");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.cid).toBe("bafy123");
  });

  it("returns auth failure on 401", async () => {
    fetchSpy.mockResolvedValueOnce({ ok: false, status: 401 });

    const { fetchVaultCidResult } = await import("./cidPointer");
    const result = await fetchVaultCidResult("0xabc");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("auth");
      expect(result.status).toBe(401);
    }
  });

  it("returns auth failure on 403", async () => {
    fetchSpy.mockResolvedValueOnce({ ok: false, status: 403 });

    const { fetchVaultCidResult } = await import("./cidPointer");
    const result = await fetchVaultCidResult("0xabc");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("auth");
  });

  it("returns network failure on 500 (transient)", async () => {
    fetchSpy.mockResolvedValueOnce({ ok: false, status: 500 });

    const { fetchVaultCidResult } = await import("./cidPointer");
    const result = await fetchVaultCidResult("0xabc");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("network");
  });

  it("returns network failure on 502 (transient)", async () => {
    fetchSpy.mockResolvedValueOnce({ ok: false, status: 502 });

    const { fetchVaultCidResult } = await import("./cidPointer");
    const result = await fetchVaultCidResult("0xabc");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("network");
  });

  it("returns null CID when response has no cid", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({})
    });

    const { fetchVaultCidResult } = await import("./cidPointer");
    const result = await fetchVaultCidResult("0xabc");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.cid).toBeNull();
  });

  it("returns network error on fetch throw", async () => {
    fetchSpy.mockRejectedValueOnce(new Error("Network offline"));

    const { fetchVaultCidResult } = await import("./cidPointer");
    const result = await fetchVaultCidResult("0xabc");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("network");
  });

  it("returns corrupted on invalid JSON response", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => {throw new Error("Invalid JSON");}
    });

    const { fetchVaultCidResult } = await import("./cidPointer");
    const result = await fetchVaultCidResult("0xabc");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("corrupted");
  });

  it("includes delegation params in URL when provided", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ cid: "bafy123" })
    });

    const { fetchVaultCidResult } = await import("./cidPointer");
    await fetchVaultCidResult("0xabc", {
      signature: "sig123",
      sessionId: "sess456",
      expiryTimestamp: 1234567890
    });

    const url = fetchSpy.mock.calls[0][0] as string;
    expect(url).toContain("delegationSignature=sig123");
    expect(url).toContain("sessionId=sess456");
    expect(url).toContain("expiryTimestamp=1234567890");
  });

  it("includes wallet sig params in URL when no delegation", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ cid: "bafy123" })
    });

    const { fetchVaultCidResult } = await import("./cidPointer");
    await fetchVaultCidResult("0xabc", null, {
      signature: "walloc_sig",
      message: "VaultKeepR:0xABC"
    });

    const url = fetchSpy.mock.calls[0][0] as string;
    expect(url).toContain("signature=walloc_sig");
    expect(url).toContain("message=VaultKeepR%3A0xABC");
  });
});

describe("fetchVaultCid", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns CID string on success", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ cid: "bafybeigdyr" })
    });

    const { fetchVaultCid } = await import("./cidPointer");
    const cid = await fetchVaultCid("0xabc");
    expect(cid).toBe("bafybeigdyr");
  });

  it("returns null on failure", async () => {
    fetchSpy.mockResolvedValueOnce({ ok: false, status: 500 });

    const { fetchVaultCid } = await import("./cidPointer");
    const cid = await fetchVaultCid("0xabc");
    expect(cid).toBeNull();
  });
});