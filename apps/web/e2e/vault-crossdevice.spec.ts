import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import {
  addEntry,
  buildPairPayload,
  buildPairSendUri,
  bytesToHex,
  createEmptyVault,
  decryptKeyEnvelope,
  decryptVault,
  deriveKeyFromPasswordArgon2,
  derivePairSecret,
  encryptForPair,
  generatePairKeypair,
  getHiddenWalletFromPassword,
  getHiddenWalletFromSecretKey,
  hexToBytes,
  parseVault,
  type PairKeypair,
  type Vault,
  type VaultPayload
} from "@vaultkeepr/core";
import { dismissPostImportNotice } from "./helpers/postImportNotice";

const PASSWORD = "e2e-crossdev-password-123";
const SENDER_PASSWORD = "e2e-sender-password-456";
const SENDER_SECRET_KEY = "3a".repeat(32);
const SEND_SESSION_ID = "e2esendsession0001";
const EXPIRED_SESSION_ID = "e2eexpiredsession01";
const RECEIVE_SESSION_ID = "e2erecvsession001";
const PAIR_PASTE_ERROR_INVALID = "Invalid pairing code.";
const PAIR_PASTE_ERROR_EXPIRED = "Pairing session not found, expired or already used.";

test.setTimeout(180_000);

test.beforeEach(async ({ context }) => {
  await context.route(/\/api\/vault-cid.*/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: null, updatedAt: null })
    })
  );
  await context.route("**/api/ipfs/upload", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cid: "bafycrossdev", updatedAt: Date.now() })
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

interface StoredBlob {
  payloadJson: string;
  kdfSaltHex: string | null;
  pairWalletAddress: string | null;
  pairSecretKey: string | null;
  syncWalletAddress: string | null;
}

interface SendSession {
  senderKeypair: PairKeypair;
  senderVault: Vault;
  senderAddress: string;
}

async function readVaultBlob(page: Page): Promise<StoredBlob> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("vaultkeepr", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise<StoredBlob>((resolve, reject) => {
        const tx = db.transaction("vault", "readonly");
        const req = tx.objectStore("vault").get("vault");
        req.onsuccess = () => resolve(req.result as StoredBlob);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  });
}

async function buildSendSession(title: string): Promise<SendSession> {
  const senderKeypair = generatePairKeypair();
  const senderVault = addEntry({ ...createEmptyVault(), secretKey: SENDER_SECRET_KEY }, {
    url: "https://sender.example",
    username: "sender-user",
    password: "sender-pass-456",
    title
  });
  const senderAccount = await getHiddenWalletFromPassword(SENDER_PASSWORD, SENDER_SECRET_KEY);
  return { senderKeypair, senderVault, senderAddress: senderAccount.address };
}

// Sender-side mock of the send-mode pair flow: POST /api/pair issues the
// session, /accept captures the receiver key, /status delivers the payload
// encrypted for that receiver (same contract as PairSendPanel's sender).
function routeSendSession(context: BrowserContext, session: SendSession, sessionId: string): void {
  let receiverPublicKeyHex: string | null = null;
  context.route("**/api/pair", async (route) => {
    if (route.request().method() !== "POST") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
      return;
    }
    const body = route.request().postDataJSON() as { mode?: string };
    const issuedId = body.mode === "send" ? sessionId : RECEIVE_SESSION_ID;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ sessionId: issuedId, expiresAt: Date.now() + 300_000 })
    });
  });
  context.route(`**/api/pair/${sessionId}/accept`, async (route) => {
    const body = route.request().postDataJSON() as { receiverPublicKeyHex?: string };
    receiverPublicKeyHex = body.receiverPublicKeyHex ?? null;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  context.route(`**/api/pair/${sessionId}/status`, async (route) => {
    if (!receiverPublicKeyHex) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ completed: false }) });
      return;
    }
    const sharedSecret = derivePairSecret(session.senderKeypair.privateKey, receiverPublicKeyHex);
    const payload = buildPairPayload(session.senderVault, SENDER_PASSWORD, "password", session.senderAddress, undefined, SENDER_SECRET_KEY);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        completed: true,
        sourcePublicKeyHex: session.senderKeypair.publicKeyHex,
        encryptedPayload: encryptForPair(JSON.stringify(payload), sharedSecret)
      })
    });
  });
  context.route(`**/api/pair/${RECEIVE_SESSION_ID}/status`, async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ completed: false }) });
  });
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

async function addEntryViaUi(page: Page, title: string): Promise<void> {
  await page.getByTestId("add-entry").click();
  await page.getByTestId("entry-title").fill(title);
  await page.getByTestId("entry-username").fill("ada");
  await page.getByTestId("entry-password").fill("hunter2hunter2");
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();
}

async function openPasteScreenFromFirstRun(page: Page): Promise<void> {
  await page.goto("/vault");
  await page.addStyleTag({ content: "nextjs-portal{display:none !important}" });
  await expect(page.getByTestId("vault-boot")).toBeHidden();
  await page.getByTestId("pair-vault-choice").click();
  await expect(page.getByTestId("pair-paste-input")).toBeVisible({ timeout: 30_000 });
}

test("web-local vault sync identity matches the core shared hidden-wallet derivation", async ({ page }) => {
  await createVault(page);

  const blob = await readVaultBlob(page);
  const kdfSaltHex = blob.kdfSaltHex;
  expect(kdfSaltHex).not.toBeNull();
  if (!kdfSaltHex) throw new Error("kdf-salt-missing");

  const payload = JSON.parse(blob.payloadJson) as VaultPayload;
  const privateKeyHex = bytesToHex(await deriveKeyFromPasswordArgon2(PASSWORD, hexToBytes(kdfSaltHex)));
  const masterKey = decryptKeyEnvelope(payload.envelope, privateKeyHex);
  const vaultJson = decryptVault(
    { ciphertext: payload.ciphertext, nonce: payload.nonce, version: payload.version },
    masterKey,
    { wipeKeyAfterUse: false }
  ) as string;
  const vault = parseVault(vaultJson);
  const secretKey = vault.secretKey;
  expect(secretKey).toBeTruthy();
  if (!secretKey) throw new Error("vault-secret-key-missing");

  const expected = await getHiddenWalletFromSecretKey(secretKey);
  const expectedAgain = await getHiddenWalletFromSecretKey(secretKey);
  expect(expectedAgain.address.toLowerCase()).toBe(expected.address.toLowerCase());
  expect(blob.syncWalletAddress?.toLowerCase()).toBe(expected.address.toLowerCase());
});

test("paste import on a fresh web device imports the sender vault and adopts the sender identity", async ({ page, context }) => {
  const session = await buildSendSession("SenderEntry");
  routeSendSession(context, session, SEND_SESSION_ID);
  const pastedUri = buildPairSendUri(SEND_SESSION_ID, session.senderKeypair.publicKeyHex);

  await openPasteScreenFromFirstRun(page);
  await page.getByTestId("pair-paste-input").fill(pastedUri);
  await page.getByTestId("pair-paste-submit").click();

  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("post-import-notice")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("post-import-later").click();
  await expect(page.getByTestId("post-import-notice")).toBeHidden();
  await expect(page.getByText("SenderEntry")).toBeVisible();

  const blob = await readVaultBlob(page);
  expect(blob.syncWalletAddress?.toLowerCase()).toBe(session.senderAddress.toLowerCase());
});

test("paste merge into an existing web vault keeps both entry sets and adopts the sender identity", async ({ page, context }) => {
  const session = await buildSendSession("SenderEntry");
  routeSendSession(context, session, SEND_SESSION_ID);
  const pastedUri = buildPairSendUri(SEND_SESSION_ID, session.senderKeypair.publicKeyHex);

  await createVault(page);
  await addEntryViaUi(page, "LocalEntry");

  await page.getByTestId("nav-settings").click();
  await expect(page.getByTestId("settings-panel")).toBeVisible();
  await page.getByTestId("settings-tab-sync").click();
  await page.getByTestId("settings-pair-receive").click();
  await expect(page.getByTestId("pair-paste-input")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("pair-paste-input").fill(pastedUri);
  await page.getByTestId("pair-paste-submit").click();

  await expect(page.getByTestId("pair-merge-option")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("pair-merge-apply").click();
  await expect(page.getByTestId("pair-success")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("pair-merge-adopted")).toBeVisible();
  await expect(page.getByTestId("post-import-notice")).toBeVisible();
  await page.getByTestId("post-import-later").click();
  await expect(page.getByTestId("post-import-notice")).toBeHidden();

  const blob = await readVaultBlob(page);
  expect(blob.pairWalletAddress?.toLowerCase()).toBe(session.senderAddress.toLowerCase());
  expect(blob.pairSecretKey?.toLowerCase()).toBe(SENDER_SECRET_KEY);
  expect(blob.syncWalletAddress?.toLowerCase()).toBe(session.senderAddress.toLowerCase());
  expect(blob.kdfSaltHex).not.toBeNull();
  if (!blob.kdfSaltHex) throw new Error("kdf-salt-missing");

  const payload = JSON.parse(blob.payloadJson) as VaultPayload;
  const privateKeyHex = bytesToHex(await deriveKeyFromPasswordArgon2(SENDER_PASSWORD, hexToBytes(blob.kdfSaltHex)));
  const masterKey = decryptKeyEnvelope(payload.envelope, privateKeyHex);
  const vaultJson = decryptVault(
    { ciphertext: payload.ciphertext, nonce: payload.nonce, version: payload.version },
    masterKey,
    { wipeKeyAfterUse: false }
  ) as string;
  const vault = parseVault(vaultJson);
  expect(vault.secretKey?.toLowerCase()).toBe(SENDER_SECRET_KEY);
  expect(vault.entries.map((e) => e.title).sort()).toEqual(["LocalEntry", "SenderEntry"]);

  await page.getByTestId("pair-cancel").click();
  await page.getByTestId("nav-vault").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("LocalEntry")).toBeVisible();
  await expect(page.getByText("SenderEntry")).toBeVisible();

  await page.getByTestId("lock-vault").click();
  await expect(page.getByTestId("vault-locked")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("unlock-password").fill(SENDER_PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("LocalEntry")).toBeVisible();
  await expect(page.getByText("SenderEntry")).toBeVisible();
});

test("invalid paste code and expired send session surface paste errors", async ({ page, context }) => {
  const senderKeypair = generatePairKeypair();
  await context.route("**/api/pair", async (route) => {
    if (route.request().method() !== "POST") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
      return;
    }
    const body = route.request().postDataJSON() as { mode?: string };
    const issuedId = body.mode === "send" ? EXPIRED_SESSION_ID : RECEIVE_SESSION_ID;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ sessionId: issuedId, expiresAt: Date.now() + 300_000 })
    });
  });
  await context.route(`**/api/pair/${EXPIRED_SESSION_ID}/accept`, (route) =>
    route.fulfill({ status: 410, contentType: "application/json", body: JSON.stringify({ error: "gone" }) })
  );
  await context.route(`**/api/pair/${EXPIRED_SESSION_ID}/status`, (route) =>
    route.fulfill({ status: 410, contentType: "application/json", body: JSON.stringify({ error: "gone" }) })
  );

  await openPasteScreenFromFirstRun(page);

  await page.getByTestId("pair-paste-input").fill("not-a-pair-uri");
  await page.getByTestId("pair-paste-submit").click();
  await expect(page.getByTestId("pair-paste-error")).toBeVisible();
  await expect(page.getByTestId("pair-paste-error")).toContainText(PAIR_PASTE_ERROR_INVALID);

  await page.getByTestId("pair-paste-input").fill(buildPairSendUri(EXPIRED_SESSION_ID, senderKeypair.publicKeyHex));
  await page.getByTestId("pair-paste-submit").click();
  await expect(page.getByTestId("pair-paste-error")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("pair-paste-error")).toContainText(PAIR_PASTE_ERROR_EXPIRED);
});
