import { test, expect } from "@playwright/test";

test.describe("Vault boot", () => {
  test("vault route settles to a known screen after boot", async ({ page }) => {
    await page.goto("/vault");
    const settled = page.locator(
      '[data-testid="vault-first-run"], [data-testid="vault-locked"], [data-testid="vault-pair"], [data-testid="vault-unlocked"]'
    );
    await expect(settled.first()).toBeVisible({ timeout: 15_000 });
    const title = await page.title();
    expect(title.toLowerCase()).toContain("vaultkeepr");
  });

  test("vault route ships dedicated security headers", async ({ request }) => {
    const res = await request.get("/vault");
    const csp = res.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'self'");
    const perms = res.headers()["permissions-policy"] ?? "";
    expect(perms).toContain("publickey-credentials-get=(self)");
  });
});
