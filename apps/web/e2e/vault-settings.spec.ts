import { test, expect, type Page } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dismissPostImportNotice } from "./helpers/postImportNotice";

const PASSWORD = "e2e-settings-password-123";

test.setTimeout(180_000);

test.beforeEach(async ({ context }) => {
  await context.route(/\/api\/vault-cid.*/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: null, updatedAt: null })
    })
  );
  await context.route((url) => url.hostname === "api.pwnedpasswords.com", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: `${"0".repeat(40)}:0\n`
    })
  );
});

async function createVault(page: Page): Promise<void> {
  await page.goto("/vault");
  await page.addStyleTag({ content: "nextjs-portal{display:none !important}" });
  await expect(page.getByTestId("vault-boot")).toBeHidden();
  await page.getByTestId("create-vault-choice").click();
  await page.getByTestId("master-password-input").fill(PASSWORD);
  await page.getByTestId("create-vault-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await dismissPostImportNotice(page);
}

async function addEntry(page: Page, title: string): Promise<void> {
  await page.getByTestId("add-entry").click();
  await page.getByTestId("entry-title").fill(title);
  await page.getByTestId("entry-username").fill("ada");
  await page.getByTestId("entry-password").fill("hunter2hunter2");
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();
}

async function openSettings(page: Page): Promise<void> {
  await page.getByTestId("nav-settings").click();
  await expect(page.getByTestId("settings-panel")).toBeVisible();
}

test("settings access: panel opens and every section is navigable", async ({ page }) => {
  await createVault(page);
  await openSettings(page);

  for (const section of ["security", "data", "sync", "general", "danger"]) {
    await page.getByTestId(`settings-tab-${section}`).click();
    await expect(page.getByTestId(`settings-${section}`)).toBeVisible();
  }
});

test("auto-lock duration persists across a reload", async ({ page }) => {
  await createVault(page);
  await openSettings(page);

  await page.locator("#auto-lock-select").selectOption("60000");
  await expect(page.locator("#auto-lock-select")).toHaveValue("60000");

  await page.reload();
  await page.getByTestId("unlock-password").fill(PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });

  await openSettings(page);
  await expect(page.locator("#auto-lock-select")).toHaveValue("60000");
});

test("plain export round-trip: export, purge local, import restores entries", async ({ page }) => {
  await createVault(page);
  await addEntry(page, "GitHub");

  await openSettings(page);
  await page.getByTestId("settings-tab-data").click();
  await page.getByTestId("settings-export-plain").click();
  await page.getByTestId("settings-export-plain-continue").click();
  await page.getByTestId("settings-export-plain-confirm").fill("EXPORT");
  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("settings-export-plain-download").click();
  const download = await downloadPromise;
  const exportPath = join(tmpdir(), `vk-e2e-export-${Date.now()}.json`);
  await download.saveAs(exportPath);

  await page.getByTestId("settings-tab-danger").click();
  await page.getByTestId("danger-purge-local").click();
  await page.getByTestId("danger-purge-dialog-confirm").click();
  await page.getByTestId("danger-purge-confirm-input").fill("DELETE");
  await page.getByTestId("danger-purge-confirm").click();
  await expect(page.getByTestId("vault-first-run")).toBeVisible({ timeout: 30_000 });

  await page.getByTestId("create-vault-choice").click();
  await page.getByTestId("master-password-input").fill(PASSWORD);
  await page.getByTestId("create-vault-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await dismissPostImportNotice(page);

  await page.addStyleTag({ content: "nextjs-portal{display:none !important}" });
  await openSettings(page);
  await page.getByTestId("settings-tab-data").click();
  await page.getByTestId("settings-import-input").setInputFiles(exportPath);
  await expect(page.getByTestId("settings-import-preview")).toBeVisible();
  await page.getByTestId("settings-import-confirm").click();
  await expect(page.getByTestId("settings-import-preview")).toBeHidden({ timeout: 15_000 });
  await dismissPostImportNotice(page);

  await page.getByTestId("nav-vault").click();
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "GitHub" })).toBeVisible();
});

test("danger zone: delete vault remote and purge local both return to first-run", async ({ page, context }) => {
  // OTP contract mock: POST stands in for the Resend outbound send and OTP
  // issuance (no live RESEND_API_KEY); DELETE accepts the fixed code "123456"
  // in place of the server-side OTP store verification.
  await context.route("**/api/vault-delete", (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, emailMasked: "te***@example.com" })
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await createVault(page);
  await openSettings(page);

  await page.getByTestId("settings-tab-danger").click();
  await page.getByTestId("danger-delete-vault").click();
  await page.getByTestId("danger-delete-dialog-confirm").click();
  await page.getByTestId("danger-delete-email").fill("test@example.com");
  await page.getByTestId("danger-delete-password").fill(PASSWORD);
  await page.getByTestId("danger-confirm-input").fill("DELETE");
  await page.getByTestId("danger-delete-request").click();
  await expect(page.getByTestId("danger-delete-code")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("danger-delete-code").fill("123456");
  await page.getByTestId("danger-confirm-delete").click();
  await expect(page.getByTestId("vault-first-run")).toBeVisible({ timeout: 30_000 });

  await page.getByTestId("create-vault-choice").click();
  await page.getByTestId("master-password-input").fill(PASSWORD);
  await page.getByTestId("create-vault-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await dismissPostImportNotice(page);

  await openSettings(page);
  await page.getByTestId("settings-tab-danger").click();
  await page.getByTestId("danger-purge-local").click();
  await page.getByTestId("danger-purge-dialog-confirm").click();
  await page.getByTestId("danger-purge-confirm-input").fill("DELETE");
  await page.getByTestId("danger-purge-confirm").click();
  await expect(page.getByTestId("vault-first-run")).toBeVisible({ timeout: 30_000 });
});

test("language switch to French persists across a reload", async ({ page }) => {
  await createVault(page);
  await openSettings(page);

  await page.getByTestId("settings-tab-general").click();
  await page.getByTestId("locale-toggle-fr").click();
  await expect(page.getByTestId("nav-settings")).toHaveText("Paramètres");

  await page.reload();
  await page.getByTestId("unlock-password").fill(PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("nav-settings")).toHaveText("Paramètres");
});
