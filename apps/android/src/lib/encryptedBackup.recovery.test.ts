import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => { store.set(k, v); },
    removeItem: async (k: string) => { store.delete(k); }
  }
}));

import {
  buildRecoveryEnvelope,
  createEmptyVault,
  exportEncryptedVault,
  attachRecoveryEnvelope,
  createEntry
} from "@vaultkeepr/core";
import { adoptRecoveryEnvelopeFromImport } from "./encryptedBackup";
import { getBackupRecoveryEnvelope } from "../storage/backupRecoveryStorage";

const VAULT_PASSWORD = "vault-password-for-the-file-1";
const BACKUP_PASSWORD = "backup-password-for-the-file-1";
const ARGON2 = { t: 1, m: 1024, p: 1 };

async function v3File(): Promise<string> {
  const vault = createEmptyVault();
  vault.entries.push(createEntry({ url: "https://example.com", username: "me", password: "p1" }));
  const envelope = await buildRecoveryEnvelope(VAULT_PASSWORD, BACKUP_PASSWORD, undefined, ARGON2);
  const payload = await exportEncryptedVault(vault, VAULT_PASSWORD, undefined, ARGON2);
  return attachRecoveryEnvelope(payload, envelope);
}

beforeEach(() => {
  store.clear();
});

describe("adopting the recovery slot after a restore", () => {
  it("keeps the envelope locally so the backup password works at the login screen", async () => {
    const file = await v3File();
    await expect(adoptRecoveryEnvelopeFromImport(file)).resolves.toBe(true);
    const stored = await getBackupRecoveryEnvelope();
    expect(stored).toBe(JSON.parse(file).recovery.envelope);
  });

  it("leaves the local envelope alone for a version 2 file", async () => {
    const payload = await exportEncryptedVault(createEmptyVault(), VAULT_PASSWORD, undefined, ARGON2);
    await expect(adoptRecoveryEnvelopeFromImport(payload)).resolves.toBe(false);
    expect(await getBackupRecoveryEnvelope()).toBeNull();
  });
});
