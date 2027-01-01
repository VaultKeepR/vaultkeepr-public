import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Wallet } from "ethers";
import { NextRequest } from "next/server";

const sendMock = vi.hoisted(() => vi.fn(async () => ({ data: { id: "email_test" }, error: null })));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

const previousKey = process.env.RESEND_API_KEY;
process.env.RESEND_API_KEY = "re_test_dummy_key";

import { POST } from "./route";

afterAll(() => {
  if (previousKey === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = previousKey;
});

beforeEach(() => {
  sendMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

let ipCounter = 0;
function nextIp(): string {
  ipCounter += 1;
  return `198.51.100.${ipCounter}`;
}

async function deletionRequest(locale?: string, acceptLanguage?: string) {
  const wallet = Wallet.createRandom();
  const email = `person-${ipCounter}@example.test`;
  const message = `VaultKeepR: Send deletion OTP for ${wallet.address.toLowerCase()} to ${email}`;
  const signature = await wallet.signMessage(message);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "cf-connecting-ip": nextIp(),
    "cf-ray": "test-ray",
  };
  if (acceptLanguage) headers["accept-language"] = acceptLanguage;
  const req = new NextRequest("http://localhost/api/vault-delete", {
    method: "POST",
    headers,
    body: JSON.stringify({
      walletAddress: wallet.address,
      email,
      message,
      signature,
      ...(locale ? { locale } : {}),
    }),
  });
  return POST(req);
}

describe("POST /api/vault-delete — localized OTP email", () => {
  it("sends the single-language French email when locale is fr", async () => {
    const res = await deletionRequest("fr");
    expect(res.status).toBe(200);
    expect(sendMock).toHaveBeenCalledTimes(1);
    const payload = (sendMock.mock.calls[0] as unknown as [{ subject: string; html: string }])[0];
    expect(payload.subject).toBe("VaultKeepR — Code de vérification");
    expect(payload.html).toContain("Demande de suppression de données");
    expect(payload.html).toContain("Votre code de vérification :");
    expect(payload.html).toContain("Compte : ");
    expect(payload.html).not.toContain("If you did not request this");
    expect(payload.html).toContain("https://vaultkeepr.xyz/logos/vaultkeepr-shield-og.png");
    expect(payload.html).not.toContain("icon-512.png");
    expect(payload.html).toMatch(/>\d{6}</);
  });

  it("falls back to Accept-Language when no locale is sent", async () => {
    const res = await deletionRequest(undefined, "en-US,en;q=0.9");
    expect(res.status).toBe(200);
    const payload = (sendMock.mock.calls[0] as unknown as [{ subject: string; html: string }])[0];
    expect(payload.subject).toBe("VaultKeepR — Verification code");
    expect(payload.html).toContain("Data deletion request");
    expect(payload.html).toContain("Account: ");
    expect(payload.html).not.toContain("Demande de suppression");
  });
});
