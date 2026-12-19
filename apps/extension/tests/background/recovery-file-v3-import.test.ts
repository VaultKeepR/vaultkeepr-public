import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  installChromeMock,
  resetChromeMock,
  type MockChrome } from
"../helpers/chrome-mock.js";
import { setupMessageHandlers } from "../../background-src/messaging.js";
import {
  exportEncryptedVault,
  exportEncryptedVaultWithRecovery } from
"@vaultkeepr/core";

/**
 * A version 3 backup file is a version 2 payload plus a recovery slot: the vault stays sealed with
 * the vault password, and a second envelope sealed with the backup password carries that password.
 * On a device with no vault, the user taps the backup password, so the restore path must keep the
 * *recovered* vault password, not the typed one: anything else would re-seal the vault under the
 * backup password on the next save.
 */

const TEST_ARGON2 = { t: 1, m: 1024, p: 1 };
const VAULT_PASSWORD = "vault-password-for-the-file-1";
const BACKUP_PASSWORD = "backup-password-for-the-file-1";
const CACHED_PASSWORD_KEY = "vaultKeeperCachedPassword";

let mock: MockChrome;
type MessageHandler = (
message: any,
sender: any,
sendResponse: (response?: any) => void)
=> boolean | void;

let handlers: MessageHandler[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  mock = installChromeMock();
  resetChromeMock(mock);
  handlers = [];
  (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).
  mockImplementation((fn: MessageHandler) => handlers.push(fn));
  setupMessageHandlers();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.resetModules();
});

async function dispatchMessage(message: any): Promise<any> {
  return new Promise((resolve) => {
    for (const h of handlers) {
      const r = h(message, {}, (resp) => resolve(resp));
      if (r === true) return;
    }
    resolve(undefined);
  });
}

async function flush() {
  for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);
}

async function seedRecoveryFile() {
  const now = new Date().toISOString();
  const vault = {
    version: 1,
    createdAt: now,
    entries: [
    { id: "r-1", url: "https://example.com", username: "alice", password: "p1", createdAt: now }],

    folders: []
  };
  // The slot is the backup-password envelope of the vault password, exactly what a phone writes.
  const slotVault = {
    version: 1,
    createdAt: now,
    entries: [
    { id: "__recovery__", url: "", username: "__recovery__", password: VAULT_PASSWORD, createdAt: now }],

    folders: []
  };
  const envelope = await exportEncryptedVault(
    slotVault as any,
    BACKUP_PASSWORD,
    undefined,
    TEST_ARGON2
  );
  const file = await exportEncryptedVaultWithRecovery(
    vault as any,
    VAULT_PASSWORD,
    undefined,
    TEST_ARGON2,
    undefined,
    envelope
  );
  await mock.storage.local.set({ vaultKeeperExtensionBackup: file });
  return file;
}

describe("extension → import of a version 3 recovery file", () => {
  it("writes a readable version 3 file with a recovery slot", async () => {
    const file = await seedRecoveryFile();
    const payload = JSON.parse(file);
    expect(payload.version).toBe(3);
    expect(payload.recovery?.format).toBe("vault-keeper-recovery");
  });

  it(
    "restores it with the typed backup password and keeps the vault password",
    { timeout: 60000 },
    async () => {
      await seedRecoveryFile();

      const res = await dispatchMessage({
        type: "RESTORE_FROM_BACKUP",
        password: BACKUP_PASSWORD
      });
      await flush();

      expect(res?.ok).toBe(true);
      expect(Array.isArray(res?.entries)).toBe(true);
      expect(res.entries).toHaveLength(1);
      expect(res.entries[0].username).toBe("alice");

      const session = mock.storage.session._store as Record<string, unknown>;
      expect(session.vaultLocked).toBe(false);
      expect(session[CACHED_PASSWORD_KEY]).toBe(VAULT_PASSWORD);
      expect(session[CACHED_PASSWORD_KEY]).not.toBe(BACKUP_PASSWORD);
    }
  );

  it(
    "restores it with the vault password itself, unchanged",
    { timeout: 60000 },
    async () => {
      await seedRecoveryFile();

      const res = await dispatchMessage({
        type: "RESTORE_FROM_BACKUP",
        password: VAULT_PASSWORD
      });
      await flush();

      expect(res?.ok).toBe(true);
      expect(res.entries).toHaveLength(1);
      const session = mock.storage.session._store as Record<string, unknown>;
      expect(session[CACHED_PASSWORD_KEY]).toBe(VAULT_PASSWORD);
    }
  );

  it(
    "keeps the backup password usable at the login screen after a restore",
    { timeout: 60000 },
    async () => {
      await seedRecoveryFile();

      const restored = await dispatchMessage({
        type: "RESTORE_FROM_BACKUP",
        password: BACKUP_PASSWORD
      });
      await flush();
      expect(restored?.ok).toBe(true);

      // The user locks the restored device and types the same backup password on the login
      // screen: the recovery slot carried by the file must have been adopted locally.
      await mock.storage.session.remove(["vaultEntries", "vaultLocked"]);
      const status = await dispatchMessage({ type: "GET_BACKUP_PASSWORD_STATUS" });
      expect(status?.hasBackupPassword).toBe(true);
      const login = await dispatchMessage({
        type: "UNLOCK_WITH_BACKUP_PASSWORD",
        password: BACKUP_PASSWORD
      });
      await flush();
      expect(login?.ok).toBe(true);
    }
  );

  it(
    "refuses a wrong password without unlocking or caching anything",
    { timeout: 60000 },
    async () => {
      await seedRecoveryFile();

      const res = await dispatchMessage({
        type: "RESTORE_FROM_BACKUP",
        password: "not-the-password"
      });
      await flush();

      expect(res?.ok).toBe(false);
      const session = mock.storage.session._store as Record<string, unknown>;
      expect(session.vaultLocked).toBeUndefined();
      expect(session[CACHED_PASSWORD_KEY]).toBeUndefined();
    }
  );
});
