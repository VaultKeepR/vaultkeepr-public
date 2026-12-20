/**
 * Regression coverage — VK-EXT-PASSKEY-RELOAD-20261215
 *
 * Enrollment must remember the canonical extension relying party and clear failures.
 * A legacy failed-attempt marker never deletes vault data or the envelope, and a later
 * successful unlock clears it. Explicit re-enrollment replaces the previous credential
 * and its envelope instead of accumulating duplicates.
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
    pollCidFromTab: vi.fn().mockResolvedValue(undefined),
    pollCidAndSyncFromTab: vi.fn().mockResolvedValue(undefined),
    uploadToIpfsViaApi: vi.fn().mockResolvedValue({ ok: true, cid: "fake-cid" }),
    scheduleIpfsUpload: vi.fn(),
    scheduleBackupFromSession: vi.fn()
  };
});

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { setupMessageHandlers } from "../../background-src/messaging.js";
import { PRF_ENVELOPES_STORAGE_KEY } from "../../lib/prf-password-envelopes.js";

let mock: MockChrome;
let handlers: Array<(m: any, s: any, r: (x?: any) => void) => any> = [];
const CRED_A = "credA-reload";
const CRED_B = "credB-reload";
const PRF_A = "aa".repeat(32);
const PRF_B = "bb".repeat(32);
const MASTER = "synthetic-master-password";
const CANONICAL_RP = "chrome-extension://test-extension-id";
const ENTRIES = [
  { id: "e1", type: "login", title: "example.com", username: "u", password: "p" }
];

function dispatch(message: any): Promise<any> {
  return new Promise((resolve) => {
    handlers[0](
      message,
      { tab: { url: "chrome-extension://test-extension-id/popup.html" } },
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
  setCachedPassword(MASTER);
  await mock.storage.session.set({ vaultEntries: ENTRIES, vaultLocked: false });
  setupMessageHandlers();
});

function enroll(credentialId: string, prfKey: string, extra: Record<string, unknown> = {}) {
  return dispatch({
    type: "PASSKEY_PRF_ENROLL",
    credentialId,
    prfSalt: "Vk" + credentialId,
    prfKey,
    authenticatorType: "platform",
    deviceName: "Touch ID",
    ...extra
  });
}

async function storedCreds(): Promise<any[]> {
  const data = await mock.storage.local.get("vaultKeeperPrfCredentials");
  return data?.vaultKeeperPrfCredentials || [];
}

async function storedEnvelopes(): Promise<Record<string, unknown>> {
  const data = await mock.storage.local.get(PRF_ENVELOPES_STORAGE_KEY);
  return data?.[PRF_ENVELOPES_STORAGE_KEY] || {};
}

async function clearRateLimit() {
  await mock.storage.local.remove(["vaultKeeperUnlockAttempts", "vaultKeeperUnlockLockout"]);
  await mock.storage.session.remove(["vaultKeeperUnlockAttempts"]);
}

describe("PRF enrollment and reload state", () => {
  it("stores the canonical extension RP ID and clears any failure marker", async () => {
    const res = await enroll(CRED_A, PRF_A);
    expect(res.ok).toBe(true);
    const creds = await storedCreds();
    expect(creds).toHaveLength(1);
    expect(creds[0].rpId).toBe(CANONICAL_RP);
    expect(creds[0].unavailableAt ?? null).toBeNull();
  });

  it("replaces explicitly named old credentials and their envelopes without duplicates", async () => {
    await enroll(CRED_A, PRF_A);
    const res = await enroll(CRED_B, PRF_B, { replaceCredentialIds: [CRED_A] });
    expect(res.ok).toBe(true);

    const creds = await storedCreds();
    expect(creds.map((c) => c.credentialId)).toEqual([CRED_B]);
    expect(Object.keys(await storedEnvelopes())).toEqual([CRED_B]);
  });

  it("clears a legacy failed-attempt marker on a successful unlock and preserves the envelope", async () => {
    await enroll(CRED_A, PRF_A);
    const enrolled = await storedCreds();
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: enrolled.map((c) => ({
        ...c,
        unavailableAt: "2026-12-15T16:00:00.000Z"
      }))
    });
    await mock.storage.session.clear();

    await clearRateLimit();
    const unlocked = await dispatch({
      type: "PASSKEY_PRF_UNLOCK",
      prfKey: PRF_A,
      credentialId: CRED_A
    });
    expect(unlocked.ok).toBe(true);
    const creds = await storedCreds();
    expect(creds[0].credentialId).toBe(CRED_A);
    expect(creds[0].unavailableAt ?? null).toBeNull();
    expect(typeof creds[0].lastUsedAt).toBe("string");
    expect(creds[0].rpId).toBe(CANONICAL_RP);
    expect(await storedEnvelopes()).toHaveProperty(CRED_A);
  });
});
