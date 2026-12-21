import { describe, it, expect, vi, afterEach } from "vitest";
import { premiumStatusQuery, fetchWalletPremiumStatus } from "./premiumStatus";

const auth = {
  wallet: "0x819ba69438681274eb8faa5435b4904823dedf4e",
  signature: "0xabc",
  message: "VaultKeepR:0x819bA69438681274EB8FAA5435B4904823dEDF4E"
};

describe("premiumStatusQuery", () => {
  it("includes signed auth params with normalized userId", () => {
    const q = premiumStatusQuery(" 0xABC123 ", auth);
    const params = new URLSearchParams(q);
    expect(params.get("userId")).toBe("0xabc123");
    expect(params.get("signature")).toBe("0xabc");
    expect(params.get("message")).toBe(auth.message);
  });
});

describe("fetchWalletPremiumStatus", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns null when no wallet identity can sign", async () => {
    const result = await fetchWalletPremiumStatus("0xabc", async () => null);
    expect(result).toBeNull();
  });

  it("returns tier and licenseKey from the signed API response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ premiumUntil: "2099-12-31T00:00:00.000Z", tier: "ultimate", licenseKey: "VK-1" }), {
          status: 200
        })
      )
    );
    const result = await fetchWalletPremiumStatus("0xabc", async () => auth);
    expect(result).toEqual({ premiumUntil: "2099-12-31T00:00:00.000Z", tier: "ultimate", licenseKey: "VK-1" });
  });

  it("normalizes unknown tiers to free", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ premiumUntil: null, tier: "weird" }), { status: 200 }))
    );
    const result = await fetchWalletPremiumStatus("0xabc", async () => auth);
    expect(result?.tier).toBe("free");
  });

  it("returns null on http errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 500 }))
    );
    const result = await fetchWalletPremiumStatus("0xabc", async () => auth);
    expect(result).toBeNull();
  });
});
