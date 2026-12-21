import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The route reads these at import time, so they are set before the dynamic import.
const STORE_DIR = mkdtempSync(join(tmpdir(), "vk-premium-webhook-"));
const WEBHOOK_SECRET = "whsec_test_secret";
process.env.PREMIUM_STORE_DIR = STORE_DIR;
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.LICENSE_HMAC_SECRET = "test-only-license-hmac-secret-not-a-real-key";
delete process.env.RESEND_API_KEY;

let POST: typeof import("../webhook/route").POST;
let getLicenseKeysStore: typeof import("../store").getLicenseKeysStore;

beforeAll(async () => {
  ({ POST } = await import("../webhook/route"));
  ({ getLicenseKeysStore } = await import("../store"));
});

afterAll(() => {
  rmSync(STORE_DIR, { recursive: true, force: true });
  delete process.env.PREMIUM_STORE_DIR;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.STRIPE_SECRET_KEY;
});

// Stripe's signature scheme: t=<unix>,v1=hex(HMAC-SHA256(secret, "<t>.<payload>")).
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
      "stripe-signature": `t=${timestamp},v1=${signature}`
    },
    body: payload
  });
}

const checkoutSession = {
  id: "evt_test_1",
  type: "checkout.session.completed",
  data: {
    object: {
      id: "cs_test_1",
      mode: "payment",
      customer_details: { email: "buyer@example.com" },
      customer_email: "buyer@example.com",
      customer: null,
      subscription: null,
      metadata: { plan: "premium", billing: "year" }
    }
  }
};

describe("POST /api/premium/webhook — duplicate delivery", () => {
  it("mints one licence and one email when Stripe delivers the same session twice", async () => {
    const before = getLicenseKeysStore().size;

    const first = await POST(signedRequest(checkoutSession));
    const second = await POST(signedRequest(checkoutSession));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect((await second.json()).duplicate).toBe(true);
    expect(getLicenseKeysStore().size).toBe(before + 1);
  });
});
