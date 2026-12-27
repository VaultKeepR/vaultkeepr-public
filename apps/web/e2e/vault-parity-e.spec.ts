import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { createVaultWithPassword, reEncryptVault } from "../src/lib/vault-web/cryptoOrchestration";
import type { StoredVaultBlob } from "../src/lib/vault-web/store";
import { dismissPostImportNotice } from "./helpers/postImportNotice";

const PASSWORD = "e2e-phasee-password-123";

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

async function unlockSeededVault(page: Page): Promise<void> {
  await page.goto("/vault");
  await page.addStyleTag({ content: "nextjs-portal{display:none !important}" });
  await expect(page.getByTestId("vault-boot")).toBeHidden();
  await page.getByTestId("unlock-password").fill(PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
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

test("phase E 1: shamir shards round-trip through recovery and reveal the vault entries", async ({ page }) => {
  const shamirState: {
    capture: {
      encryptedVault: string;
      threshold: number;
      total: number;
      walletAddress: string;
      ownerAddress?: string;
    } | null;
    parts: Record<string, string>;
    partCids: Record<string, string>;
  } = { capture: null, parts: {}, partCids: {} };
  await page.route("**/api/fragmented/**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const body = request.postDataJSON() as {
        encryptedVault: string;
        encryptedParts: Array<Record<string, unknown>>;
        threshold: number;
        total: number;
        walletAddress: string;
        ownerAddress?: string;
      };
      shamirState.capture = {
        encryptedVault: body.encryptedVault,
        threshold: body.threshold,
        total: body.total,
        walletAddress: body.walletAddress,
        ownerAddress: body.ownerAddress
      };
      // The recovery UI pulls fragments back through the manifest's partCids
      // map, so the mock serves every encrypted part under a synthetic CID.
      (body.encryptedParts ?? []).forEach((part, index) => {
        const cid = `bafyphaseepart${index}`;
        shamirState.parts[cid] = JSON.stringify(part);
        shamirState.partCids[String(index)] = cid;
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true })
      });
      return;
    }
    const capture = shamirState.capture;
    if (!capture) {
      await route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
      return;
    }
    const lookupIdHash = new URL(request.url()).pathname.split("/").pop() ?? "";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        version: 2,
        lookupIdHash,
        vaultCid: "bafyphaseevault",
        threshold: capture.threshold,
        total: capture.total,
        partCids: shamirState.partCids,
        updatedAt: Date.now()
      })
    });
  });
  await page.route("**/api/storage/get*", (route) => {
    const id = new URL(route.request().url()).searchParams.get("id") ?? "";
    if (shamirState.parts[id]) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: shamirState.parts[id]
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: shamirState.capture?.encryptedVault ?? ""
    });
  });

  await createVault(page);
  await addEntry(page, "Shamir Site");

  await openSettings(page);
  await page.getByTestId("settings-tab-recovery").click();
  await page.getByTestId("shamir-setup-card").click();
  await expect(page.getByTestId("shamir-setup")).toBeVisible();
  await page.getByTestId("shamir-password").fill(PASSWORD);
  await page.getByTestId("shamir-create").click();
  await expect(page.getByTestId("shamir-lookup-stored")).toBeVisible({ timeout: 60_000 });
  const recoveryId = (await page.getByTestId("shamir-recovery-id-value").innerText()).trim();
  expect(recoveryId).toMatch(/^[0-9a-f]{32}$/);
  expect(shamirState.capture).not.toBeNull();
  expect(shamirState.capture?.threshold).toBe(3);
  expect(shamirState.capture?.total).toBe(5);
  expect(shamirState.capture?.walletAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);

  await page.getByTestId("shamir-setup").getByRole("button", { name: "Back" }).click();
  await page.getByTestId("shamir-recovery-card").click();
  await expect(page.getByTestId("shamir-recovery")).toBeVisible();
  await page.getByTestId("shamir-recovery-input").fill(recoveryId);
  await page.getByTestId("shamir-recover").click();

  await expect(page.getByTestId("shamir-adopt-entries")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("shamir-adopt-entries")).toHaveText("1");
});

test("phase E 3: pair send renders QR code, displays the pairing URI and copies it", async ({ page, context }) => {
  await context.route("**/api/pair", (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ sessionId: "e2e-pair-session", expiresAt: Date.now() + 300_000 })
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await context.route("**/api/pair/e2e-pair-session/status", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ completed: false, expiresAt: Date.now() + 300_000 })
    })
  );
  await grantClipboard(context);

  await createVault(page);
  await addEntry(page, "Pair Source");

  await openSettings(page);
  await page.getByTestId("settings-tab-sync").click();
  await page.getByTestId("pair-send-action").click();
  await page.getByTestId("pair-send-password").fill(PASSWORD);
  await page.getByTestId("pair-send-start").click();

  const qr = page.getByTestId("pair-qr");
  await expect(qr).toBeVisible({ timeout: 15_000 });
  await expect(qr.locator("svg")).toHaveCount(1);

  const code = page.getByTestId("pair-code-display");
  await expect(code).toContainText("e2e-pair-session");
  const uri = (await code.innerText()).trim();
  expect(uri.startsWith("vk-pair-send://")).toBe(true);

  await page.getByTestId("pair-send-copy").click();
  await expect(page.getByTestId("pair-send-copy")).toHaveText("Copied");
  if (isChromiumProject()) {
    expect(await readClipboard(page)).toBe(uri);
  }

  await page.getByTestId("pair-send-cancel").click();
});

test("phase E 4: email monitoring adds an address and reports the breach count", async ({ page }) => {
  await page.route((url) => url.hostname === "leakcheck.io" && url.pathname === "/api/public", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        found: 2,
        sources: [
          { name: "LinkedIn", date: "2021-06-01" },
          { name: "Adobe", date: "2013-10-04" }
        ]
      })
    })
  );
  await page.route((url) => url.hostname === "haveibeenpwned.com" && url.pathname === "/api/v3/breaches", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );

  await createVault(page);
  await page.getByTestId("open-tools").click();
  await page.getByTestId("tools-tab-breach").click();

  await page.getByTestId("email-monitor-input").fill("pwned-user@example.com");
  await page.getByTestId("email-monitor-add").click();
  await expect(page.getByTestId("email-monitor-list")).toContainText("pwned-user@example.com");

  await page.getByTestId("email-monitor-check").click();
  const result = page.getByTestId("email-check-result");
  await expect(result).toBeVisible({ timeout: 15_000 });
  await expect(result).toContainText("pwned-user@example.com");
  await expect(result).toContainText("2");
  await expect(result).toContainText("LinkedIn");
});

test("phase E 5: generator history records generations and persists across panel switches", async ({ page }) => {
  await createVault(page);
  await page.getByTestId("open-tools").click();

  const generated = page.getByTestId("generated-password");
  await expect(generated).not.toBeEmpty();
  const generatedValues: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const previous = await generated.inputValue();
    await page.getByTestId("regenerate-password").click();
    await expect(generated).not.toHaveValue(previous, { timeout: 15_000 });
    generatedValues.push(await generated.inputValue());
  }

  for (let i = 0; i < 3; i += 1) {
    await expect(page.getByTestId(`gen-history-item-${i}`)).toBeVisible();
  }
  await expect(page.getByTestId("gen-history-item-3")).toHaveCount(0);
  expect((await page.getByTestId("gen-history-item-0").innerText()).trim()).toBe(generatedValues[2]);

  await page.getByTestId("tools-tab-health").click();
  await page.getByTestId("tools-tab-generator").click();
  await expect(page.getByTestId("gen-history-item-0")).toBeVisible();
  await expect(page.getByTestId("gen-history-item-2")).toBeVisible();

  await page.getByTestId("lock-vault").click();
  await expect(page.getByTestId("vault-locked")).toBeVisible();
  await page.getByTestId("unlock-password").fill(PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });

  await page.getByTestId("open-tools").click();
  await expect(page.getByTestId("generated-password")).toBeVisible();
  await expect(page.getByTestId("gen-history-list")).toHaveCount(0);

  await page.getByTestId("regenerate-password").click();
  await expect(page.getByTestId("gen-history-item-0")).toBeVisible();

  await page.reload();
  await page.addStyleTag({ content: "nextjs-portal{display:none !important}" });
  await page.getByTestId("unlock-password").fill(PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });

  await page.getByTestId("open-tools").click();
  await expect(page.getByTestId("generated-password")).toBeVisible();
  await expect(page.getByTestId("gen-history-list")).toHaveCount(0);
});

test("phase E 6: recovered shamir vault is adopted with a new master password", async ({ page, context }) => {
  const ADOPT_PASSWORD = "adopt-new-master-pw-456";
  const shamirState: {
    capture: {
      encryptedVault: string;
      threshold: number;
      total: number;
      walletAddress: string;
      ownerAddress?: string;
    } | null;
    parts: Record<string, string>;
    partCids: Record<string, string>;
  } = { capture: null, parts: {}, partCids: {} };
  await context.route("**/api/fragmented/**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const body = request.postDataJSON() as {
        encryptedVault: string;
        encryptedParts: Array<Record<string, unknown>>;
        threshold: number;
        total: number;
        walletAddress: string;
        ownerAddress?: string;
      };
      shamirState.capture = {
        encryptedVault: body.encryptedVault,
        threshold: body.threshold,
        total: body.total,
        walletAddress: body.walletAddress,
        ownerAddress: body.ownerAddress
      };
      // The recovery UI pulls fragments back through the manifest's partCids
      // map, so the mock serves every encrypted part under a synthetic CID.
      (body.encryptedParts ?? []).forEach((part, index) => {
        const cid = `bafyphaseepart${index}`;
        shamirState.parts[cid] = JSON.stringify(part);
        shamirState.partCids[String(index)] = cid;
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true })
      });
      return;
    }
    const capture = shamirState.capture;
    if (!capture) {
      await route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
      return;
    }
    const lookupIdHash = new URL(request.url()).pathname.split("/").pop() ?? "";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        version: 2,
        lookupIdHash,
        vaultCid: "bafyphaseevault",
        threshold: capture.threshold,
        total: capture.total,
        partCids: shamirState.partCids,
        updatedAt: Date.now()
      })
    });
  });
  // Recovery pulls the vault and every manifest part through /api/storage/get.
  await context.route("**/api/storage/get*", (route) => {
    const id = new URL(route.request().url()).searchParams.get("id") ?? "";
    if (shamirState.parts[id]) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: shamirState.parts[id]
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: shamirState.capture?.encryptedVault ?? ""
    });
  });
  await context.route("**/api/ipfs/upload", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafyadopted", updatedAt: Date.now() })
    })
  );

  await createVault(page);
  await addEntry(page, "Adopted Site");

  await openSettings(page);
  await page.getByTestId("settings-tab-recovery").click();
  await page.getByTestId("shamir-setup-card").click();
  await expect(page.getByTestId("shamir-setup")).toBeVisible();
  await page.getByTestId("shamir-password").fill(PASSWORD);
  await page.getByTestId("shamir-create").click();
  await expect(page.getByTestId("shamir-lookup-stored")).toBeVisible({ timeout: 60_000 });
  const recoveryId = (await page.getByTestId("shamir-recovery-id-value").innerText()).trim();

  await page.getByTestId("shamir-setup").getByRole("button", { name: "Back" }).click();
  await page.getByTestId("shamir-recovery-card").click();
  await expect(page.getByTestId("shamir-recovery")).toBeVisible();
  await page.getByTestId("shamir-recovery-input").fill(recoveryId);
  await page.getByTestId("shamir-recover").click();

  await expect(page.getByTestId("shamir-adopt-entries")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("shamir-adopt-entries")).toHaveText("1");

  await page.getByTestId("shamir-adopt-password").fill(ADOPT_PASSWORD);
  await page.getByTestId("shamir-adopt-confirm").click();

  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "Adopted Site" })).toBeVisible();
  await dismissPostImportNotice(page);

  await page.getByTestId("lock-vault").click();
  await expect(page.getByTestId("vault-locked")).toBeVisible();
  await page.getByTestId("unlock-password").fill(ADOPT_PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-testid^="list-item-"]', { hasText: "Adopted Site" })).toBeVisible();
});
