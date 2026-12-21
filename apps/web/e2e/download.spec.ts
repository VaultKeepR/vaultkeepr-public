import { test, expect } from "@playwright/test";







test.describe("Download Page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/download");
  });

  test("renders download page with title", async ({ page }) => {

    const title = await page.title();
    expect(title.toLowerCase()).toMatch(/download|obtenir|vaultkeepr/i);


    const heading = page.locator("h1");
    await expect(heading).toBeVisible();
  });

  test("shows all three platform cards", async ({ page }) => {

    await expect(
      page.locator("text=/Chrome Extension|Extension Chrome/i").first()
    ).toBeVisible();


    await expect(
      page.locator("text=/iOS App|Application iOS/i").first()
    ).toBeVisible();


    await expect(
      page.locator("text=/Android|Google Play/i").first()
    ).toBeVisible();
  });

  test("shows privacy notice section", async ({ page }) => {

    await expect(
      page.locator("text=/Zero tracking|Aucun tracking/i").first()
    ).toBeVisible();
  });

  test("links back to home via the header logo", async ({ page }) => {
    const homeLink = page.getByRole("link", { name: /vaultkeepr/i }).first();
    await expect(homeLink).toBeVisible();


    await homeLink.click();
    await page.waitForURL("/");
  });

  test("platform cards have correct links", async ({ page }) => {

    const externalLinks = page.locator('a[target="_blank"]');
    const count = await externalLinks.count();
    expect(count).toBeGreaterThanOrEqual(2);
  });
});