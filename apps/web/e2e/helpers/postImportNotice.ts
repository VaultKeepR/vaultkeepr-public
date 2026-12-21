import { expect, type Page } from "@playwright/test";

/**
 * Creating or importing a password-only vault opens the existing passkey
 * notice ("Secure this vault on this device"). Tests that exercise the vault
 * UI dismiss it the same way a user would click "Later"; flows that assert the
 * notice itself keep using it directly.
 */
export async function dismissPostImportNotice(page: Page): Promise<void> {
  const later = page.getByTestId("post-import-later");
  await expect(later).toBeVisible({ timeout: 30_000 });
  await later.click();
  await expect(page.getByTestId("post-import-notice")).toBeHidden();
}
