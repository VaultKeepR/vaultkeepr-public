import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { dismissPostImportNotice } from "./helpers/postImportNotice";

const PASSWORD = "e2e-cloud-password-123";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

test.setTimeout(120_000);

interface CloudMockStore {
  fragments: Map<string, string>;
  counter: number;
  wallet: string | null;
}

function routeCloudMocks(context: BrowserContext): CloudMockStore {
  const store: CloudMockStore = { fragments: new Map(), counter: 0, wallet: null };
  context.route("**/api/cloud/upload", async (route) => {
    const body = route.request().postDataJSON() as {
      encryptedPayload?: string;
      walletAddress?: string;
    };
    store.counter += 1;
    const cid = `s3_e2e_${store.counter}`;
    store.fragments.set(cid, body.encryptedPayload ?? "");
    if (body.walletAddress) store.wallet = body.walletAddress.toLowerCase();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid, updatedAt: Date.now() })
    });
  });
  context.route(/\/api\/cloud\/download.*/, async (route) => {
    const url = new URL(route.request().url());
    const wallet = url.searchParams.get("wallet");
    if (store.wallet !== null && wallet !== store.wallet) {
      await route.fulfill({ status: 404, body: "wallet-mismatch" });
      return;
    }
    const cid = url.searchParams.get("cid") ?? "";
    const hex = store.fragments.get(cid);
    if (hex === undefined) {
      await route.fulfill({ status: 404, body: "missing-fragment" });
      return;
    }
    await route.fulfill({ status: 200, contentType: "text/plain", body: hex });
  });
  context.route("**/api/cloud/delete", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
  );
  return store;
}

interface ShareRecordMock {
  blob: string;
  pinHash: string;
  expiresAt: number;
  maxViews: number;
  createdAt: number;
}

function routeShareMocks(context: BrowserContext): Map<string, ShareRecordMock> {
  const shares = new Map<string, ShareRecordMock>();
  context.route(/\/api\/share$/, async (route) => {
    const body = route.request().postDataJSON() as {
      id?: string;
      blob?: string;
      expiresAt?: number;
      maxViews?: number;
      pinHash?: string;
    };
    if (!body?.id || !body.blob) {
      await route.fulfill({ status: 400, body: "bad-request" });
      return;
    }
    shares.set(body.id, {
      blob: body.blob,
      pinHash: body.pinHash ?? "",
      expiresAt: body.expiresAt ?? 0,
      maxViews: body.maxViews ?? 0,
      createdAt: Date.now()
    });
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  context.route(/\/api\/share\/[^/]+$/, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const id = decodeURIComponent(path.split("/").pop() ?? "");
    const method = route.request().method();
    const record = shares.get(id);
    if (method === "GET") {
      if (!record) {
        await route.fulfill({ status: 404, body: "not-found" });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id,
          expiresAt: record.expiresAt,
          maxViews: record.maxViews,
          viewCount: 0,
          createdAt: record.createdAt
        })
      });
      return;
    }
    if (method === "POST") {
      const body = route.request().postDataJSON() as { pinHash?: string };
      if (!record || (record.pinHash !== "" && record.pinHash !== body.pinHash)) {
        await route.fulfill({ status: 403, body: "forbidden" });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ blob: record.blob })
      });
      return;
    }
    if (method === "DELETE") {
      shares.delete(id);
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      return;
    }
    await route.fulfill({ status: 405, body: "method-not-allowed" });
  });
  return shares;
}

function routeSyncMocks(context: BrowserContext): { lastPayload: string } {
  const captured = { lastPayload: "" };
  context.route("**/api/ipfs/upload", async (route) => {
    const body = route.request().postDataJSON() as { encryptedPayload?: string };
    captured.lastPayload = body.encryptedPayload ?? "";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafye2esync", updatedAt: Date.now() })
    });
  });
  context.route("**/api/storage/get*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: captured.lastPayload
    })
  );
  context.route(/\/api\/vault-cid.*/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: null, updatedAt: null })
    })
  );
  return captured;
}

function routePwnedMocks(context: BrowserContext): void {
  context.route((url) => url.hostname === "api.pwnedpasswords.com", (route) =>
    route.fulfill({ status: 200, contentType: "text/plain", body: `${"0".repeat(40)}:0\n` })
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

async function unlockCloudAddress(page: Page): Promise<void> {
  await page.getByTestId("sync-status").click();
  await expect(page.getByTestId("sync-now")).toContainText(/saved|synced/i, { timeout: 90_000 });
}

async function uploadPng(page: Page): Promise<void> {
  await page.getByTestId("open-cloud").click();
  await expect(page.getByTestId("cloud-panel")).toBeVisible();
  await expect(page.getByTestId("cloud-quota")).toBeVisible();
  await page.getByTestId("cloud-file-input").setInputFiles({
    name: "pixel.png",
    mimeType: "image/png",
    buffer: PNG_1X1
  });
  await expect(page.getByTestId("cloud-file-row").filter({ hasText: "pixel.png" })).toBeVisible({
    timeout: 30_000
  });
}

test.beforeEach(({ context }) => {
  routeSyncMocks(context);
  routePwnedMocks(context);
});

test("cloud round-trip: upload, quota, preview, delete", async ({ page }) => {
  routeCloudMocks(page.context());
  await createVault(page);
  await unlockCloudAddress(page);
  await uploadPng(page);

  await page.getByTestId("cloud-file-preview").click();
  await expect(page.getByTestId("cloud-preview").locator("img")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("cloud-preview-close").click();

  await page.getByTestId("cloud-file-delete").click();
  await page.getByTestId("cloud-delete-confirm").click();
  await expect(page.getByTestId("cloud-file-row")).toHaveCount(0, { timeout: 15_000 });
});

test("share round-trip: share with pin, receive, revoke", async ({ page }) => {
  routeCloudMocks(page.context());
  routeShareMocks(page.context());
  await page.addInitScript(() => {
    const store = { url: "" };
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value: string) => {
          store.url = value;
        },
        readText: async () => store.url
      },
      configurable: true
    });
  });
  await createVault(page);
  await unlockCloudAddress(page);
  await uploadPng(page);

  await page.getByTestId("cloud-file-share").click();
  await expect(page.getByTestId("share-panel")).toBeVisible();
  await page.getByTestId("share-ttl-24h").check();
  await page.getByTestId("share-pin-input").fill("135790");
  await page.getByTestId("share-generate").click();

  await expect(page.getByTestId("share-result")).toBeVisible({ timeout: 30_000 });
  const displayUrl = await page.getByTestId("share-url").inputValue();
  expect(displayUrl).not.toContain("#");
  await page.getByTestId("share-copy").click();
  const fullUrl = await page.evaluate(() => navigator.clipboard.readText());
  expect(fullUrl).toContain("#");
  expect(fullUrl.startsWith(displayUrl)).toBe(true);

  const pinDisplay = await page
    .getByTestId("share-result-pin")
    .locator("span.font-mono")
    .textContent();
  expect(pinDisplay).toBe("135790");

  await page.getByTestId("share-tab-receive").click();
  await page.getByTestId("share-receive-url").fill(fullUrl);
  await page.getByTestId("share-receive-pin").fill(pinDisplay ?? "");
  await page.getByTestId("receive-share").click();
  await expect(page.getByTestId("share-received")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("share-received")).toContainText("pixel.png");
  const downloadHref = await page.getByTestId("share-receive-download").getAttribute("href");
  expect(downloadHref).toBeTruthy();

  await page.getByTestId("share-tab-mine").click();
  await expect(page.getByTestId("share-record-row")).toHaveCount(1);
  await expect(page.getByTestId("share-record-expiry")).toBeVisible();
  await page.getByTestId("share-revoke").click();
  await expect(page.getByTestId("share-record-row")).toHaveCount(0, { timeout: 15_000 });
});
