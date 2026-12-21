import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { addEntry, createEmptyVault } from "@vaultkeepr/core";
import { buildSyncPayload } from "../src/lib/vault-web/syncPayload";
import { dismissPostImportNotice } from "./helpers/postImportNotice";

const PASSWORD = "e2e-sync-password-123";

test.setTimeout(300_000); // WebKit (mobile-safari) met ~3 min sur la dérivation crypto, on donne de la marge.

test.beforeEach(async ({ context }) => {
  let uploadedPayload = "";
  await context.route("**/api/ipfs/upload", async (route) => {
    const body = route.request().postDataJSON() as { encryptedPayload?: string };
    uploadedPayload = body.encryptedPayload ?? "";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafye2ecid", updatedAt: Date.now() })
    });
  });
  await context.route("**/api/storage/get*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: uploadedPayload
    })
  );
  await context.route(/\/api\/vault-cid.*/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: null, updatedAt: null })
    })
  );
  await context.route((url) => url.hostname === "api.pwnedpasswords.com", async (route) => {
    const prefix = new URL(route.request().url()).pathname.split("/").pop() ?? "00000";
    await route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: `${prefix}${"0".repeat(35)}:0\n`
    });
  });
});

function routePwned(context: BrowserContext): void {
  context.route((url) => url.hostname === "api.pwnedpasswords.com", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: `${"0".repeat(40)}:0\n`
    })
  );
}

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

test("create, add entry, sync uploads and reports synced", async ({ page }) => {
  await createVault(page);

  await page.getByTestId("add-entry").click();
  await page.getByTestId("entry-title").fill("GitHub");
  await page.getByTestId("entry-username").fill("ada");
  await page.getByTestId("entry-password").fill("hunter2hunter2");
  await page.getByTestId("entry-submit").click();
  await expect(page.getByText("GitHub")).toBeVisible();

  await page.getByTestId("sync-status").click();
  await expect(page.getByTestId("sync-status")).toContainText(/saved|synced/i, { timeout: 60_000 });
});

test("tools: generator produces a password, health and breach scan run", async ({ page }) => {
  await createVault(page);

  await page.getByTestId("open-tools").click();
  const generated = page.getByTestId("generated-password");
  await expect(generated).not.toBeEmpty();
  const first = await generated.inputValue();
  await page.getByTestId("regenerate-password").click();
  await expect(generated).not.toHaveValue(first, { timeout: 15_000 });

  await page.getByTestId("tools-tab-health").click();
  await expect(page.getByTestId("health-score")).toBeVisible();

  await page.getByTestId("tools-tab-breach").click();
  await page.getByTestId("start-breach-scan").click();
  await expect(page.getByTestId("breach-report")).toBeVisible({ timeout: 15_000 });
});

test("gate: two-contexts sync pull merges seeded remote entry", async ({ browser }) => {
  test.setTimeout(300_000);
  const contextA = await browser.newContext();
  let publishedPayload = "";
  await contextA.route("**/api/ipfs/upload", async (route) => {
    const body = route.request().postDataJSON() as { encryptedPayload?: string };
    publishedPayload = body.encryptedPayload ?? "";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafye2ealpha", updatedAt: Date.now() })
    });
  });
  await contextA.route("**/api/storage/get*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: publishedPayload
    })
  );
  await contextA.route(/\/api\/vault-cid.*/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: null, updatedAt: null })
    })
  );
  routePwned(contextA);
  const pageA = await contextA.newPage();
  await createVault(pageA);
  await pageA.getByTestId("add-entry").click();
  await pageA.getByTestId("entry-title").fill("LocalAlpha");
  await pageA.getByTestId("entry-username").fill("ada");
  await pageA.getByTestId("entry-password").fill("hunter2hunter2");
  await pageA.getByTestId("entry-submit").click();
  await expect(pageA.getByText("LocalAlpha")).toBeVisible();

  await pageA.getByTestId("sync-status").click();
  await expect(pageA.getByTestId("sync-now")).toContainText(/saved|synced/i, { timeout: 90_000 });
  expect(publishedPayload.length).toBeGreaterThan(0);
  await contextA.close();

  const seededVault = addEntry(createEmptyVault(), {
    url: "https://remote.example",
    username: "remote-user",
    password: "remote-pass-456",
    title: "RemoteSeed"
  });
  const seeded = await buildSyncPayload(PASSWORD, seededVault);
  const seededPayloadStr = seeded.payloadStr;

  const contextB = await browser.newContext();
  await contextB.route(/\/api\/vault-cid.*/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafye2ealpha", updatedAt: Date.now() })
    })
  );
  let mergedPayload = "";
  await contextB.route("**/api/storage/get*", async (route) => {
    const id = new URL(route.request().url()).searchParams.get("id");
    await route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: id === "bafye2ebeta" ? mergedPayload : seededPayloadStr
    });
  });
  await contextB.route("**/api/ipfs/upload", async (route) => {
    const body = route.request().postDataJSON() as { encryptedPayload?: string };
    mergedPayload = body.encryptedPayload ?? "";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafye2ebeta", updatedAt: Date.now() })
    });
  });
  routePwned(contextB);
  const pageB = await contextB.newPage();
  await createVault(pageB);
  await pageB.getByTestId("sync-status").click();
  await expect(pageB.getByTestId("sync-now")).toContainText(/saved|synced/i, { timeout: 120_000 });
  await expect(pageB.getByText("RemoteSeed")).toBeVisible({ timeout: 15_000 });
  await contextB.close();
});

test("gate: breach scan flags entry with URL via non-zero HIBP count", async ({ page }) => {
  const breachPassword = "pwned-breached-pass";
  // SHA-1 suffix of the fixed test password for the HIBP mock response (never a real credential).
  const sha1Suffix = "B3503CBE48010084871212DA8808ADE48E8";
  await page.route((url) => url.hostname === "api.pwnedpasswords.com", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: `${sha1Suffix}:5\n`
    });
  });

  await createVault(page);
  await page.getByTestId("add-entry").click();
  await page.getByTestId("entry-title").fill("Example");
  await page.getByTestId("entry-username").fill("ada");
  await page.getByTestId("entry-password").fill(breachPassword);
  await page.locator("#entry-form-url").fill("https://example.com");
  await page.getByTestId("entry-submit").click();
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "Example" })).toBeVisible();

  await page.getByTestId("open-tools").click();
  await page.getByTestId("tools-tab-breach").click();
  await page.getByTestId("start-breach-scan").click();
  await expect(page.getByTestId("breach-report")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("breach-report")).toContainText("5");
  await expect(page.getByTestId("breach-report")).toContainText("example.com");
});
