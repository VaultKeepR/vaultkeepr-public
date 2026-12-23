












import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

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

import {
  installChromeMock,
  resetChromeMock,
  type MockChrome } from
"../helpers/chrome-mock.js";
import { setCachedPassword } from "../../background-src/storage.js";
import {
  scheduleBackupFromSession,
  saveLocalBackup,
  restoreIpfsMetadata } from
"../../background-src/vault-sync.js";
import {
  importEncryptedVault,
  isEncryptedExport } from
"@vaultkeepr/core";







const TEST_ARGON2 = { t: 1, m: 1024, p: 1 };

let mock: MockChrome;

beforeEach(() => {
  vi.useFakeTimers();
  mock = installChromeMock();
  resetChromeMock(mock);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("saveLocalBackup", () => {
  it("writes an encrypted vault-keeper-encrypted payload to local storage", { timeout: 15000 }, async () => {
    setCachedPassword("test-master-password");
    const entries = [
    {
      id: "1",
      url: "https://example.com",
      username: "alice",
      password: "secret123",
      totpSecret: "JBSWY3DPEHPK3PXP"
    }];


    await saveLocalBackup(entries, "test-master-password", TEST_ARGON2);

    const stored = mock.storage.local._store.vaultKeeperExtensionBackup as string;
    expect(typeof stored).toBe("string");
    expect(isEncryptedExport(stored)).toBe(true);
  });

  it("preserves totpSecret through encryption round-trip", { timeout: 15000 }, async () => {
    setCachedPassword("round-trip-pwd");
    const entries = [
    {
      id: "totp-1",
      url: "https://auth.example.com",
      username: "user@x.com",
      password: "pw",
      totpSecret: "JBSWY3DPEHPK3PXP"
    }];


    await saveLocalBackup(entries, "round-trip-pwd", TEST_ARGON2);
    const stored = mock.storage.local._store.vaultKeeperExtensionBackup as string;
    const { vault } = await importEncryptedVault(stored, "round-trip-pwd", TEST_ARGON2);

    expect(vault.entries).toHaveLength(1);
    expect(vault.entries[0].totpSecret).toBe("JBSWY3DPEHPK3PXP");
  });

  it("fails decrypt with the wrong password", { timeout: 15000 }, async () => {
    setCachedPassword("correct-pwd");
    const entries = [{ id: "1", url: "x", username: "u", password: "p" }];

    await saveLocalBackup(entries, "correct-pwd", TEST_ARGON2);
    const stored = mock.storage.local._store.vaultKeeperExtensionBackup as string;

    await expect(importEncryptedVault(stored, "wrong-pwd", TEST_ARGON2)).rejects.toThrow();
  });

  it("no-ops when password is missing", async () => {
    await saveLocalBackup([{ id: "1" }], "");
    expect(mock.storage.local._store.vaultKeeperExtensionBackup).toBeUndefined();

    await saveLocalBackup([{ id: "1" }], null as unknown as string);
    expect(mock.storage.local._store.vaultKeeperExtensionBackup).toBeUndefined();
  });

  it("no-ops when entries is not an array", async () => {
    await saveLocalBackup(null as unknown as never[], "some-pwd");
    expect(mock.storage.local._store.vaultKeeperExtensionBackup).toBeUndefined();
  });
});

describe("scheduleBackupFromSession", () => {
  it("debounces and writes encrypted backup 5s after the last call", { timeout: 20000 }, async () => {
    setCachedPassword("debounce-pwd");
    await mock.storage.session.set({
      vaultEntries: [
      { id: "1", url: "x", username: "u", password: "p", totpSecret: "JBSWY3DPEHPK3PXP" }]

    });

    scheduleBackupFromSession(TEST_ARGON2);
    scheduleBackupFromSession(TEST_ARGON2);
    scheduleBackupFromSession(TEST_ARGON2);

    expect(mock.storage.local._store.vaultKeeperExtensionBackup).toBeUndefined();


    await vi.advanceTimersByTimeAsync(5100);

    const stored = mock.storage.local._store.vaultKeeperExtensionBackup;
    expect(typeof stored).toBe("string");
    expect(isEncryptedExport(stored as string)).toBe(true);

    const { vault } = await importEncryptedVault(stored as string, "debounce-pwd", TEST_ARGON2);
    expect(vault.entries[0].totpSecret).toBe("JBSWY3DPEHPK3PXP");
  });

  it("does not write a backup if the password cache is empty", async () => {
    setCachedPassword(null);
    await mock.storage.session.set({
      vaultEntries: [{ id: "1", url: "x", username: "u", password: "p" }]
    });

    scheduleBackupFromSession();
    await vi.advanceTimersByTimeAsync(5100);

    expect(mock.storage.local._store.vaultKeeperExtensionBackup).toBeUndefined();
  });

  it("does not write a backup if session has no entries", async () => {
    setCachedPassword("no-entries-pwd");

    scheduleBackupFromSession();
    await vi.advanceTimersByTimeAsync(5100);

    expect(mock.storage.local._store.vaultKeeperExtensionBackup).toBeUndefined();
  });
});













describe("restoreIpfsMetadata — 3-way merge for documents & cloudFiles", () => {
  const ADDR = "0xABCDEF1234567890ABCDEF1234567890ABCDEF12";

  it("merges label edit (ext) with thumbnail edit (mobile) on the same document", async () => {
    const base = {
      id: "d1",
      type: "id_card",
      label: "old",
      blurredThumbnail: "thumbA",
      fragments: ["bafy1"],
      nonce: "00",
      originalSize: 1024,
      mimeType: "image/jpeg",
      addedAt: "2026-01-01T00:00:00Z",
      modifiedAt: 1_700_000_000_000
    };

    await mock.storage.local.set({
      vaultKeeperSecureDocuments: [
      { ...base, label: "renamed", modifiedAt: 1_700_000_000_100 }],


      [`vaultKeeperMergeBase_${ADDR.toLowerCase()}`]: {
        version: 4,
        entries: [],
        folders: [],
        documents: [base],
        cloudFiles: [],
        cloudFolders: []
      }
    });


    const remoteDec = {
      documents: [
      { ...base, blurredThumbnail: "thumbB", modifiedAt: 1_700_000_000_200 }]

    };

    await restoreIpfsMetadata(remoteDec, ADDR);

    const stored = mock.storage.local._store
        .vaultKeeperSecureDocuments as Array<Record<string, unknown>>;
    expect(stored).toHaveLength(1);

    expect(stored[0].label).toBe("renamed");
    expect(stored[0].blurredThumbnail).toBe("thumbB");
  });

  it("merges fileName edit (ext) with description edit (mobile) on the same cloudFile", async () => {
    const base = {
      id: "f1",
      category: "document",
      fileName: "old.pdf",
      description: "",
      fragments: ["bafy1"],
      nonce: "00",
      originalSize: 100,
      mimeType: "application/pdf",
      fragmentCount: 1,
      contentHash: "h1",
      addedAt: "2026-01-01T00:00:00Z",
      modifiedAt: 1_700_000_000_000
    };

    await mock.storage.local.set({
      vaultKeeperCloudFiles: [
      { ...base, fileName: "renamed.pdf", modifiedAt: 1_700_000_000_100 }],

      [`vaultKeeperMergeBase_${ADDR.toLowerCase()}`]: {
        version: 4,
        entries: [],
        folders: [],
        documents: [],
        cloudFiles: [base],
        cloudFolders: []
      }
    });

    const remoteDec = {
      cloudFiles: [
      { ...base, description: "updated", modifiedAt: 1_700_000_000_200 }]

    };

    await restoreIpfsMetadata(remoteDec, ADDR);

    const stored = mock.storage.local._store.vaultKeeperCloudFiles as Array<
      Record<string, unknown>>;

    expect(stored).toHaveLength(1);
    expect(stored[0].fileName).toBe("renamed.pdf");
    expect(stored[0].description).toBe("updated");
  });

  it("preserves local-only documents when remote has no documents", async () => {
    const localOnly = {
      id: "d-local",
      type: "id_card",
      label: "local-only",
      fragments: [],
      nonce: "00",
      blurredThumbnail: "",
      originalSize: 0,
      mimeType: "image/jpeg",
      addedAt: "2026-01-01T00:00:00Z",
      modifiedAt: 1_700_000_000_000
    };
    await mock.storage.local.set({
      vaultKeeperSecureDocuments: [localOnly]
    });

    await restoreIpfsMetadata({ documents: [] }, ADDR);

    const stored = mock.storage.local._store
        .vaultKeeperSecureDocuments as Array<Record<string, unknown>>;
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe("d-local");
  });

  it("respects deletion on remote when local is untouched", async () => {
    const base = {
      id: "d1",
      type: "id_card",
      label: "to-delete",
      fragments: ["bafy1"],
      nonce: "00",
      blurredThumbnail: "",
      originalSize: 0,
      mimeType: "image/jpeg",
      addedAt: "2026-01-01T00:00:00Z",
      modifiedAt: 1_700_000_000_000
    };
    await mock.storage.local.set({
      vaultKeeperSecureDocuments: [base],
      [`vaultKeeperMergeBase_${ADDR.toLowerCase()}`]: {
        version: 4,
        entries: [],
        folders: [],
        documents: [base],
        cloudFiles: [],
        cloudFolders: []
      }
    });


    await restoreIpfsMetadata({ documents: [] }, ADDR);

    const stored = mock.storage.local._store
        .vaultKeeperSecureDocuments as Array<Record<string, unknown>>;







    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe("d1");
  });

  it("no-op when walletAddress is missing (backward compat)", async () => {
    const base = {
      id: "d1",
      type: "id_card",
      label: "kept",
      fragments: [],
      nonce: "00",
      blurredThumbnail: "",
      originalSize: 0,
      mimeType: "image/jpeg",
      addedAt: "2026-01-01T00:00:00Z",
      modifiedAt: 1_700_000_000_000
    };
    await mock.storage.local.set({
      vaultKeeperSecureDocuments: [base]
    });

    await restoreIpfsMetadata({ documents: [base] }, null);



    const stored = mock.storage.local._store
        .vaultKeeperSecureDocuments as Array<Record<string, unknown>>;
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe("d1");
  });
});

describe("restoreIpfsMetadata — PRF credential reconciliation", () => {
  const CANONICAL_RP = "chrome-extension://test-extension-id";
  const TOMBSTONES_KEY = "vaultKeeperPrfCredentialTombstones";

  function cred(id: string, over: Record<string, unknown> = {}) {
    return {
      credentialId: id,
      prfSalt: `salt-${id}`,
      authenticatorType: "platform",
      deviceName: "Touch ID",
      createdAt: "2026-06-27T12:00:00.000Z",
      lastUsedAt: null,
      unavailableAt: null,
      passwordHash: "0".repeat(64),
      ...over
    };
  }

  it("keeps the replacement host-bound record and retires the stale legacy credential", async () => {
    const ts = Date.now() - 1_000;
    const newCred = cred("new-cred", {
      createdAt: "2026-12-20T18:15:46.038Z",
      rpId: CANONICAL_RP
    });
    const oldCred = cred("old-cred");
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [newCred],
      [TOMBSTONES_KEY]: { "old-cred": ts }
    });

    await restoreIpfsMetadata({ prfCredentials: [oldCred] }, null);

    const storedCreds = mock.storage.local._store.vaultKeeperPrfCredentials as any[];
    expect(storedCreds.map((c) => c.credentialId)).toEqual(["new-cred"]);
    expect(storedCreds[0].rpId).toBe(CANONICAL_RP);
    expect((mock.storage.local._store[TOMBSTONES_KEY] as any)["old-cred"]).toBe(ts);
  });

  it("does not let a stale legacy remote credential overwrite a pre-fix host-bound local profile", async () => {
    const newCred = cred("new-cred", { rpId: CANONICAL_RP });
    const oldCred = cred("old-cred");
    await mock.storage.local.set({ vaultKeeperPrfCredentials: [newCred] });

    await restoreIpfsMetadata({ prfCredentials: [oldCred] }, null);

    const storedCreds = mock.storage.local._store.vaultKeeperPrfCredentials as any[];
    expect(storedCreds.map((c) => c.credentialId)).toEqual(["new-cred"]);
    expect(storedCreds[0].rpId).toBe(CANONICAL_RP);
  });

  it("adds a genuinely new compatible credential from another device", async () => {
    const localCred = cred("local-cred", { rpId: CANONICAL_RP });
    const remoteCred = cred("remote-cred", {
      rpId: CANONICAL_RP,
      createdAt: "2026-12-20T19:00:00.000Z"
    });
    await mock.storage.local.set({ vaultKeeperPrfCredentials: [localCred] });

    await restoreIpfsMetadata({ prfCredentials: [remoteCred] }, null);

    const storedCreds = mock.storage.local._store.vaultKeeperPrfCredentials as any[];
    expect(storedCreds.map((c) => c.credentialId)).toEqual(["local-cred", "remote-cred"]);
    expect(storedCreds.every((c) => c.rpId === CANONICAL_RP)).toBe(true);
  });

  it("honors a remote tombstone and does not resurrect a deleted credential", async () => {
    const ts = Date.now() - 500;
    await mock.storage.local.set({
      vaultKeeperPrfCredentials: [cred("deleted-cred", { rpId: CANONICAL_RP })]
    });

    await restoreIpfsMetadata(
      {
        prfCredentials: [cred("deleted-cred", { rpId: CANONICAL_RP })],
        prfCredentialTombstones: { "deleted-cred": ts }
      },
      null
    );

    const storedCreds = mock.storage.local._store.vaultKeeperPrfCredentials as any[];
    expect(storedCreds).toEqual([]);
    expect((mock.storage.local._store[TOMBSTONES_KEY] as any)["deleted-cred"]).toBe(ts);
  });

  it("keeps local credentials when a legacy remote payload carries no PRF metadata", async () => {
    const localCred = cred("local-cred", { rpId: CANONICAL_RP });
    await mock.storage.local.set({ vaultKeeperPrfCredentials: [localCred] });

    await restoreIpfsMetadata({ documents: [] }, null);

    const storedCreds = mock.storage.local._store.vaultKeeperPrfCredentials as any[];
    expect(storedCreds.map((c) => c.credentialId)).toEqual(["local-cred"]);
    expect(storedCreds[0].rpId).toBe(CANONICAL_RP);
  });

  it("syncs a legacy remote list onto an empty profile (unobservable historical deletion)", async () => {
    const oldCred = cred("old-cred");
    await restoreIpfsMetadata({ prfCredentials: [oldCred] }, null);
    const storedCreds = mock.storage.local._store.vaultKeeperPrfCredentials as any[];
    expect(storedCreds.map((c) => c.credentialId)).toEqual(["old-cred"]);
    expect(storedCreds[0].rpId).toBeUndefined();
  });
});