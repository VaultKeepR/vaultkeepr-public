import AsyncStorage from "@react-native-async-storage/async-storage";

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

export async function exportEncryptedBackup(dialogTitle?: string): Promise<void> {
  const raw = await AsyncStorage.getItem(PAYLOAD_KEY);
  if (!raw) throw new Error("No vault payload to back up");
  let parsed: { ciphertext?: string; nonce?: string };
  try {
    parsed = JSON.parse(raw) as { ciphertext?: string; nonce?: string };
  } catch {
    throw new Error("Corrupted vault payload");
  }
  if (!parsed.ciphertext || !parsed.nonce) throw new Error("Invalid vault payload");

  const { writeAsStringAsync, cacheDirectory } = await import("expo-file-system/legacy");
  const { shareAsync } = await import("expo-sharing");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const filename = `vaultkeepr-backup-${timestamp}.json`;
  const filePath = `${cacheDirectory}${filename}`;
  await writeAsStringAsync(filePath, raw);
  await shareAsync(filePath, {
    mimeType: "application/json",
    dialogTitle: dialogTitle || "VaultKeepr backup",
    UTI: "public.json"
  });
}