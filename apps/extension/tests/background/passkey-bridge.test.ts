import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromIpfs: vi.fn(),
  setIpfsGateways: vi.fn()
}));

vi.mock("@vaultkeepr/sync", () => ({
  toVault: vi.fn(),
  detectPayloadFormat: vi.fn(),
  importBinary: vi.fn(),
  migrateLegacyPayload: vi.fn()
}));

vi.mock("@vaultkeepr/wallet-messages", () => ({
  formatAutosaveDelegationMessage: vi.fn()
}));

vi.mock("@automerge/automerge", () => ({
  initAutomergeAsync: vi.fn()
}));

vi.mock("../../background-src/vault-sync.js", async () => {
  const actual = await vi.importActual<
    typeof import("../../background-src/vault-sync.js")>(
    "../../background-src/vault-sync.js");
  return {
    ...actual,
    performExtensionIpfsAutosave: vi.fn().mockResolvedValue({ ok: true, skipped: true }),
    fetchCidFromApi: vi.fn().mockResolvedValue(null),
    pollCidAndSyncFromTab: vi.fn().mockResolvedValue(undefined),
    uploadToIpfsViaApi: vi.fn().mockResolvedValue({ ok: true, cid: "fake-cid" }),
    scheduleIpfsUpload: vi.fn(),
    scheduleBackupFromSession: vi.fn()
  };
});

import {
  installChromeMock,
  resetChromeMock,
  type MockChrome } from
"../helpers/chrome-mock.js";
import { setupMessageHandlers } from "../../background-src/messaging.js";

let mock: MockChrome;
type MessageHandler = (
message: any,
sender: any,
sendResponse: (response?: any) => void)
=> boolean | void;

let handlers: MessageHandler[] = [];

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  handlers = [];

  (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).mockImplementation(
    (fn: MessageHandler) => handlers.push(fn)
  );
});

function mainListener(): MessageHandler {
  // the dispatcher is the first onMessage listener setupMessageHandlers registers
  const handler = handlers[0];
  expect(handler).toBeDefined();
  return handler;
}

function dispatch(message: any, sender: any): Promise<any> {
  return new Promise((resolve) => {
    mainListener()(message, sender, (response?: any) => resolve(response));
  });
}

describe("WebAuthn bridge → background passkey messages", () => {
  it("PASSKEY_CREATE from the content script reaches the handler and returns a credential", { timeout: 20000 }, async () => {
    await mock.storage.session.set({ vaultLocked: false, vaultEntries: [] });

    setupMessageHandlers();

    const response = await dispatch(
      {
        type: "PASSKEY_CREATE",
        rpId: "ebay.fr",
        rpName: "eBay",
        userId: "dXNlcg",
        userName: "contact@madeincraft.fr",
        userDisplayName: "contact@madeincraft.fr",
        challenge: "Y2hhbGxlbmdl",
        origin: "https://ebay.fr/login"
      },
      { tab: { id: 1, url: "https://ebay.fr/login" }, url: "https://ebay.fr/login" }
    );

    expect(response?.ok).toBe(true);
    expect(typeof response?.credentialId).toBe("string");
    expect(response?.credentialId.length).toBeGreaterThan(0);
    expect(typeof response?.attestationObject).toBe("string");
    expect(typeof response?.clientDataJSON).toBe("string");
    expect(response?.transports).toEqual(["internal"]);

    const entries = (await mock.storage.session.get("vaultEntries")).vaultEntries;
    expect(Array.isArray(entries)).toBe(true);
    const created = entries.find((e: any) => e.type === "passkey" && e.rpId === "ebay.fr");
    expect(created?.credentialId).toBe(response?.credentialId);
  });

  it("PASSKEY_CREATE with a claimed origin that does not match the sender tab is rejected", async () => {
    setupMessageHandlers();

    const response = await dispatch(
      {
        type: "PASSKEY_CREATE",
        rpId: "ebay.fr",
        rpName: "eBay",
        userName: "x@y.z",
        challenge: "Y2hhbGxlbmdl",
        origin: "https://evil.example"
      },
      { tab: { id: 1, url: "https://ebay.fr/login" }, url: "https://ebay.fr/login" }
    );

    expect(response?.ok).toBe(false);
    expect(response?.error).toBe("origin-mismatch");
  });

  it("PASSKEY_GET from the content script signs an assertion for a stored passkey", { timeout: 20000 }, async () => {
    setupMessageHandlers();

    const created = await dispatch(
      {
        type: "PASSKEY_CREATE",
        rpId: "ebay.fr",
        rpName: "eBay",
        userId: "dXNlcg",
        userName: "contact@madeincraft.fr",
        userDisplayName: "contact@madeincraft.fr",
        challenge: "Y2hhbGxlbmdl",
        origin: "https://ebay.fr/login"
      },
      { tab: { id: 1, url: "https://ebay.fr/login" }, url: "https://ebay.fr/login" }
    );
    expect(created?.ok).toBe(true);

    const response = await dispatch(
      {
        type: "PASSKEY_GET",
        rpId: "ebay.fr",
        credentialId: created.credentialId,
        challenge: "c2lnbmNoYWxs",
        origin: "https://ebay.fr/login"
      },
      { tab: { id: 1, url: "https://ebay.fr/login" }, url: "https://ebay.fr/login" }
    );

    expect(response?.ok).toBe(true);
    expect(response?.credentialId).toBe(created.credentialId);
    expect(typeof response?.signature).toBe("string");
    expect(typeof response?.authenticatorData).toBe("string");
  });

  it("PASSKEY_GET with an rpId that does not match the sender origin is refused by the handler", { timeout: 20000 }, async () => {
    setupMessageHandlers();

    const created = await dispatch(
      {
        type: "PASSKEY_CREATE",
        rpId: "ebay.fr",
        rpName: "eBay",
        userId: "dXNlcg",
        userName: "contact@madeincraft.fr",
        userDisplayName: "contact@madeincraft.fr",
        challenge: "Y2hhbGxlbmdl",
        origin: "https://ebay.fr/login"
      },
      { tab: { id: 1, url: "https://ebay.fr/login" }, url: "https://ebay.fr/login" }
    );
    expect(created?.ok).toBe(true);

    const response = await dispatch(
      {
        type: "PASSKEY_GET",
        rpId: "paypal.com",
        credentialId: created.credentialId,
        challenge: "c2lnbmNoYWxs",
        origin: "https://ebay.fr/login"
      },
      { tab: { id: 1, url: "https://ebay.fr/login" }, url: "https://ebay.fr/login" }
    );

    expect(response?.ok).toBe(false);
    expect(String(response?.error)).toMatch(/rpId does not match origin/i);
  });

  it("PASSKEY_DELETE from a content script stays forbidden (popup-only)", async () => {
    setupMessageHandlers();

    const response = await dispatch(
      { type: "PASSKEY_DELETE", credentialId: "abc" },
      { tab: { id: 1, url: "https://ebay.fr/login" }, url: "https://ebay.fr/login" }
    );

    expect(response?.ok).toBe(false);
    expect(response?.error).toBe("forbidden-from-content-script");
  });
});
