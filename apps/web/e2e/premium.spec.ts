import { test, expect } from "@playwright/test";







test.describe("Premium Page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/premium");
  });

  test("renders premium page with pricing comparison", async ({ page }) => {

    const heading = page.locator("h1");
    await expect(heading).toBeVisible();


    await expect(
      page.locator("text=/free|gratuit/i").first()
    ).toBeVisible();
    await expect(
      page.locator("text=/premium/i").first()
    ).toBeVisible();
  });

  test("has correct SEO metadata", async ({ page }) => {
    const title = await page.title();
    expect(title.toLowerCase()).toContain("premium");
  });

  test("shows key premium features", async ({ page }) => {

    await expect(page.locator("text=TOTP").first()).toBeVisible();


    await expect(
      page.locator("text=/recovery|shamir|fragmented/i").first()
    ).toBeVisible();
  });
});