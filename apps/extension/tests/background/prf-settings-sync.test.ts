/**
 * Regression coverage — VK-CHROME-R2-SETTINGS-SYNC-FIX-20261220.
 *
 * Synthetic fixtures only: no real profile, credential, vault or service.
 * Drives the real extension handlers and sync path with a stale remote snapshot
 * that still contains the replaced credential metadata.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromIpfs: vi.fn(),
  setIpfsGateways: vi.fn()
}));
vi.mock("@vaultkeepr/wallet-messages", () => ({
  formatAutosaveDelegationMessage: vi.fn()
}));
vi.mock("@automerge/automerge", () => ({
  initAutomergeAsync: vi.fn()
}));
vi.mock("@vaultkeepr/sync", () => ({
  toVault: vi.fn(),
  detectPayloadFormat: vi.fn(() => "json"),
  importBinary: vi.fn(),
  migrateLegacyPayload: vi.fn(),
  purgeTombstones: vi.fn((doc: unknown) => doc)
}));
vi.mock("../../background-src/vault-sync.js", async () => {
  const actual = await vi.importActual<typeof import("../../background-src/vault-sync.js")>(
    "../../background-src/vault-sync.js"
  );
  return {
    ...actual,
    scheduleIpfsUpload: vi.fn()
  };
});

import { fetchFromIpfs } from "@vaultkeepr/ipfs";
import {
  deriveKeyFromPasswordArgon2,
  encryptVault,
  serializeVault,
  parseVault,
  PAYLOAD_VERSION_CURRENT
} from "@vaultkeepr/core";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import {
  installChromeMock,
  resetChromeMock,
  type MockChrome
} from "../helpers/chrome-mock.js";
import { setupMessageHandlers } from "../../background-src/messaging.js";
import {
  cacheSecretKeyInSession,
  setCachedPassword
} from "../../background-src/storage.js";
import {
  decryptPasswordFromPrf,
  encryptPasswordForPrf
} from "../../lib/prf-password-crypto.js";
import { PRF_ENVELOPES_STORAGE_KEY } from "../../lib/prf-password-envelopes.js";
import { classifyPrfCredential } from "../../popup-src/src/lib/prfPasskeyState.js";
import {
  scheduleIpfsUpload,
  buildVaultJson,
  restoreIpfsMetadata
} from "../../background-src/vault-sync.js";

const CANONICAL_RP = "chrome-extension://test-extension-id";
const OLD_CRED_ID = "T0xELUNSRUQtMjAyNjA2Mjctc3ludGhldGlj";
const NEW_CRED_ID = "TkVXLUNSRUQtMjAyNjEyMjAtc3ludGhldGlj";
const OTHER_CRED_ID = "T0hFUlVOUkVEVkktMjAyNjEyMjAtc3ludGhldGlj";
const OLD_DATE = "2026-06-27T12:00:00.000Z";
const PRF_OLD = "11".repeat(32);
const PRF_NEW = "22".repeat(32);
const PRF_OTHER = "33".repeat(32);
const MASTER = "synthetic-master-password";
const SK = "0123456789abcdef".repeat(4);
const OLD_CID = "bafy-synthetic-old-remote-snapshot";
const TOMBSTONES_KEY = "vaultKeeperPrfCredentialTombstones";
const ENTRIES = [
  {
    id: "entry-synthetic-1",
    type: "login",
    title: "Synthetic Example",
    url: "https://example.invalid",
    username: "synthetic-user",
    password: "synthetic-value"
  }
];

const OLD_CRED = {
  credentialId: OLD_CRED_ID,
  prfSalt: "old-synthetic-salt",
  authenticatorType: "platform",
  deviceName: "Touch ID",
  createdAt: OLD_DATE,
  lastUsedAt: null,
  unavailableAt: null,
  passwordHash: "0".repeat(64)
};
const NEW_CRED = {
  credentialId: NEW_CRED_ID,
  prfSalt: "new-synthetic-salt",
  authenticatorType: "platform",
  deviceName: "Touch ID",
  createdAt: "2026-12-20T18:15:46.038Z",
  lastUsedAt: null,
  unavailableAt: null,
  rpId: CANONICAL_RP,
  passwordHash: "0".repeat(64)
};
const OTHER_CRED = {
  credentialId: OTHER_CRED_ID,
  prfSalt: "other-synthetic-salt",
  authenticatorType: "platform",
  deviceName: "Other device",
  createdAt: "2026-12-20T19:00:00.000Z",
  lastUsedAt: null,
  unavailableAt: null,
  rpId: CANONICAL_RP,
  passwordHash: "0".repeat(64)
};

let mock: MockChrome;
let handlers: Array<(m: any, s: any, r: (x?: any) => void) => any> = [];
let fetchSpy: ReturnType<typeof vi.fn>;

function dispatch(message: any): Promise<any> {
  return new Promise((resolve) => {
    handlers[0](
      message,
      { tab: { url: "chrome-extension://test-extension-id/popup.html" } },
      (response?: any) => resolve(response)
    );
  });
}

async function clearRateLimit() {
  await mock.storage.local.remove([
    "vaultKeeperUnlockAttempts",
    "vaultKeeperUnlockLockout"
  ]);
  await mock.storage.session.remove(["vaultKeeperUnlockAttempts"]);
}

async function storedCreds(): Promise<any[]> {
  const data = await mock.storage.local.get("vaultKeeperPrfCredentials");
  return data?.vaultKeeperPrfCredentials || [];
}

async function storedEnvelopes(): Promise<Record<string, any>> {
  const data = await mock.storage.local.get(PRF_ENVELOPES_STORAGE_KEY);
  return data?.[PRF_ENVELOPES_STORAGE_KEY] || {};
}

async function storedTombstones(): Promise<Record<string, number>> {
  const data = await mock.storage.local.get(TOMBSTONES_KEY);
  return data?.[TOMBSTONES_KEY] || {};
}

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  handlers = [];
  (mock.runtime.onMessage.addListener as any).mockImplementation((fn: any) =>
    handlers.push(fn)
  );
  vi.mocked(scheduleIpfsUpload).mockClear();
  vi.mocked(fetchFromIpfs).mockReset();
  setCachedPassword(MASTER);
  await cacheSecretKeyInSession(SK);
  await mock.storage.session.set({ vaultEntries: ENTRIES, vaultLocked: false });
  setupMessageHandlers();
  await clearRateLimit();
  fetchSpy = vi.fn(async (input: any) => {
    const url = String(input);
    if (url.includes("config.json")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ vaultAppUrl: "https://app.test" })
      };
    }
    if (url.includes("/api/vault-cid")) {
      return { ok: true, status: 200, json: async () => ({ cid: OLD_CID }) };
    }
    if (url.includes("/api/premium")) {
      return { ok: true, status: 200, json: async () => ({}) };
    }
    throw new Error("unexpected external fetch in synthetic test: " + url);
  });
  vi.stubGlobal("fetch", fetchSpy);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PRF settings sync repair", () => {
  it(
    "keeps replaced credentials retired through the real unlock sync path and still merges compatible new records",
    { timeout: 180000 },
    async () => {
      const oldEnvelope = await encryptPasswordForPrf(MASTER, PRF_OLD, OLD_CRED_ID);
      await mock.storage.local.set({
        vaultKeeperPrfCredentials: [{ ...OLD_CRED }],
        [PRF_ENVELOPES_STORAGE_KEY]: { [OLD_CRED_ID]: oldEnvelope }
      });

      const salt = hexToBytes("07".repeat(32));
      const remoteKey = await deriveKeyFromPasswordArgon2(SK, salt);
      const makeRaw = (vault: any, updatedAt: string) => {
        const encrypted = encryptVault(serializeVault(vault), remoteKey, {
          wipeKeyAfterUse: false
        });
        return JSON.stringify({
          ciphertext: encrypted.ciphertext,
          nonce: encrypted.nonce,
          salt: bytesToHex(salt),
          commitment: encrypted.commitment,
          version: PAYLOAD_VERSION_CURRENT,
          updatedAt: Date.parse(updatedAt)
        });
      };
      const rawOld = makeRaw(
        {
          version: 1,
          createdAt: OLD_DATE,
          entries: ENTRIES,
          folders: [],
          prfCredentials: [{ ...OLD_CRED }]
        },
        "2026-12-19T08:00:00.000Z"
      );
      vi.mocked(fetchFromIpfs).mockResolvedValue(rawOld);

      const enrollRes = await dispatch({
        type: "PASSKEY_PRF_ENROLL",
        credentialId: NEW_CRED_ID,
        prfSalt: "new-synthetic-salt",
        prfKey: PRF_NEW,
        authenticatorType: "platform",
        deviceName: "Touch ID",
        replaceCredentialIds: [OLD_CRED_ID]
      });
      expect(enrollRes).toEqual({ ok: true });
      expect(scheduleIpfsUpload).toHaveBeenCalledTimes(1);

      const credsBefore = await storedCreds();
      expect(credsBefore.map((c) => c.credentialId)).toEqual([NEW_CRED_ID]);
      expect(credsBefore[0].rpId).toBe(CANONICAL_RP);
      expect(classifyPrfCredential(credsBefore[0], CANONICAL_RP)).toBe("usable");
      expect(Object.keys(await storedEnvelopes())).toEqual([NEW_CRED_ID]);
      const tombstonesBefore = await storedTombstones();
      expect(typeof tombstonesBefore[OLD_CRED_ID]).toBe("number");

      const published = parseVault(await buildVaultJson(ENTRIES));
      expect(published.prfCredentials?.map((c) => c.credentialId)).toEqual([NEW_CRED_ID]);
      expect(published.prfCredentials?.[0].rpId).toBe(CANONICAL_RP);
      expect(published.prfCredentialTombstones?.[OLD_CRED_ID]).toBe(
        tombstonesBefore[OLD_CRED_ID]
      );

      // Simulate reload: session storage clears, local credentials/envelopes/tombstones survive.
      await mock.storage.session.clear();
      await clearRateLimit();

      const unlockRes = await dispatch({
        type: "PASSKEY_PRF_UNLOCK",
        credentialId: NEW_CRED_ID,
        prfKey: PRF_NEW
      });
      expect(unlockRes.ok).toBe(true);
      expect(fetchFromIpfs).toHaveBeenCalledWith(OLD_CID);

      const credsAfter = await storedCreds();
      expect(credsAfter.map((c) => c.credentialId)).toEqual([NEW_CRED_ID]);
      expect(credsAfter[0].rpId).toBe(CANONICAL_RP);
      expect(classifyPrfCredential(credsAfter[0], CANONICAL_RP)).toBe("usable");
      expect((await storedTombstones())[OLD_CRED_ID]).toBe(tombstonesBefore[OLD_CRED_ID]);
      const envelopesAfter = await storedEnvelopes();
      expect(Object.keys(envelopesAfter)).toEqual([NEW_CRED_ID]);
      expect(
        await decryptPasswordFromPrf(envelopesAfter[NEW_CRED_ID], PRF_NEW, NEW_CRED_ID)
      ).toBe(MASTER);

      // Out-of-order repeated stale pull keeps the replaced credential retired.
      const { pollCidAndSyncFromTab } = await import("../../background-src/vault-sync.js");
      const repeated = await pollCidAndSyncFromTab({ manual: true });
      expect(repeated?.ok).toBe(true);
      expect((await storedCreds()).map((c) => c.credentialId)).toEqual([NEW_CRED_ID]);
      expect((await storedTombstones())[OLD_CRED_ID]).toBe(tombstonesBefore[OLD_CRED_ID]);

      // A stale snapshot also carrying a genuinely new compatible record still syncs it,
      // while continuing to suppress the retired legacy record.
      const rawMixed = makeRaw(
        {
          version: 1,
          createdAt: OLD_DATE,
          entries: ENTRIES,
          folders: [],
          prfCredentials: [OLD_CRED, NEW_CRED, OTHER_CRED]
        },
        "2026-12-20T19:05:00.000Z"
      );
      vi.mocked(fetchFromIpfs).mockResolvedValue(rawMixed);
      const mixedPull = await pollCidAndSyncFromTab({ manual: true });
      expect(mixedPull?.ok).toBe(true);
      const credsMixed = await storedCreds();
      expect(credsMixed.map((c) => c.credentialId)).toEqual([NEW_CRED_ID, OTHER_CRED_ID]);
      expect(credsMixed.every((c) => c.rpId === CANONICAL_RP)).toBe(true);
      expect((await storedTombstones())[OLD_CRED_ID]).toBe(tombstonesBefore[OLD_CRED_ID]);

      const deleteRes = await dispatch({
        type: "PASSKEY_PRF_DELETE",
        credentialId: NEW_CRED_ID
      });
      expect(deleteRes).toEqual({ ok: true });
      const deleteTombstone = (await storedTombstones())[NEW_CRED_ID];
      expect(typeof deleteTombstone).toBe("number");

      // A stale pull carrying the deleted credential keeps it retired but still
      // syncs the other compatible credential.
      vi.mocked(fetchFromIpfs).mockResolvedValue(rawMixed);
      const afterDeletePull = await pollCidAndSyncFromTab({ manual: true });
      expect(afterDeletePull?.ok).toBe(true);
      expect((await storedCreds()).map((c) => c.credentialId)).toEqual([OTHER_CRED_ID]);
      expect((await storedTombstones())[NEW_CRED_ID]).toBe(deleteTombstone);
      expect((await storedTombstones())[OLD_CRED_ID]).toBe(tombstonesBefore[OLD_CRED_ID]);
      expect(fetchSpy).toHaveBeenCalled();
    }
  );

  it("records a tombstone on explicit delete, removes only that envelope, and resists a stale restore", async () => {
    await dispatch({
      type: "PASSKEY_PRF_ENROLL",
      credentialId: NEW_CRED_ID,
      prfSalt: "new-synthetic-salt",
      prfKey: PRF_NEW,
      authenticatorType: "platform",
      deviceName: "Touch ID"
    });
    await dispatch({
      type: "PASSKEY_PRF_ENROLL",
      credentialId: OTHER_CRED_ID,
      prfSalt: "other-synthetic-salt",
      prfKey: PRF_OTHER,
      authenticatorType: "platform",
      deviceName: "Other device"
    });
    vi.mocked(scheduleIpfsUpload).mockClear();

    const deleteRes = await dispatch({
      type: "PASSKEY_PRF_DELETE",
      credentialId: NEW_CRED_ID
    });
    expect(deleteRes).toEqual({ ok: true });
    expect(scheduleIpfsUpload).toHaveBeenCalledTimes(1);
    expect((await storedCreds()).map((c) => c.credentialId)).toEqual([OTHER_CRED_ID]);
    const envelopes = await storedEnvelopes();
    expect(Object.keys(envelopes)).toEqual([OTHER_CRED_ID]);
    expect(
      await decryptPasswordFromPrf(envelopes[OTHER_CRED_ID], PRF_OTHER, OTHER_CRED_ID)
    ).toBe(MASTER);
    const tombstones = await storedTombstones();
    expect(typeof tombstones[NEW_CRED_ID]).toBe("number");

    const published = parseVault(await buildVaultJson(ENTRIES));
    expect(published.prfCredentials?.map((c) => c.credentialId)).toEqual([OTHER_CRED_ID]);
    expect(published.prfCredentialTombstones?.[NEW_CRED_ID]).toBe(tombstones[NEW_CRED_ID]);

    await restoreIpfsMetadata({ prfCredentials: [{ ...NEW_CRED }] }, null);
    expect((await storedCreds()).map((c) => c.credentialId)).toEqual([OTHER_CRED_ID]);
    expect((await storedTombstones())[NEW_CRED_ID]).toBe(tombstones[NEW_CRED_ID]);
  });
});
