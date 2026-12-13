/**
 * Regression coverage — VK-EXT-1813-PRF-FIX-2026-12-13
 *
 * Covers the two-passkey unlock defect: `PASSKEY_PRF_ENROLL` re-sealed the single cached
 * password blob on the newest credential while `PASSKEY_PRF_UNLOCK` always decrypted with
 * `credentials[0]`, so a profile with two properly enrolled passkeys failed with
 * "PRF unlock failed" after a reload.
 *
 * Synthetic fixtures only: no real profile, credential or vault data.
 */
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
import {
  encryptPasswordForPrf,
  decryptPasswordFromPrf } from
"../../lib/prf-password-crypto.js";
import { PRF_ENVELOPES_STORAGE_KEY } from "../../lib/prf-password-envelopes.js";

let mock: MockChrome;
let handlers: Array<(m: any, s: any, r: (x?: any) => void) => any> = [];

const CRED_A = "credA-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const CRED_B = "credB-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const CRED_UNKNOWN = "credC-ccccccccccccccccccccccccccccccccccc";
const PRF_A = "aa".repeat(32);
const PRF_B = "bb".repeat(32);
const MASTER = "synthetic-master-password";

const ENTRIES = [
  { id: "e1", type: "login", title: "example.com", username: "u", password: "p" }];


function cred(id: string) {
  return {
    credentialId: id,
    prfSalt: "Vk" + id,
    authenticatorType: "platform",
    deviceName: "synthetic",
    createdAt: "2026-12-13T00:00:00.000Z",
    lastUsedAt: null
  };
}

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  handlers = [];
  (mock.runtime.onMessage.addListener as any).mockImplementation(
    (fn: any) => handlers.push(fn)
  );
  const { setCachedPassword } = await import("../../background-src/storage.js");
  // Enrollment refuses to run on a locked vault by design: the vault is unlocked here,
  // so the session holds the entry list it caches for the passkey.
  setCachedPassword(MASTER);
  await mock.storage.session.set({ vaultEntries: ENTRIES, vaultLocked: false });
  setupMessageHandlers?.();
});

function dispatch(message: any): Promise<any> {
  return new Promise((resolve) => {
    handlers[0](
      message,
      { tab: { url: "chrome-extension://synthetic/popup.html" } },
      (response?: any) => resolve(response)
    );
  });
}

async function clearRateLimit() {
  await mock.storage.local.remove([
  "vaultKeeperUnlockAttempts",
  "vaultKeeperUnlockLockout"]);

  await mock.storage.session.remove(["vaultKeeperUnlockAttempts"]);
}

async function prfUnlock(prfKey?: string, credentialId?: string) {
  await clearRateLimit();
  const message: any = { type: "PASSKEY_PRF_UNLOCK" };
  if (prfKey) message.prfKey = prfKey;
  if (credentialId) message.credentialId = credentialId;
  return dispatch(message);
}

function prfEnroll(credentialId: string, prfKey?: string) {
  const message: any = {
    type: "PASSKEY_PRF_ENROLL",
    credentialId,
    prfSalt: "Vk" + credentialId,
    authenticatorType: "platform",
    deviceName: "synthetic"
  };
  if (prfKey) message.prfKey = prfKey;
  return dispatch(message);
}

/** Simulates a browser reload: session storage is gone, local storage survives. */
async function reload() {
  await mock.storage.session.clear();
}

async function storedCreds() {
  const data = await mock.storage.local.get("vaultKeeperPrfCredentials");
  return data?.vaultKeeperPrfCredentials || [];
}

async function storedEnvelopes() {
  const data = await mock.storage.local.get(PRF_ENVELOPES_STORAGE_KEY);
  return data?.[PRF_ENVELOPES_STORAGE_KEY] || {};
}

describe("PASSKEY_PRF_ENROLL — credential bound envelopes", () => {
  it("enrolls a second passkey without invalidating the first", async () => {
    await prfEnroll(CRED_A, PRF_A);
    await prfEnroll(CRED_B, PRF_B);

    const creds = await storedCreds();
    expect(creds.map((c: any) => c.credentialId)).toEqual([CRED_A, CRED_B]);

    const envelopes = await storedEnvelopes();
    expect(Object.keys(envelopes).sort()).toEqual([CRED_A, CRED_B].sort());
    // Each envelope opens with its own credential only.
    expect(await decryptPasswordFromPrf(envelopes[CRED_A], PRF_A, CRED_A)).
    toBe(MASTER);
    expect(await decryptPasswordFromPrf(envelopes[CRED_B], PRF_B, CRED_B)).
    toBe(MASTER);
    await expect(
      decryptPasswordFromPrf(envelopes[CRED_B], PRF_A, CRED_B)
    ).rejects.toBeTruthy();
  });

  it("refuses enrollment without the credential's PRF output and stores nothing", async () => {
    const res = await prfEnroll(CRED_A);

    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/PRF/);
    expect(await storedCreds()).toEqual([]);
    expect(await storedEnvelopes()).toEqual({});
    const cached = await mock.storage.local.get("vaultKeeperPrfCachedPassword");
    expect(cached?.vaultKeeperPrfCachedPassword).toBeUndefined();
  });

  it("does not change the vault password hash of an existing credential", async () => {
    await prfEnroll(CRED_A, PRF_A);
    const before = (await storedCreds())[0].passwordHash;
    await prfEnroll(CRED_B, PRF_B);
    expect((await storedCreds())[0].passwordHash).toBe(before);
  });
});

describe("PASSKEY_PRF_UNLOCK — one envelope per credential", () => {
  it("unlocks with either of two enrolled passkeys after a reload", async () => {
    await prfEnroll(CRED_A, PRF_A);
    await prfEnroll(CRED_B, PRF_B);
    await reload();

    const withB = await prfUnlock(PRF_B, CRED_B);
    expect(withB.ok).toBe(true);
    expect(withB.entries.length).toBe(ENTRIES.length);

    await reload();
    const withA = await prfUnlock(PRF_A, CRED_A);
    expect(withA.ok).toBe(true);
    expect(withA.entries.length).toBe(ENTRIES.length);
  });

  it("unlocks twice in a row with the same passkey", async () => {
    await prfEnroll(CRED_A, PRF_A);
    await reload();
    expect((await prfUnlock(PRF_A, CRED_A)).ok).toBe(true);
    await reload();
    expect((await prfUnlock(PRF_A, CRED_A)).ok).toBe(true);
  });

  it("keeps single passkey profiles working (legacy blob, no envelope map)", async () => {
    const legacyBlob = await encryptPasswordForPrf(MASTER, PRF_A, CRED_A);
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [cred(CRED_A)],
      vaultKeeperPrfCachedEntries: ENTRIES,
      vaultKeeperPrfCachedPassword: legacyBlob,
      vaultKeeperVaultMode: "prf-only"
    });

    const res = await prfUnlock(PRF_A, CRED_A);
    expect(res.ok).toBe(true);
    // The legacy blob is adopted into the envelope map, untouched.
    const envelopes = await storedEnvelopes();
    expect(envelopes[CRED_A]).toBe(legacyBlob);
  });

  it("keeps a profile written by 1.8.13 recoverable with the passkey that sealed it", async () => {
    // Exact 1.8.13 shape: two credentials, single blob sealed on the second one.
    const blob = await encryptPasswordForPrf(MASTER, PRF_B, CRED_B);
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [cred(CRED_A), cred(CRED_B)],
      vaultKeeperPrfCachedEntries: ENTRIES,
      vaultKeeperPrfCachedPassword: blob,
      vaultKeeperVaultMode: "prf-only"
    });

    const withB = await prfUnlock(PRF_B, CRED_B);
    expect(withB.ok).toBe(true);
    expect(withB.entries.length).toBe(ENTRIES.length);

    // Nothing was destroyed: both credentials are still enrolled.
    const creds = await storedCreds();
    expect(creds.map((c: any) => c.credentialId)).toEqual([CRED_A, CRED_B]);
    const cachedEntries = await mock.storage.local.get(
      "vaultKeeperPrfCachedEntries"
    );
    expect(cachedEntries.vaultKeeperPrfCachedEntries).toEqual(ENTRIES);
  });

  it("fails closed when the presented passkey does not match the stored material", async () => {
    const blob = await encryptPasswordForPrf(MASTER, PRF_B, CRED_B);
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [cred(CRED_A), cred(CRED_B)],
      vaultKeeperPrfCachedEntries: ENTRIES,
      vaultKeeperPrfCachedPassword: blob,
      vaultKeeperPrfCachedEntriesLocal: ENTRIES,
      vaultKeeperVaultMode: "prf-only"
    });

    // A's PRF output cannot open B's envelope, and the cached entry list is not enough.
    const withA = await prfUnlock(PRF_A, CRED_A);
    expect(withA.ok).toBe(false);
    expect(withA.entries).toBeUndefined();
    expect(withA.error).toMatch(/no stored prf password envelope/i);
    // The failure did not delete or re-seal anything.
    expect(await storedEnvelopes()).toEqual({});
  });

  it("refuses to guess a credential when several are enrolled", async () => {
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [cred(CRED_A), cred(CRED_B)],
      vaultKeeperPrfCachedEntries: ENTRIES,
      vaultKeeperPrfCachedPassword: await encryptPasswordForPrf(
        MASTER,
        PRF_A,
        CRED_A
      ),
      vaultKeeperVaultMode: "prf-only"
    });

    const res = await prfUnlock(PRF_A);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/not identified/i);
  });

  it("refuses an unknown credential id", async () => {
    const blob = await encryptPasswordForPrf(MASTER, PRF_A, CRED_A);
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [cred(CRED_A)],
      vaultKeeperPrfCachedEntries: ENTRIES,
      vaultKeeperPrfCachedPassword: blob,
      vaultKeeperVaultMode: "prf-only"
    });

    const res = await prfUnlock(PRF_A, CRED_UNKNOWN);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/not enrolled for this vault/i);
  });

  it("still fails closed on a wrong PRF output with a single credential", async () => {
    const blob = await encryptPasswordForPrf(MASTER, PRF_A, CRED_A);
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [cred(CRED_A)],
      vaultKeeperPrfCachedEntries: ENTRIES,
      vaultKeeperPrfCachedPassword: blob,
      vaultKeeperVaultMode: "prf-only"
    });

    const res = await prfUnlock(PRF_B, CRED_A);
    expect(res.ok).toBe(false);
    expect(res.entries).toBeUndefined();
  });

  it("keeps a legacy v1 envelope (no kid) openable", async () => {
    // Format written before credential binding existed: no kid, no additional data.
    const legacyV1 = await encryptPasswordForPrf(
      MASTER,
      PRF_A,
      undefined as any
    );
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [cred(CRED_A)],
      vaultKeeperPrfCachedEntries: ENTRIES,
      vaultKeeperPrfCachedPassword: legacyV1,
      vaultKeeperVaultMode: "prf-only"
    });

    const res = await prfUnlock(PRF_A, CRED_A);
    expect(res.ok).toBe(true);
    expect(res.entries.length).toBe(ENTRIES.length);
  });

  it("recovers a 1.8.13 profile with the sealing passkey after a failed attempt with the other", async () => {
    const blob = await encryptPasswordForPrf(MASTER, PRF_B, CRED_B);
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [cred(CRED_A), cred(CRED_B)],
      vaultKeeperPrfCachedEntries: ENTRIES,
      vaultKeeperPrfCachedPassword: blob,
      vaultKeeperVaultMode: "prf-only"
    });

    expect((await prfUnlock(PRF_A, CRED_A)).ok).toBe(false);

    const recovered = await prfUnlock(PRF_B, CRED_B);
    expect(recovered.ok).toBe(true);
    expect(recovered.entries).toEqual(ENTRIES);
    // Passkey A is still enrolled and its credential entry is untouched.
    const creds = await storedCreds();
    expect(creds.map((c: any) => c.credentialId)).toEqual([CRED_A, CRED_B]);
  });

  it("drops only the deleted credential's envelope", async () => {
    await prfEnroll(CRED_A, PRF_A);
    await prfEnroll(CRED_B, PRF_B);

    const del = await dispatch({
      type: "PASSKEY_PRF_DELETE",
      credentialId: CRED_B
    });
    expect(del.ok).toBe(true);

    const envelopes = await storedEnvelopes();
    expect(Object.keys(envelopes)).toEqual([CRED_A]);

    await reload();
    expect((await prfUnlock(PRF_A, CRED_A)).ok).toBe(true);
  });
});
