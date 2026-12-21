import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetStripeServer, mockVerifyMessage, mockStore } = vi.hoisted(() => ({
  mockGetStripeServer: vi.fn(),
  mockVerifyMessage: vi.fn(),
  mockStore: new Map()
}));

vi.mock("@/lib/stripeServer", () => ({
  getStripeServer: mockGetStripeServer
}));

vi.mock("viem", () => ({
  verifyMessage: mockVerifyMessage
}));

vi.mock("@/lib/rateLimit", () => ({
  checkRateLimit: vi.fn(() => ({ allowed: true, retryAfterMs: 0 })),
  getClientIp: vi.fn(() => "127.0.0.1"),
  rateLimitResponse: vi.fn()
}));

vi.mock("@/lib/cors", () => ({
  getCorsHeaders: vi.fn(() => ({})),
  normalizeAndValidateAddress: vi.fn((addr: unknown) =>
    typeof addr === "string" && /^0x[0-9a-fA-F]{40}$/.test(addr) ? addr.toLowerCase() : null)
}));

vi.mock("../store", () => ({
  findLicenseByWallet: vi.fn((wallet: string) => {
    const entry = mockStore.get(wallet);
    return entry ? { key: entry.licenseKey ?? "VK-1", record: entry } : null;
  }),
  getLicenseKeysStore: vi.fn(() => mockStore)
}));

import { GET, POST } from "./route";
import { NextRequest } from "next/server";

const WALLET = "0x1111111111111111111111111111111111111111";

function makeGet(params: Record<string, string>): NextRequest {
  const url = new URL("https://vault.vaultkeepr.xyz/api/premium/billing");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return new NextRequest(url);
}

function makePost(body: Record<string, unknown>): NextRequest {
  return new NextRequest("https://vault.vaultkeepr.xyz/api/premium/billing", {
    method: "POST",
    body: JSON.stringify(body)
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockStore.clear();
  delete process.env.STRIPE_SECRET_KEY;
  mockVerifyMessage.mockResolvedValue(true);
  mockGetStripeServer.mockReturnValue({
    billingPortal: {
      sessions: {
        create: vi.fn(async () => ({ url: "https://billing.stripe.com/session_1" }))
      }
    }
  });
});

function seedLicense(wallet: string, patch: Record<string, unknown> = {}) {
  mockStore.set("VK-1", {
    premiumUntil: "2027-01-01",
    email: "user@example.com",
    createdAt: "2026-01-01T00:00:00.000Z",
    walletAddress: wallet.toLowerCase(),
    ...patch
  });
}

describe("GET /api/premium/billing", () => {
  it("returns 401 when the wallet signature is invalid", async () => {
    mockVerifyMessage.mockResolvedValue(false);
    const res = await GET(makeGet({ wallet: WALLET, signature: "0xbad", message: "VaultKeepR:0x1" }));
    expect(res.status).toBe(401);
  });

  it("returns licenses with subscription info", async () => {
    seedLicense(WALLET, {
      tier: "premium",
      stripeCustomerId: "cus_123",
      stripeSubscriptionId: "sub_1",
      devices: [{ deviceId: "d1" }, { deviceId: "d2" }],
      maxDevices: 3
    });
    const res = await GET(makeGet({ wallet: WALLET, signature: "0xsig", message: "VaultKeepR:0x1" }));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.licenses).toHaveLength(1);
    expect(data.licenses[0]).toMatchObject({
      licenseKey: "VK-1",
      tier: "premium",
      hasSubscription: true,
      devices: 2,
      maxDevices: 3
    });
  });
});

describe("POST /api/premium/billing (portal)", () => {
  it("returns 503 when Stripe is not configured", async () => {
    seedLicense(WALLET, { stripeCustomerId: "cus_123" });
    const res = await POST(makePost({ walletAddress: WALLET, signature: "0xsig", message: "VaultKeepR:0x1" }));
    expect(res.status).toBe(503);
  });

  it("returns 409 when the license has no Stripe customer", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    seedLicense(WALLET);
    const res = await POST(makePost({ walletAddress: WALLET, signature: "0xsig", message: "VaultKeepR:0x1" }));
    expect(res.status).toBe(409);
  });

  it("creates a billing portal session and returns its URL", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    seedLicense(WALLET, { stripeCustomerId: "cus_123", stripeSubscriptionId: "sub_1" });
    const res = await POST(makePost({ walletAddress: WALLET, signature: "0xsig", message: "VaultKeepR:0x1" }));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.url).toBe("https://billing.stripe.com/session_1");
  });
});
