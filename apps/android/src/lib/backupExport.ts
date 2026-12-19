import { attachRecoveryEnvelope, exportEncryptedVault, type Vault } from "@vaultkeepr/core";

/**
 * Raised when the user asks for a backup file while the vault has no backup-password envelope yet.
 * The caller shows the backup password dialog and retries: this app never writes a backup file that
 * cannot be restored on another device.
 */
export class BackupPasswordRequiredError extends Error {
  readonly code = "backup-password-required";
  constructor() {
    super("backup-password-required");
    this.name = "BackupPasswordRequiredError";
  }
}

export interface BackupFileInput {
  vault: Vault;
  /** The password the vault is currently sealed with: the master password, or the cached
   *  cryptographic password of a biometric vault. */
  vaultPassword: string;
  secretKey?: string;
  /** The backup-password envelope already stored on this device, if any. */
  envelope?: string | null;
}

/**
 * Builds the content of a version 3 backup file: the vault encrypted with its own password, plus
 * the recovery slot holding the backup-password envelope. A file without that slot is refused,
 * because a biometric vault's own password is random and nobody could type it on a new device.
 */
export async function buildBackupFileContent(input: BackupFileInput): Promise<string> {
  const envelope = input.envelope?.trim();
  if (!envelope) throw new BackupPasswordRequiredError();
  if (!input.vaultPassword) {
    throw new Error("vault-password-missing");
  }
  const payload = await exportEncryptedVault(input.vault, input.vaultPassword, input.secretKey);
  return attachRecoveryEnvelope(payload, envelope);
}
