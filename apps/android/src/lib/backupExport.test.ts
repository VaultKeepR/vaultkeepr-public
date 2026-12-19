// Argon2id at production parameters: raise the per file timeout like the core suite does.
import { vi as __vitestConfig } from "vitest";
__vitestConfig.setConfig({ testTimeout: 120_000 });
import { describe, expect, it } from "vitest";
import {
  MIN_BACKUP_PASSWORD_LENGTH,
  buildRecoveryEnvelope,
  createEmptyVault,
  createEntry,
  importEncryptedVault,
  isEncryptedExport,
  type Vault
} from "@vaultkeepr/core";
import { BackupPasswordRequiredError, buildBackupFileContent } from "./backupExport";

const VAULT_PASSWORD = "random-vault-password-from-biometrics";
const BACKUP_PASSWORD = "my-backup-password-12";
const SECRET_KEY = "ab".repeat(32);

function vaultWithEntry(): Vault {
  const vault = createEmptyVault();
  vault.entries.push(
    createEntry({ url: "https://example.com", username: "me", password: "secret-value" })
  );
  return vault;
}

describe("mobile backup file", () => {
  it("matches the shared minimum for a new backup password", () => {
    expect(MIN_BACKUP_PASSWORD_LENGTH).toBe(12);
  });

  it("refuses to write a backup file while no backup password is set", async () => {
    await expect(
      buildBackupFileContent({
        vault: vaultWithEntry(),
        vaultPassword: VAULT_PASSWORD,
        secretKey: SECRET_KEY,
        envelope: null
      })
    ).rejects.toBeInstanceOf(BackupPasswordRequiredError);
  });

  it("writes a version 3 file that a fresh device opens with the backup password", async () => {
    const envelope = await buildRecoveryEnvelope(VAULT_PASSWORD, BACKUP_PASSWORD, SECRET_KEY);
    const content = await buildBackupFileContent({
      vault: vaultWithEntry(),
      vaultPassword: VAULT_PASSWORD,
      secretKey: SECRET_KEY,
      envelope
    });

    expect(isEncryptedExport(content)).toBe(true);
    const payload = JSON.parse(content);
    expect(payload.version).toBe(3);
    expect(payload.recovery.format).toBe("vault-keeper-recovery");
    // The file must not carry the backup password or the vault password in the clear.
    expect(content).not.toContain(BACKUP_PASSWORD);
    expect(content).not.toContain(VAULT_PASSWORD);

    // Fresh install: only the file and the backup password.
    const restored = await importEncryptedVault(content, BACKUP_PASSWORD);
    expect(restored.vault.entries).toHaveLength(1);
    expect(restored.vault.entries[0].password).toBe("secret-value");
    expect(restored.secretKey).toBe(SECRET_KEY);
    // The caller re-seals the restored vault with this password, not with the one it typed.
    expect(restored.recoveredPassword).toBe(VAULT_PASSWORD);
  });

  it("still opens with the vault password when the user knows it", async () => {
    const envelope = await buildRecoveryEnvelope(VAULT_PASSWORD, BACKUP_PASSWORD, SECRET_KEY);
    const content = await buildBackupFileContent({
      vault: vaultWithEntry(),
      vaultPassword: VAULT_PASSWORD,
      secretKey: SECRET_KEY,
      envelope
    });
    const restored = await importEncryptedVault(content, VAULT_PASSWORD);
    expect(restored.vault.entries[0].username).toBe("me");
    expect(restored.recoveredPassword).toBeUndefined();
  });

  it("fails closed on a wrong password", async () => {
    const envelope = await buildRecoveryEnvelope(VAULT_PASSWORD, BACKUP_PASSWORD, SECRET_KEY);
    const content = await buildBackupFileContent({
      vault: vaultWithEntry(),
      vaultPassword: VAULT_PASSWORD,
      secretKey: SECRET_KEY,
      envelope
    });
    await expect(importEncryptedVault(content, "wrong-password-123")).rejects.toThrow();
  });
});
