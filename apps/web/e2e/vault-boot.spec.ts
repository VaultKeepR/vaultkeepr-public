import { test, expect, type APIResponse } from "@playwright/test";

function scriptSrc(csp: string): string {
  return csp.split(";").map((part) => part.trim()).find((part) => part.startsWith("script-src ")) ?? "";
}

async function expectVaultDocumentHeaders(res: APIResponse): Promise<string> {
  expect(res.status()).toBe(200);
  const headers = res.headers();
  const csp = headers["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("form-action 'self'");
  const source = scriptSrc(csp);
  // The dev server needs 'unsafe-eval' for HMR; production swaps it for
  // 'wasm-unsafe-eval' (covered by securityHeaders.test.ts).
  expect(source).toMatch(/'wasm-unsafe-eval'|'unsafe-eval'/);
  expect(source).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
  expect(source).not.toContain("'unsafe-inline'");
  if (source.includes("'wasm-unsafe-eval'")) {
    expect(source).not.toContain("'unsafe-eval'");
  } else {
    expect(source).toContain("'unsafe-eval'");
  }
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["cross-origin-resource-policy"]).toBe("same-site");
  expect(headers["permissions-policy"]).toContain("publickey-credentials-get=(self)");
  return csp;
}

test.describe("Vault boot", () => {
  test("vault route settles to a known screen after boot", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/vault", { timeout: 90_000 });
    const settled = page.locator(
      '[data-testid="vault-first-run"], [data-testid="vault-locked"], [data-testid="vault-pair"], [data-testid="vault-unlocked"]'
    );
    await expect(settled.first()).toBeVisible({ timeout: 15_000 });
    const title = await page.title();
    expect(title.toLowerCase()).toContain("vaultkeepr");
  });

  test("vault route ships dedicated security headers", async ({ request }) => {
    const res = await request.get("/vault");
    const csp = await expectVaultDocumentHeaders(res);
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce).toBeTruthy();
    const html = await res.text();
    expect(html).toContain(`nonce="${nonce}"`);
  });

  test("vault host root rewrite ships CSP nonce and document headers", async ({ request }) => {
    const res = await request.get("http://localhost:3000/", {
      headers: { host: "vault.vaultkeepr.xyz" }
    });
    const csp = await expectVaultDocumentHeaders(res);
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce).toBeTruthy();
    const html = await res.text();
    expect(html).toContain(`nonce="${nonce}"`);
    expect(html).toContain('data-testid="vault-boot"');
  });
});
