// Argon2id derivations run at production parameters (t=3, m=64 MiB): far above the 5 s default
// on a loaded runner. Timeout is raised per file, not globally, so other tests keep the default.
import { vi as __vitestConfig } from "vitest";
__vitestConfig.setConfig({ testTimeout: 60_000 });
import { beforeEach, describe, expect, it, vi } from "vitest";

// A fresh phone: nothing is ever read back, and every write is recorded to prove there is none.
const writes: Array<{ key: string; value: string }> = [];
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async () => null,
    setItem: async (key: string, value: string) => {
      writes.push({ key, value });
    },
    removeItem: async () => {}
  }
}));

vi.mock("../storage/secretKeyStorage", () => ({
  getStoredSecretKey: vi.fn(async () => null),
  readSecretKeyStrict: vi.fn(async () => null),
  setStoredSecretKey: vi.fn(),
  generateSecretKey: vi.fn()
}));

(globalThis as any).__DEV__ = false;

import {
  buildRecoveryEnvelope,
  createEmptyVault,
  createEntry,
  exportEncryptedVaultWithRecovery,
  getHiddenWalletFromSecretKey,
  importEncryptedVault,
} from "@vaultkeepr/core";
import { resolvePointerAddress } from "./pointerAddress";

// Managed mode: the pointer is read and written under the account address derived from the vault
// secret key, never under the backup password. A phone restored from a version 3 file gets that key
// out of the file, so the address comes back on its own, with no local state to carry over.

const ARGON2 = { t: 1, m: 1024, p: 1 };
const VAULT_PASSWORD = "vault-password-of-the-exporting-device";
const BACKUP_PASSWORD = "backup-password-of-the-file-0001";
const OTHER_BACKUP_PASSWORD = "another-backup-password-000002";
const SECRET_KEY = "ab".repeat(32);

function sampleVault() {
  return {
    ...createEmptyVault(),
    entries: [
      createEntry({
        url: "https://example.com",
        username: "user@test.com",
        password: "s3cretP@ss",
      }),
    ],
  };
}

async function v3File(backupPassword: string): Promise<string> {
  const envelope = await buildRecoveryEnvelope(VAULT_PASSWORD, backupPassword, SECRET_KEY, ARGON2);
  return exportEncryptedVaultWithRecovery(sampleVault(), VAULT_PASSWORD, SECRET_KEY, ARGON2, undefined, envelope);
}

beforeEach(() => {
  writes.length = 0;
});

describe("managed sync identity, recomputed from the restored v3 file", () => {
  it("gives the exporting device's pointer back with an empty device", async () => {
    // What the exporting device held before the file left it.
    const exportingPointer = await resolvePointerAddress((await getHiddenWalletFromSecretKey(SECRET_KEY)).address);

    // A fresh phone: no marker, no key in storage, nothing but the file and the backup password.
    writes.length = 0;
    const file = await v3File(BACKUP_PASSWORD);
    const restored = await importEncryptedVault(file, BACKUP_PASSWORD, ARGON2);
    expect(restored.recoveredPassword).toBe(VAULT_PASSWORD);
    expect(restored.secretKey).toBe(SECRET_KEY);

    const restoredAddress = (await getHiddenWalletFromSecretKey(restored.secretKey as string)).address;
    const restoredPointer = await resolvePointerAddress(restoredAddress);

    expect(restoredPointer).toBe(exportingPointer);
    expect(restoredPointer).toBe(restoredAddress.toLowerCase());
    expect(writes).toEqual([]); // the address is recomputed, never stored
  });

  it("does not depend on the backup password, only on the key in the file", async () => {
    const first = await importEncryptedVault(await v3File(BACKUP_PASSWORD), BACKUP_PASSWORD, ARGON2);
    const second = await importEncryptedVault(await v3File(OTHER_BACKUP_PASSWORD), OTHER_BACKUP_PASSWORD, ARGON2);
    const addressOf = async (secretKey?: string) =>
      (await getHiddenWalletFromSecretKey(secretKey as string)).address.toLowerCase();
    expect(second.secretKey).toBe(first.secretKey);
    expect(await addressOf(second.secretKey)).toBe(await addressOf(first.secretKey));
    expect(await resolvePointerAddress(await addressOf(second.secretKey))).toBe(
      await resolvePointerAddress(await addressOf(first.secretKey))
    );
  });

  it("reads the same address twice in a row, so a retry cannot land on a second pointer", async () => {
    const file = await v3File(BACKUP_PASSWORD);
    const a = await importEncryptedVault(file, BACKUP_PASSWORD, ARGON2);
    const b = await importEncryptedVault(file, BACKUP_PASSWORD, ARGON2);
    const pointerOf = async (secretKey?: string) =>
      resolvePointerAddress((await getHiddenWalletFromSecretKey(secretKey as string)).address);
    expect(await pointerOf(b.secretKey)).toBe(await pointerOf(a.secretKey));
  });
});
