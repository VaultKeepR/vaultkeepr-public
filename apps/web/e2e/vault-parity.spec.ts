import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { addEntry, createEmptyVault } from "@vaultkeepr/core";
import { buildSyncPayload } from "../src/lib/vault-web/syncPayload";
import { dismissPostImportNotice } from "./helpers/postImportNotice";

const PASSWORD = "e2e-parity-password-123";
const TOTP_SECRET = "JBSWY3DPEHPK3PXP";

test.setTimeout(180_000);

test.beforeEach(async ({ context }) => {
  await context.route("**/api/ipfs/upload", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafyparity", updatedAt: Date.now() })
    })
  );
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

function isChromiumProject(): boolean {
  return test.info().project.name === "chromium";
}

async function grantClipboard(context: BrowserContext): Promise<void> {
  if (isChromiumProject()) {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  }
}

async function readClipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

test("phase B 1: identity entry round-trips through IdentityView and persists", async ({ page }) => {
  await createVault(page);

  await page.getByTestId("add-entry").click();
  await page.getByTestId("form-type-select").selectOption("identites");
  await page.locator("#entry-form-firstName").fill("Grace");
  await page.locator("#entry-form-lastName").fill("Hopper");
  await page.locator("#entry-form-email").fill("grace@example.com");
  await page.locator("#entry-form-phone").fill("+33 6 12 34 56 78");
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();
  await page.locator('[data-testid^="list-item-"]', { hasText: "Grace Hopper" }).click();

  await expect(page.locator("h2", { hasText: "Grace Hopper" })).toBeVisible();
  await expect(page.getByTestId("detail-identity-firstName")).toContainText("Grace");
  await expect(page.getByTestId("detail-identity-lastName")).toContainText("Hopper");
  await expect(page.getByTestId("detail-identity-email")).toContainText("********");
  await page.getByTestId("detail-identity-reveal-email").click();
  await expect(page.getByTestId("detail-identity-email")).toContainText("grace@example.com");

  await page.getByRole("button", { name: "Edit entry" }).click();
  await expect(page.locator("#entry-form-firstName")).toHaveValue("Grace");
  await expect(page.locator("#entry-form-phone")).toHaveValue("+33 6 12 34 56 78");
  await page.locator("#entry-form-firstName").fill("Admiral Grace");
  await page.locator("#entry-form-email").fill("grace@navy.mil");
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();
  await expect(page.locator("h2", { hasText: "Admiral Grace Hopper" })).toBeVisible();

  await page.reload();
  await page.getByTestId("unlock-password").fill(PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await page
    .locator('[data-testid^="list-item-"]', { hasText: "Admiral Grace Hopper" })
    .click();
  await expect(page.getByTestId("detail-identity-firstName")).toContainText("Admiral Grace");
  await page.getByTestId("detail-identity-reveal-email").click();
  await expect(page.getByTestId("detail-identity-email")).toContainText("grace@navy.mil");
});

test("phase B 2: TOTP entry pulled from sync shows live code, ticking timer and copies", async ({ page, context }) => {
  test.setTimeout(300_000);
  const seededVault = addEntry(createEmptyVault(), {
    url: "https://github.com",
    username: "ada",
    password: "hunter2hunter2",
    title: "GitHub TOTP",
    totpSecret: TOTP_SECRET
  });
  const entryId = seededVault.entries[0].id;
  const seeded = await buildSyncPayload(PASSWORD, seededVault);

  await context.route(/\/api\/vault-cid.*/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafyparityseed", updatedAt: seeded.updatedAt })
    })
  );
  let mergedPayload = "";
  await context.route("**/api/storage/get*", (route) => {
    const id = new URL(route.request().url()).searchParams.get("id");
    return route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: id === "bafyparityupload" ? mergedPayload : seeded.payloadStr
    });
  });
  await context.route("**/api/ipfs/upload", async (route) => {
    const body = route.request().postDataJSON() as { encryptedPayload?: string };
    mergedPayload = body.encryptedPayload ?? "";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafyparityupload", updatedAt: Date.now() })
    });
  });
  await grantClipboard(context);

  await createVault(page);
  await page.getByTestId("sync-status").click();
  await expect(page.getByTestId("sync-now")).toContainText(/saved|synced/i, { timeout: 120_000 });
  await expect(page.getByTestId(`list-totp-${entryId}`)).toBeVisible({ timeout: 30_000 });

  await page.getByTestId(`list-item-${entryId}`).click();
  const codeButton = page.getByTestId("detail-totp-code");
  await expect(codeButton).toBeVisible();
  await expect(codeButton).toHaveText(/^\d{6}$/);

  const timer = page.getByTestId("detail-totp-timer");
  await expect(timer).toBeVisible();
  const first = (await timer.innerText()).trim();
  await page.waitForTimeout(2_100);
  const second = (await timer.innerText()).trim();
  expect(Number.parseInt(second, 10)).not.toBe(Number.parseInt(first, 10));
  expect(Number.parseInt(second, 10)).toBeGreaterThanOrEqual(0);
  expect(Number.parseInt(second, 10)).toBeLessThanOrEqual(30);

  if (isChromiumProject()) {
    await expect
      .poll(async () => Number.parseInt((await timer.innerText()).trim(), 10), { timeout: 35_000 })
      .toBeGreaterThan(3);
    await codeButton.click();
    const clipboard = await readClipboard(page);
    expect(clipboard).toBe((await codeButton.innerText()).trim());
  }
});

test("phase B 3: folder create, assign entry, filter list and delete keeps entry under All", async ({ page }) => {
  await createVault(page);

  for (const [title, username] of [
    ["Site Alpha", "alpha"],
    ["Doc Beta", "beta"]
  ]) {
    await page.getByTestId("add-entry").click();
    await page.getByTestId("entry-title").fill(title);
    await page.getByTestId("entry-username").fill(username);
    await page.getByTestId("entry-password").fill("hunter2hunter2");
    await page.getByTestId("entry-submit").click();
    await expect(page.getByTestId("save-toast")).toBeVisible();
  }

  await page.getByTestId("folder-add").click();
  await page.getByTestId("add-group-name").fill("Travail");
  await page.getByTestId("add-group-submit").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();
  const folderRow = page.locator('[data-testid^="folder-item-folder-"]');
  await expect(folderRow).toContainText("Travail");
  await expect(folderRow).toContainText("0");

  await page.locator('[data-testid^="list-item-"]', { hasText: "Doc Beta" }).click();
  await page.getByRole("button", { name: "Edit entry" }).click();
  await page.getByTestId("form-folder-select").selectOption({ label: "Travail" });
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();
  await expect(folderRow).toContainText("1");

  await folderRow.click();
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "Doc Beta" })).toBeVisible();
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "Site Alpha" })).toBeHidden();

  await page.getByTestId("folder-item-all").click();
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "Site Alpha" })).toBeVisible();
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "Doc Beta" })).toBeVisible();

  await folderRow.hover();
  await page.locator('[data-testid^="folder-delete-"]').click();
  await page.getByTestId("folder-delete-confirm").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();
  await expect(folderRow).toBeHidden();
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "Doc Beta" })).toBeVisible();
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "Site Alpha" })).toBeVisible();
});

test("phase B 4: command palette opens entry and locks vault from action", async ({ page }) => {
  await createVault(page);

  await page.getByTestId("add-entry").click();
  await page.getByTestId("entry-title").fill("GitHub");
  await page.getByTestId("entry-username").fill("ada");
  await page.getByTestId("entry-password").fill("hunter2hunter2");
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();

  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByTestId("palette-input")).toBeVisible();
  await page.getByTestId("palette-input").fill("Git");
  await expect(page.getByTestId("palette-item-0")).toContainText("GitHub");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("palette-input")).toBeHidden();
  await expect(page.locator("h2", { hasText: "GitHub" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("palette-input")).toBeHidden();

  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByTestId("palette-input")).toBeVisible();
  await page.getByTestId("palette-input").fill("lock");
  await expect(page.getByTestId("palette-item-0")).toContainText("Lock vault");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("unlock-password")).toBeVisible({ timeout: 15_000 });
});

test("phase B 5: pwned badge on reveal, clipboard copy and custom field round-trip", async ({ page, context }) => {
  const breachPassword = "pwned-parity-pass";
  // SHA-1 suffix of the fixed test password for the HIBP mock response (never a real credential).
  const sha1Suffix = "3AFA17220D16382D891861CD42E0A47B94B";
  await page.route((url) => url.hostname === "api.pwnedpasswords.com", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: `${sha1Suffix}:5\n`
    })
  );
  await grantClipboard(context);

  await createVault(page);

  await page.getByTestId("add-entry").click();
  await page.getByTestId("entry-title").fill("Example");
  await page.getByTestId("entry-username").fill("ada");
  await page.getByTestId("entry-password").fill(breachPassword);
  await page.getByTestId("form-add-field").click();
  await page.getByLabel("Name 1").fill("API Token");
  await page.getByLabel("Value 1").fill("tok-123");
  await expect(page.getByTestId("form-field-custom-API Token")).toBeVisible();
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();
  await page.locator('[data-testid^="list-item-"]', { hasText: "Example" }).click();
  await expect(page.getByTestId("detail-field-API Token")).toContainText("tok-123");

  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByTestId("detail-pwned")).toBeVisible();
  await expect(page.getByTestId("detail-pwned")).toContainText("Seen in a data breach");

  const copyPassword = page.getByTestId("detail-copy-password");
  await copyPassword.click();
  await expect(copyPassword).toHaveText("Copied");
  if (isChromiumProject()) {
    await expect.poll(() => readClipboard(page), { timeout: 15_000 }).toBe(breachPassword);
  }

  const copyUsername = page.getByTestId("detail-copy-username");
  await copyUsername.click();
  await expect(copyUsername).toHaveText("Copied");
  if (isChromiumProject()) {
    await expect.poll(() => readClipboard(page), { timeout: 15_000 }).toBe("ada");
  }
});
