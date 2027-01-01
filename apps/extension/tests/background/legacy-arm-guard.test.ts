import { beforeEach, describe, expect, it, vi } from "vitest";

const WALLET = "0x1111111111111111111111111111111111111111";
const SA = "0x2222222222222222222222222222222222222222";
const SECRET_KEY = "ab".repeat(32);
const TX_HASH = "0x" + "c".repeat(64);

const mocks = vi.hoisted(() => ({
  signMessage: vi.fn(async () => "0xsig"),
  getCachedPasswordAsync: vi.fn(async (): Promise<string | null> => "password"),
  initIdentityFromPassword: vi.fn(async () => ({ address: WALLET, smartAccountAddress: SA })),
  getIdentitySmartAccount: vi.fn(() => ({
    address: SA,
    client: {
      sendUserOperation: vi.fn(),
      waitForUserOperationReceipt: vi.fn(),
    },
  })),
  computeSmartAccountAddress: vi.fn(async (account: { address: string }) => account.address),
  armLegacyFromClient: vi.fn<(input: Record<string, any>) => Promise<unknown>>(),
  revokeLegacyOnChain: vi.fn(),
  sendHeartbeatOnChain: vi.fn(),
  savePendingLegacyClaims: vi.fn(
    async (_owner: string, _envelopeCid: string, _claims: unknown): Promise<boolean> => true
  ),
  promoteLegacyClaims: vi.fn(async () => ({ envelopeCid: "sha256-x", claims: [] })),
  dropLegacyPendingClaims: vi.fn(async () => {}),
  loadLegacyClaims: vi.fn(async () => ({ envelopeCid: "sha256-x", claims: [] })),
  clearLegacyClaims: vi.fn(async () => {}),
  fetchCidFromApi: vi.fn(async () => "bafy-current-vault-cid"),
  getApiOrigin: vi.fn(async () => "https://vault.vaultkeepr.xyz"),
}));

vi.mock("../../background-src/storage.js", () => ({
  getStoredSecretKey: vi.fn(async () => SECRET_KEY),
  getCachedPasswordAsync: mocks.getCachedPasswordAsync,
}));
vi.mock("../../background-src/vault-sync.js", () => ({
  getApiOrigin: mocks.getApiOrigin,
  fetchCidFromApi: mocks.fetchCidFromApi,
}));
vi.mock("../../background-src/legacy-claims.js", () => ({
  savePendingLegacyClaims: mocks.savePendingLegacyClaims,
  promoteLegacyClaims: mocks.promoteLegacyClaims,
  dropLegacyPendingClaims: mocks.dropLegacyPendingClaims,
  loadLegacyClaims: mocks.loadLegacyClaims,
  clearLegacyClaims: mocks.clearLegacyClaims,
}));
vi.mock("@vaultkeepr/smart-account", () => ({
  initIdentityFromPassword: mocks.initIdentityFromPassword,
  getIdentitySmartAccount: mocks.getIdentitySmartAccount,
  computeSmartAccountAddress: mocks.computeSmartAccountAddress,
}));
vi.mock("@vaultkeepr/legacy", () => ({
  armLegacyFromClient: mocks.armLegacyFromClient,
  revokeLegacyOnChain: mocks.revokeLegacyOnChain,
  sendHeartbeatOnChain: mocks.sendHeartbeatOnChain,
}));
vi.mock("@vaultkeepr/core", () => ({
  getHiddenWalletFromSecretKey: vi.fn(async () => ({
    address: WALLET,
    signMessage: mocks.signMessage,
  })),
  localAccountFromPrivateKey: (key: string) => ({ address: WALLET, key }),
  hasArgon2Provider: vi.fn(() => true),
  setArgon2Provider: vi.fn(),
  createJsArgon2Provider: vi.fn(),
}));
vi.mock("@vaultkeepr/logger", () => ({
  logger: { debug: vi.fn(), error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

import { registerLegacyHandlers } from "../../background-src/messaging/legacy.js";

type Handler = (...args: unknown[]) => unknown;

function register() {
  const handlers = new Map<string, Handler>();
  registerLegacyHandlers({
    set: (name: string, handler: Handler) => handlers.set(name, handler),
  });
  return handlers;
}

function call(handlers: Map<string, Handler>, name: string, message: unknown = {}) {
  return new Promise<any>((resolve) => {
    handlers.get(name)!(message, {}, resolve);
  });
}

let localStore: Record<string, unknown>;
let sessionStore: Record<string, unknown>;

beforeEach(() => {
  vi.clearAllMocks();
  localStore = {};
  sessionStore = { vaultKeeperSAAddress: SA };
  mocks.getCachedPasswordAsync.mockResolvedValue("password");
  mocks.getApiOrigin.mockResolvedValue("https://vault.vaultkeepr.xyz");
  mocks.fetchCidFromApi.mockResolvedValue("bafy-current-vault-cid");
  mocks.savePendingLegacyClaims.mockResolvedValue(true);
  mocks.promoteLegacyClaims.mockResolvedValue({ envelopeCid: "sha256-" + "a".repeat(64), claims: [] });
  mocks.armLegacyFromClient.mockImplementation(async (input: any) => {
    const claims = [
      {
        label: "Alice",
        email: "alice@example.test",
        address: "0x3333333333333333333333333333333333333333",
        secret: "secret-1",
        claimUrl: "https://vaultkeepr.xyz/legacy/claim#secret-1",
        designatedBy: "address",
      },
      {
        label: "Bob",
        email: "bob@example.test",
        address: "0x4444444444444444444444444444444444444444",
        secret: "secret-2",
        claimUrl: "https://vaultkeepr.xyz/legacy/claim#secret-2",
        designatedBy: "address",
      },
    ];
    await input.onEnvelopeReady({ envelopeCid: "sha256-" + "a".repeat(64), claims });
    return { envelopeCid: "sha256-" + "a".repeat(64), txHash: TX_HASH, claims };
  });
  (globalThis as any).chrome = {
    runtime: {
      getURL: (path: string) => `chrome-extension://test/${path}`,
    },
    storage: {
      local: {
        get: vi.fn(async (key: string) => ({ [key]: localStore[key] })),
        set: vi.fn(async (values: Record<string, unknown>) => {
          Object.assign(localStore, values);
        }),
        remove: vi.fn(async (key: string) => {
          delete localStore[key];
        }),
      },
      session: {
        get: vi.fn(async (key: string) => ({ [key]: sessionStore[key] })),
      },
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (String(url).endsWith("config.json")) {
        return new Response(
          JSON.stringify({
            siteUrl: "https://vaultkeepr.xyz",
            vaultAppUrl: "https://vault.vaultkeepr.xyz",
          }),
          { status: 200 }
        );
      }
      throw new Error(`unexpected fetch ${url}`);
    })
  );
});

describe("extension LEGACY_REGISTER — real encrypted envelope flow", () => {
  it("builds on the device, persists claims before registering, promotes them, and returns the transaction", async () => {
    const handlers = register();
    const response = await call(handlers, "LEGACY_REGISTER", {
      delayDays: 30,
      graceDays: 7,
      beneficiaries: [
        { label: "Alice", email: "alice@example.test" },
        { label: "Bob", address: "0x4444444444444444444444444444444444444444" },
      ],
    });

    expect(response).toEqual({
      ok: true,
      txHash: TX_HASH,
      envelopeCid: "sha256-" + "a".repeat(64),
    });
    expect(mocks.armLegacyFromClient).toHaveBeenCalledTimes(1);
    const input = mocks.armLegacyFromClient.mock.calls[0][0];
    expect(input.ownerAddress).toBe(SA);
    expect(input.walletAddress).toBe(WALLET);
    expect(input.masterKey).toBe(SECRET_KEY);
    expect(input.vaultSecretKey).toBe(SECRET_KEY);
    expect(input.vaultCid).toBe("bafy-current-vault-cid");
    expect(input.apiBaseUrl).toBe("https://vault.vaultkeepr.xyz");
    expect(input.claimBaseUrl).toBe("https://vaultkeepr.xyz");
    expect(input.beneficiaries).toEqual([
      { label: "Alice", email: "alice@example.test" },
      { label: "Bob", address: "0x4444444444444444444444444444444444444444" },
    ]);
    expect(mocks.savePendingLegacyClaims).toHaveBeenCalledTimes(1);
    expect(mocks.savePendingLegacyClaims.mock.calls[0][0]).toBe(SA);
    expect(mocks.promoteLegacyClaims).toHaveBeenCalledWith(
      SA,
      "sha256-" + "a".repeat(64)
    );
  });

  it("refuses malformed beneficiaries without reading keys or registering", async () => {
    const handlers = register();
    const response = await call(handlers, "LEGACY_REGISTER", {
      delayDays: 30,
      graceDays: 7,
      beneficiaries: [{ label: "No contact" }],
    });
    expect(response).toEqual({ ok: false, error: "legacyErrorActivation" });
    expect(mocks.armLegacyFromClient).not.toHaveBeenCalled();
    expect(mocks.savePendingLegacyClaims).not.toHaveBeenCalled();
  });

  it("refuses a locked vault explicitly", async () => {
    mocks.getCachedPasswordAsync.mockResolvedValue(null);
    const handlers = register();
    const response = await call(handlers, "LEGACY_REGISTER", {
      delayDays: 30,
      graceDays: 7,
      beneficiaries: [{ label: "Alice", email: "alice@example.test" }],
    });
    expect(response).toEqual({ ok: false, error: "legacyErrorVaultLocked" });
    expect(mocks.armLegacyFromClient).not.toHaveBeenCalled();
  });

  it("stops before arming when the current legacy cannot be revoked for a re-arm", async () => {
    mocks.revokeLegacyOnChain.mockResolvedValue(null);
    const handlers = register();
    const response = await call(handlers, "LEGACY_REGISTER", {
      delayDays: 30,
      graceDays: 7,
      rearm: true,
      beneficiaries: [{ label: "Alice", email: "alice@example.test" }],
    });
    expect(response).toEqual({ ok: false, error: "legacyErrorRevocation" });
    expect(mocks.armLegacyFromClient).not.toHaveBeenCalled();
  });

  it("reports legacyErrorRearmRevoked when revoke succeeded but arming failed", async () => {
    mocks.revokeLegacyOnChain.mockResolvedValue(TX_HASH);
    mocks.armLegacyFromClient.mockRejectedValue(new Error("legacyErrorEnvelopeUpload"));
    const handlers = register();
    const response = await call(handlers, "LEGACY_REGISTER", {
      delayDays: 30,
      graceDays: 7,
      rearm: true,
      beneficiaries: [{ label: "Alice", email: "alice@example.test" }],
    });
    expect(response).toEqual({ ok: false, error: "legacyErrorRearmRevoked" });
    expect(mocks.clearLegacyClaims).toHaveBeenCalledWith(SA);
  });
});

describe("extension legacy revoke/heartbeat use the shared helpers", () => {
  it("refuses a reverted revoke/check-in instead of recording success", async () => {
    mocks.revokeLegacyOnChain.mockResolvedValue(null);
    mocks.sendHeartbeatOnChain.mockResolvedValue(null);
    const handlers = register();
    const local = (globalThis as any).chrome.storage.local;
    const revoke = await call(handlers, "LEGACY_REVOKE");
    const heartbeat = await call(handlers, "LEGACY_HEARTBEAT");
    expect(revoke).toEqual({ ok: false, error: "legacyErrorRevocation" });
    expect(heartbeat).toEqual({ ok: false, error: "legacyErrorHeartbeat" });
    expect(local.set).not.toHaveBeenCalled();
    expect(local.remove).not.toHaveBeenCalled();
    expect(mocks.clearLegacyClaims).not.toHaveBeenCalled();
  });

  it("revokes and clears the saved claim links after a confirmed transaction", async () => {
    mocks.revokeLegacyOnChain.mockResolvedValue(TX_HASH);
    const handlers = register();
    const revoke = await call(handlers, "LEGACY_REVOKE");
    expect(revoke).toEqual({ ok: true, txHash: TX_HASH });
    expect(mocks.clearLegacyClaims).toHaveBeenCalledWith(SA);
  });
});

describe("extension LEGACY_GET_CLAIMS", () => {
  it("returns the saved record for the requested owner", async () => {
    const handlers = register();
    const response = await call(handlers, "LEGACY_GET_CLAIMS", { ownerAddress: SA });
    expect(mocks.loadLegacyClaims).toHaveBeenCalledWith(SA);
    expect(response).toEqual({
      ok: true,
      claims: { envelopeCid: "sha256-x", claims: [] },
    });
  });
});
