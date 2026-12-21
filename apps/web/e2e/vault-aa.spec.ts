import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import {
  getAddress,
  isAddressEqual,
  keccak256,
  recoverMessageAddress,
  toHex
} from "viem";
import { dismissPostImportNotice } from "./helpers/postImportNotice";

const PASSWORD = "aa-e2e-password-123";
const FRAGMENTED_SETUP_MESSAGE_PREFIX = "VaultKeepR Fragmented Setup:";
const INVALID_AUTH_ERROR = "Signature ou délégation invalide";
const ZERO_WORD = "000000000000000000000000";

test.setTimeout(180_000);

interface FragmentPayload {
  version: number;
  fragmentIndex: number;
  ciphertext: string;
  nonce: string;
}

interface ShamirPostBody {
  lookupIdHash: string;
  encryptedVault: string;
  encryptedParts: FragmentPayload[];
  threshold: number;
  total: number;
  walletAddress: string;
  ownerAddress?: string;
  signature?: string;
}

interface BindResult {
  checked: boolean;
  ok: boolean;
  reason: string;
  recomputedAA: string | null;
}

interface ShamirStoreEntry {
  threshold: number;
  total: number;
  vaultCid: string;
  partCids: Record<string, string>;
}

interface ShamirMockState {
  store: Map<string, ShamirStoreEntry>;
  posts: Array<{ body: ShamirPostBody; status: number; bind: BindResult }>;
  lookups: Array<{ hash: string; status: number }>;
  encryptedVault: string;
  parts: Record<string, string>;
  strict: boolean;
}

interface RpcMockState {
  owner: string | null;
  failNext: boolean;
  derivationCalls: Array<{ ownerMatch: boolean; failed: boolean }>;
}

function corsHeaders(): Record<string, string> {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "POST, OPTIONS"
  };
}

function maskWalletAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function deterministicAA(seed: string): `0x${string}` {
  const hex = keccak256(toHex(`vk-aa-e2e-v1:${seed.toLowerCase()}`));
  return getAddress(`0x${hex.slice(26)}`);
}

function ownerAA(ownerAddress: string): `0x${string}` {
  return deterministicAA(ownerAddress);
}

function legacyLookupHash(recoveryId: string): string {
  return createHash("sha256").update(recoveryId, "utf8").digest("hex");
}

function aaLookupHash(recoveryId: string, aaAddress: string): string {
  return createHash("sha256").update(`${recoveryId}:${aaAddress.toLowerCase()}`, "utf8").digest("hex");
}

async function installRpcMock(page: Page, state: RpcMockState): Promise<void> {
  await page.route((url) => url.hostname === "mainnet.base.org", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders() });
      return;
    }
    const payload = request.postDataJSON() as {
      method?: string;
      params?: Array<{ data?: string }>;
      id?: number | string;
    };
    const id = payload.id ?? 1;
    const jsonRpcError = async (): Promise<void> => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: corsHeaders(),
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
          error: { code: -32000, message: "vk-e2e-rpc-error" }
        })
      });
    };
    if (payload.method === "eth_chainId") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: corsHeaders(),
        body: JSON.stringify({ jsonrpc: "2.0", id, result: "0x2105" })
      });
      return;
    }
    if (payload.method !== "eth_call") {
      await jsonRpcError();
      return;
    }
    if (state.failNext) {
      state.failNext = false;
      state.derivationCalls.push({ ownerMatch: false, failed: true });
      await jsonRpcError();
      return;
    }
    const data = (payload.params?.[0]?.data ?? "").toLowerCase();
    const ownerHex = state.owner
      ? `${state.owner.replace(/^0x/, "").toLowerCase()}${ZERO_WORD}`
      : "";
    const ownerMatch = ownerHex !== "" && data.includes(ownerHex);
    state.derivationCalls.push({ ownerMatch, failed: false });
    const aa = state.owner && ownerMatch ? ownerAA(state.owner) : deterministicAA(data);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: corsHeaders(),
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        result: `0x${ZERO_WORD}${aa.slice(2).toLowerCase()}`
      })
    });
  });
}

async function enforceAaBind(
  body: ShamirPostBody,
  strict: boolean
): Promise<BindResult> {
  const walletAddress = (body.walletAddress || "").trim();
  const ownerAddress = (body.ownerAddress || "").trim();
  const signature = (body.signature || "").trim();
  if (!walletAddress) {
    return { checked: true, ok: false, reason: "walletAddress-required", recomputedAA: null };
  }
  const message = `${FRAGMENTED_SETUP_MESSAGE_PREFIX}${walletAddress}`;
  if (ownerAddress) {
    let recovered: `0x${string}`;
    try {
      recovered = await recoverMessageAddress({
        message,
        signature: signature as `0x${string}`
      });
    } catch {
      return { checked: true, ok: false, reason: "signature-recover-failed", recomputedAA: null };
    }
    if (!isAddressEqual(recovered, getAddress(ownerAddress))) {
      return { checked: true, ok: false, reason: "signature-not-owner", recomputedAA: null };
    }
    const recomputed = ownerAA(ownerAddress);
    if (!isAddressEqual(recomputed, getAddress(walletAddress))) {
      return { checked: true, ok: false, reason: "recompute-mismatch", recomputedAA: recomputed };
    }
    return { checked: true, ok: true, reason: "aa-trio-verified", recomputedAA: recomputed };
  }
  if (strict) {
    return { checked: true, ok: false, reason: "aa-required", recomputedAA: null };
  }
  try {
    const recovered = await recoverMessageAddress({
      message,
      signature: signature as `0x${string}`
    });
    const ok = isAddressEqual(recovered, getAddress(walletAddress));
    return {
      checked: true,
      ok,
      reason: ok ? "legacy-eoa-verified" : "legacy-signature-mismatch",
      recomputedAA: null
    };
  } catch {
    return { checked: true, ok: false, reason: "signature-recover-failed", recomputedAA: null };
  }
}

function createShamirState(): ShamirMockState {
  return {
    store: new Map(),
    posts: [],
    lookups: [],
    encryptedVault: "",
    parts: {},
    strict: false
  };
}

async function installShamirMocks(page: Page, state: ShamirMockState): Promise<void> {
  await page.route("**/api/fragmented/**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const body = request.postDataJSON() as ShamirPostBody;
      state.encryptedVault = body.encryptedVault;
      const bind = await enforceAaBind(body, state.strict);
      const status = bind.ok ? 200 : 403;
      state.posts.push({ body, status, bind });
      if (!bind.ok) {
        await route.fulfill({
          status: 403,
          contentType: "application/json",
          body: JSON.stringify({ error: INVALID_AUTH_ERROR })
        });
        return;
      }
      // The recovery UI pulls fragments back through the manifest's partCids
      // map, so the mock serves every encrypted part under a synthetic CID.
      const partCids: Record<string, string> = {};
      (body.encryptedParts ?? []).forEach((part, index) => {
        const cid = `bafyaae2epart${index}`;
        state.parts[cid] = JSON.stringify(part);
        partCids[String(index)] = cid;
      });
      state.store.set(body.lookupIdHash, {
        threshold: body.threshold,
        total: body.total,
        vaultCid: "bafyaae2evault",
        partCids
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true })
      });
      return;
    }
    const lookupIdHash = new URL(request.url()).pathname.split("/").pop() ?? "";
    const entry = state.store.get(lookupIdHash);
    state.lookups.push({ hash: lookupIdHash, status: entry ? 200 : 404 });
    if (!entry) {
      await route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        version: 2,
        lookupIdHash,
        vaultCid: entry.vaultCid,
        threshold: entry.threshold,
        total: entry.total,
        partCids: entry.partCids,
        updatedAt: Date.now()
      })
    });
  });
  // Recovery pulls the vault and every manifest part through /api/storage/get.
  await page.route("**/api/storage/get*", (route) => {
    const id = new URL(route.request().url()).searchParams.get("id") ?? "";
    const part = state.parts[id];
    if (part) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: part
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: state.encryptedVault
    });
  });
}

async function readSyncWalletAddress(page: Page): Promise<string | null> {
  return page.evaluate(
    () =>
      new Promise<string | null>((resolve) => {
        const req = indexedDB.open("vaultkeepr", 1);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("vault", "readonly");
          const get = tx.objectStore("vault").get("vault");
          get.onsuccess = () => {
            resolve(get.result?.syncWalletAddress ?? null);
            db.close();
          };
        };
        req.onerror = () => resolve(null);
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

async function submitRecovery(page: Page, recoveryId: string): Promise<void> {
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByTestId("shamir-recovery-card").click();
  await expect(page.getByTestId("shamir-recovery-input")).toBeVisible();
  await page.getByTestId("shamir-recovery-input").fill(recoveryId);
  await page.getByTestId("shamir-recover").click();
  await expect(page.getByTestId("shamir-adopt-entries")).toBeVisible({ timeout: 30_000 });
}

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

test("aa 1: identity view shows the aa address as canonical with the eoa sub-label and stays stable across reload", async ({ page }) => {
  const rpcState: RpcMockState = { owner: null, failNext: false, derivationCalls: [] };
  await installRpcMock(page, rpcState);

  await createVault(page);
  const eoa = await readSyncWalletAddress(page);
  expect(eoa).toMatch(/^0x[0-9a-fA-F]{40}$/);
  rpcState.owner = eoa;
  const aa = ownerAA(eoa!);

  await page.getByTestId("nav-settings").click();
  await expect(page.getByTestId("settings-panel")).toBeVisible();
  await page.getByTestId("settings-tab-sync").click();
  await expect(page.getByTestId("identity-view")).toBeVisible();
  await expect(page.getByTestId("identity-address")).toHaveText(maskWalletAddress(aa));
  await expect(page.getByTestId("identity-eoa-sub")).toHaveText(maskWalletAddress(eoa!));
  expect(rpcState.derivationCalls.some((call) => call.ownerMatch && !call.failed)).toBe(true);

  await page.reload();
  await page.addStyleTag({ content: "nextjs-portal{display:none !important}" });
  await page.getByTestId("unlock-password").fill(PASSWORD);
  await page.getByTestId("unlock-submit").click();
  await expect(page.getByTestId("vault-main")).toBeVisible({ timeout: 30_000 });

  await page.getByTestId("nav-settings").click();
  await expect(page.getByTestId("settings-panel")).toBeVisible();
  await page.getByTestId("settings-tab-sync").click();
  await expect(page.getByTestId("identity-address")).toHaveText(maskWalletAddress(aa));
  await expect(page.getByTestId("identity-eoa-sub")).toHaveText(maskWalletAddress(eoa!));
});

test("aa 2: shamir setup posts the aa trio with a verifiable recompute bind", async ({ page }) => {
  const rpcState: RpcMockState = { owner: null, failNext: false, derivationCalls: [] };
  const shamirState = createShamirState();
  await installRpcMock(page, rpcState);
  await installShamirMocks(page, shamirState);

  await createVault(page);
  const eoa = await readSyncWalletAddress(page);
  expect(eoa).toMatch(/^0x[0-9a-fA-F]{40}$/);
  rpcState.owner = eoa;
  const aa = ownerAA(eoa!);

  await page.getByTestId("nav-settings").click();
  await expect(page.getByTestId("settings-panel")).toBeVisible();
  await page.getByTestId("settings-tab-sync").click();
  await expect(page.getByTestId("identity-address")).toHaveText(maskWalletAddress(aa));
  await expect(page.getByTestId("identity-eoa-sub")).toHaveText(maskWalletAddress(eoa!));
  const displayedAA = (await page.getByTestId("identity-address").innerText()).trim();

  await page.getByTestId("settings-tab-recovery").click();
  await page.getByTestId("shamir-setup-card").click();
  await expect(page.getByTestId("shamir-setup")).toBeVisible();
  await page.getByTestId("shamir-password").fill(PASSWORD);
  await page.getByTestId("shamir-create").click();
  await expect(page.getByTestId("shamir-lookup-stored")).toBeVisible({ timeout: 60_000 });
  const recoveryId = (await page.getByTestId("shamir-recovery-id-value").innerText()).trim();

  expect(shamirState.posts).toHaveLength(1);
  const post = shamirState.posts[0];
  expect(post.status).toBe(200);
  expect(post.body.walletAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
  expect(post.body.ownerAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
  expect(post.body.walletAddress).toBe(aa.toLowerCase());
  expect(post.body.ownerAddress!.toLowerCase()).toBe(eoa!.toLowerCase());
  expect(post.bind.checked).toBe(true);
  expect(post.bind.ok).toBe(true);
  expect(post.bind.reason).toBe("aa-trio-verified");
  expect(post.bind.recomputedAA).toBe(aa);
  expect(
    await recoverMessageAddress({
      message: `${FRAGMENTED_SETUP_MESSAGE_PREFIX}${post.body.walletAddress}`,
      signature: post.body.signature as `0x${string}`
    })
  ).toBe(getAddress(eoa!));
  expect(post.body.lookupIdHash).toBe(aaLookupHash(recoveryId, aa));
  expect(post.body.lookupIdHash).not.toBe(legacyLookupHash(recoveryId));
  expect(post.body.threshold).toBe(3);
  expect(post.body.total).toBe(5);
  expect(displayedAA).toBe(maskWalletAddress(aa));
});

test("aa 3: recovery resolves the aa-keyed registration then falls back to legacy eoa fragments", async ({ page }) => {
  const rpcState: RpcMockState = { owner: null, failNext: false, derivationCalls: [] };
  const shamirState = createShamirState();
  await installRpcMock(page, rpcState);
  await installShamirMocks(page, shamirState);

  await createVault(page);
  const eoa = await readSyncWalletAddress(page);
  expect(eoa).toMatch(/^0x[0-9a-fA-F]{40}$/);
  rpcState.owner = eoa;
  const aa = ownerAA(eoa!);

  await page.getByTestId("add-entry").click();
  await page.getByTestId("entry-title").fill("Fallback Site");
  await page.getByTestId("entry-username").fill("ada");
  await page.getByTestId("entry-password").fill("hunter2hunter2");
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("save-toast")).toBeVisible();
  await page.getByTestId("nav-settings").click();
  await expect(page.getByTestId("settings-panel")).toBeVisible();
  await page.getByTestId("settings-tab-recovery").click();
  await page.getByTestId("shamir-setup-card").click();
  await expect(page.getByTestId("shamir-setup")).toBeVisible();
  await page.getByTestId("shamir-password").fill(PASSWORD);
  await page.getByTestId("shamir-create").click();
  await expect(page.getByTestId("shamir-lookup-stored")).toBeVisible({ timeout: 60_000 });
  const recoveryId = (await page.getByTestId("shamir-recovery-id-value").innerText()).trim();
  const aaHash = aaLookupHash(recoveryId, aa);
  const legacyHash = legacyLookupHash(recoveryId);
  expect(shamirState.posts[0].body.lookupIdHash).toBe(aaHash);
  expect(shamirState.store.has(aaHash)).toBe(true);
  expect(shamirState.store.has(legacyHash)).toBe(false);
  expect(shamirState.lookups).toEqual([]);

  await submitRecovery(page, recoveryId);
  await expect(page.getByTestId("shamir-adopt-entries")).toHaveText("1");
  expect(shamirState.lookups).toEqual([{ hash: aaHash, status: 200 }]);

  await expect(page.getByTestId("shamir-adopt-password")).toBeVisible();
  const aaEntry = shamirState.store.get(aaHash)!;
  shamirState.store.delete(aaHash);
  shamirState.store.set(legacyHash, aaEntry);
  shamirState.lookups = [];

  await submitRecovery(page, recoveryId);
  await expect(page.getByTestId("shamir-adopt-entries")).toHaveText("1");
  expect(aaHash).not.toBe(legacyHash);
  expect(shamirState.lookups).toEqual([
    { hash: aaHash, status: 404 },
    { hash: legacyHash, status: 200 }
  ]);
});

test("aa 4: strict require-aa-auth mode rejects the legacy eoa-only registration", async ({ page }) => {
  const rpcState: RpcMockState = { owner: null, failNext: false, derivationCalls: [] };
  const shamirState = createShamirState();
  shamirState.strict = true;
  await installRpcMock(page, rpcState);
  await installShamirMocks(page, shamirState);

  await createVault(page);
  const eoa = await readSyncWalletAddress(page);
  expect(eoa).toMatch(/^0x[0-9a-fA-F]{40}$/);
  rpcState.owner = eoa;

  await page.getByTestId("nav-settings").click();
  await expect(page.getByTestId("settings-panel")).toBeVisible();
  await page.getByTestId("settings-tab-recovery").click();
  await page.getByTestId("shamir-setup-card").click();
  await expect(page.getByTestId("shamir-setup")).toBeVisible();
  rpcState.failNext = true;
  await page.getByTestId("shamir-password").fill(PASSWORD);
  await page.getByTestId("shamir-create").click();

  await expect(page.getByTestId("shamir-lookup-failed")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("shamir-lookup-failed")).toContainText(INVALID_AUTH_ERROR);
  expect(rpcState.derivationCalls.some((call) => call.failed)).toBe(true);

  expect(shamirState.posts).toHaveLength(1);
  const post = shamirState.posts[0];
  expect(post.status).toBe(403);
  expect(post.bind.reason).toBe("aa-required");
  expect(post.body.ownerAddress).toBeUndefined();
  expect(post.body.walletAddress.toLowerCase()).toBe(eoa!.toLowerCase());
  expect(
    await recoverMessageAddress({
      message: `${FRAGMENTED_SETUP_MESSAGE_PREFIX}${post.body.walletAddress}`,
      signature: post.body.signature as `0x${string}`
    })
  ).toBe(getAddress(eoa!));
});
