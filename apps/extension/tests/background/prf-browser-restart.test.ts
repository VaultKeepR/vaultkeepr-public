/**
 * Regression: after a Chrome update/restart, chrome.storage.session is cleared.
 * A hybrid vault restored through its PRF envelope must still open from the local
 * encrypted backup (sealed with the vault password, not with the PRF output) even
 * when the local PRF entry cache was never seeded.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromIpfs: vi.fn(), setIpfsGateways: vi.fn() }));
vi.mock("@vaultkeepr/sync", () => ({
  toVault: vi.fn(),
  detectPayloadFormat: vi.fn(),
  importBinary: vi.fn(),
  migrateLegacyPayload: vi.fn()
}));
vi.mock("@vaultkeepr/wallet-messages", () => ({ formatAutosaveDelegationMessage: vi.fn() }));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));
vi.mock("../../background-src/vault-sync.js", async () => {
  const actual = await vi.importActual<typeof import("../../background-src/vault-sync.js")>(
    "../../background-src/vault-sync.js"
  );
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

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { setupMessageHandlers } from "../../background-src/messaging.js";
import { encryptPasswordForPrf } from "../../lib/prf-password-crypto.js";
import { PRF_ENVELOPES_STORAGE_KEY } from "../../lib/prf-password-envelopes.js";
import { exportEncryptedVault } from "@vaultkeepr/core";

let mock: MockChrome;
let handlers: Array<(m: any, s: any, r: (x?: any) => void) => any> = [];
const CRED_A = "credA-restart";
const PRF_A = "aa".repeat(32);
const MASTER = "synthetic-master-password";
const ENTRIES = [
  { id: "e1", type: "login", title: "example.com", url: "", username: "u", password: "p" }
];

function dispatch(message: any): Promise<any> {
  return new Promise((resolve) => {
    handlers[0](
      message,
      { tab: { url: "chrome-extension://synthetic/popup.html" } },
      (response?: any) => resolve(response)
    );
  });
}

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  handlers = [];
  (mock.runtime.onMessage.addListener as any).mockImplementation((fn: any) => handlers.push(fn));
  const { setCachedPassword } = await import("../../background-src/storage.js");
  setCachedPassword(null as any);
  setupMessageHandlers();
});

describe("PASSKEY_PRF_UNLOCK after browser restart", () => {
  it("restores a hybrid vault from local backup when session and PRF entry cache are empty", async () => {
    const sealed = await encryptPasswordForPrf(MASTER, PRF_A, CRED_A);
    const backup = await exportEncryptedVault(
      { version: 1, createdAt: new Date().toISOString(), entries: ENTRIES, folders: [] } as any,
      MASTER
    );
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [{
        credentialId: CRED_A,
        prfSalt: "VkA",
        authenticatorType: "platform",
        deviceName: "synthetic",
        createdAt: "2026-12-15T00:00:00.000Z",
        lastUsedAt: null
      }],
      vaultKeeperPrfPasswordEnvelopes: { [CRED_A]: sealed },
      vaultKeeperPrfCachedPassword: sealed,
      vaultKeeperExtensionBackup: backup
    });
    // Chrome update wiped session storage; local has no vaultKeeperPrfCachedEntries.
    await mock.storage.session.clear();

    const res = await dispatch({
      type: "PASSKEY_PRF_UNLOCK",
      prfKey: PRF_A,
      credentialId: CRED_A
    });

    expect(res?.ok).toBe(true);
    expect(res?.entries).toEqual(ENTRIES);
    const session = await mock.storage.session.get(["vaultEntries", "vaultLocked"]);
    expect(session?.vaultLocked).toBe(false);
    expect(session?.vaultEntries).toEqual(ENTRIES);
    const local = await mock.storage.local.get("vaultKeeperPrfCachedEntries");
    expect(local?.vaultKeeperPrfCachedEntries).toEqual(ENTRIES);
  });
});
