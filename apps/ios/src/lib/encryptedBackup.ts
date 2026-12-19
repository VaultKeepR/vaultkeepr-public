import AsyncStorage from "@react-native-async-storage/async-storage";
import { readRecoverySlotEnvelope } from "@vaultkeepr/core";
import { setBackupRecoveryEnvelope } from "../storage/backupRecoveryStorage";

// Le payload chiffré local est la matière du fichier de sauvegarde (même clé que vaultStorage)
const PAYLOAD_KEY = "vault-keeper-payload";
const NUDGE_KEY = "vaultkeeper_backup_nudge_pending";

export function markBackupNudgePending(): void {
  void AsyncStorage.setItem(NUDGE_KEY, "1").catch(() => {});
}

export async function hasPendingBackupNudge(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(NUDGE_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function clearPendingBackupNudge(): Promise<void> {
  try {
    await AsyncStorage.removeItem(NUDGE_KEY);
  } catch {
    // le nudge est non critique
  }
}

/** Vrai si un payload local est présent, sans rien déchiffrer. */
export async function hasStoredPayload(): Promise<boolean> {
  try {
    return Boolean(await AsyncStorage.getItem(PAYLOAD_KEY));
  } catch {
    return false;
  }
}

/** Partage un fichier de sauvegarde déjà construit par VaultContext (en-tête de récupération inclus). */
export async function shareBackupFile(content: string, dialogTitle?: string): Promise<void> {
  const { writeAsStringAsync, cacheDirectory } = await import("expo-file-system/legacy");
  const { shareAsync } = await import("expo-sharing");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const filename = `vaultkeepr-backup-${timestamp}.json`;
  const filePath = `${cacheDirectory}${filename}`;
  await writeAsStringAsync(filePath, content);
  await shareAsync(filePath, {
    mimeType: "application/json",
    dialogTitle: dialogTitle || "VaultKeepr backup",
    UTI: "public.json"
  });
}

/**
 * A restored version 3 backup file carries the backup-password envelope. Keep that envelope on
 * this device after a restore, so the same backup password also opens the vault from the login
 * screen on this device. Returns true when an envelope was adopted.
 */
export async function adoptRecoveryEnvelopeFromImport(content: string): Promise<boolean> {
  const envelope = readRecoverySlotEnvelope(content);
  if (!envelope) return false;
  try {
    await setBackupRecoveryEnvelope(envelope);
    return true;
  } catch {
    return false;
  }
}
