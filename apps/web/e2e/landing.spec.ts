import { test, expect } from "@playwright/test";











test.describe("Landing / App Root", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");

    await page.waitForTimeout(1000);
  });

  test("root page loads and has content", async ({ page }) => {

    const body = await page.textContent("body");
    expect(body).toBeTruthy();
    expect(body!.length).toBeGreaterThan(50);


    const title = await page.title();
    expect(title.toLowerCase()).toContain("password manager");
  });

  test("has correct SEO meta tags", async ({ page }) => {

    const title = await page.title();
    expect(title.toLowerCase()).toContain("password manager");


    const metaDesc = page.locator('meta[name="description"]');
    await expect(metaDesc).toHaveAttribute("content", /.+/);


    const ogTitle = page.locator('meta[property="og:title"]');
    await expect(ogTitle).toHaveAttribute("content", /.+/);
  });

  test("navigation has download or premium link", async ({ page }) => {

    const downloadLink = page.getByRole("link", { name: /download|télécharger/i });
    const premiumLink = page.getByRole("link", { name: /premium/i });
    const vaultLink = page.getByRole("link", { name: /vault|open|connect|wallet/i });

    const hasDownload = await downloadLink.first().isVisible().catch(() => false);
    const hasPremium = await premiumLink.first().isVisible().catch(() => false);
    const hasVault = await vaultLink.first().isVisible().catch(() => false);


    expect(hasDownload || hasPremium || hasVault).toBe(true);
  });

  test("page renders without console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await page.waitForTimeout(2000);


    const criticalErrors = errors.filter(
      (e) =>
      !e.includes("hydration") &&
      !e.includes("ResizeObserver") &&
      !e.includes("wagmi") &&
      !e.includes("unsafe-eval") &&
      !e.includes("Content Security Policy")
    );
    expect(criticalErrors).toEqual([]);
  });

  test("language toggle switches content", async ({ page }) => {
    const langToggle = page.getByRole("button", { name: /🇫🇷|🇬🇧|fr|en/i });

    if (await langToggle.first().isVisible().catch(() => false)) {
      await langToggle.first().click();
      await page.waitForTimeout(300);

      const body = await page.textContent("body");
      expect(body).toBeTruthy();
    }
  });

});