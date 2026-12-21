import { test, expect } from "@playwright/test";
import { dismissPostImportNotice } from "./helpers/postImportNotice";

const PASSWORD = "e2e-vault-password-123";

test.setTimeout(180_000);

test("create vault, add entry, lock, unlock, entry persists", async ({ page }) => {
  await page.goto("/vault");
  await page.addStyleTag({ content: "nextjs-portal{display:none !important}" });
  await expect(page.getByTestId("vault-boot")).toBeHidden();
  await page.getByTestId("create-vault-choice").click();
  await page.getByTestId("master-password-input").fill(PASSWORD);
  await page.getByTestId("create-vault-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await dismissPostImportNotice(page);

  await page.getByTestId("add-entry").click();
  await page.getByTestId("entry-title").fill("GitHub");
  await page.getByTestId("entry-username").fill("ada");
  await page.getByTestId("entry-password").fill("hunter2hunter2");
  await page.getByTestId("entry-submit").click();
  await expect(page.getByText("GitHub")).toBeVisible();

  await page.getByTestId("lock-vault").click();
  await expect(page.getByTestId("unlock-password")).toBeVisible();

  await page.reload();
  await page.getByTestId("unlock-password").fill(PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByText("GitHub")).toBeVisible({ timeout: 30_000 });
});
