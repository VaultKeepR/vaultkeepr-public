import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sendMock = vi.hoisted(() => vi.fn(async () => ({ data: { id: "email_test" }, error: null })));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

const STORE_DIR = mkdtempSync(join(tmpdir(), "vk-premium-webhook-email-"));
const WEBHOOK_SECRET = "whsec_test_secret_email";
process.env.PREMIUM_STORE_DIR = STORE_DIR;
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.LICENSE_HMAC_SECRET = "test-only-license-hmac-secret-not-a-real-key";
process.env.RESEND_API_KEY = "re_test_dummy_key";
process.env.PREMIUM_FROM_EMAIL = "VaultKeepR <noreply@vaultkeepr.xyz>";

let POST: typeof import("../webhook/route").POST;

beforeAll(async () => {
  ({ POST } = await import("../webhook/route"));
});

afterAll(() => {
  rmSync(STORE_DIR, { recursive: true, force: true });
  delete process.env.PREMIUM_STORE_DIR;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.LICENSE_HMAC_SECRET;
  delete process.env.RESEND_API_KEY;
  delete process.env.PREMIUM_FROM_EMAIL;
});

beforeEach(() => {
  sendMock.mockClear();
});

function signedRequest(event: unknown): NextRequest {
  const payload = JSON.stringify(event);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", WEBHOOK_SECRET)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  return new NextRequest(new URL("http://localhost/api/premium/webhook"), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "stripe-signature": `t=${timestamp},v1=${signature}`,
    },
    body: payload,
  });
}

function checkoutEvent(sessionId: string, metadata: Record<string, string>, locale?: string) {
  return {
    id: `evt_${sessionId}`,
    type: "checkout.session.completed",
    data: {
      object: {
        id: sessionId,
        mode: "payment",
        customer_details: { email: "buyer@example.com" },
        customer_email: "buyer@example.com",
        customer: null,
        subscription: null,
        ...(locale ? { locale } : {}),
        metadata,
      },
    },
  };
}

describe("POST /api/premium/webhook — license email localization", () => {
  it("sends the French license email when checkout metadata locale is fr", async () => {
    const res = await POST(
      signedRequest(
        checkoutEvent("cs_fr_1", { plan: "premium", billing: "year", locale: "fr" })
      )
    );
    expect(res.status).toBe(200);
    expect(sendMock).toHaveBeenCalledTimes(1);
    const payload = (sendMock.mock.calls[0] as unknown as [{ subject: string; html: string; to: string }])[0];
    expect(payload.to).toBe("buyer@example.com");
    expect(payload.subject).toBe("VaultKeepR Premium — Votre clé de licence");
    expect(payload.html).toContain("Merci pour votre achat !");
    expect(payload.html).toContain("Clé de licence");
    expect(payload.html).toContain("Valide jusqu'au");
    expect(payload.html).toContain("Comment activer");
    expect(payload.html).toContain("https://vaultkeepr.xyz/logos/vaultkeepr-shield-og.png");
  });

  it("sends the English license email for locale en or a missing metadata locale", async () => {
    await POST(
      signedRequest(
        checkoutEvent("cs_en_1", { plan: "pro", billing: "month", locale: "en" })
      )
    );
    await POST(
      signedRequest(
        checkoutEvent(
          "cs_en_fallback",
          { plan: "ultimate", billing: "year" },
          "en"
        )
      )
    );
    expect(sendMock).toHaveBeenCalledTimes(2);
    const first = (sendMock.mock.calls[0] as unknown as [{ subject: string; html: string }])[0];
    expect(first.subject).toBe("VaultKeepR Cloud Pro — Your license key");
    expect(first.html).toContain("Thank you for your purchase!");
    expect(first.html).toContain("Your <strong>Cloud Pro</strong> license is active.");
    expect(first.html).toMatch(/Valid until <strong>[A-Z][a-z]+ \d{1,2}, 2027<\/strong>/);
    expect(first.html).not.toContain("Comment activer");
    const second = (sendMock.mock.calls[1] as unknown as [{ subject: string; html: string }])[0];
    expect(second.subject).toBe("VaultKeepR Ultimate — Your license key");
    expect(second.html).toContain("Your <strong>Ultimate</strong> license is active.");
  });
});
