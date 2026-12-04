













import AsyncStorage from "@react-native-async-storage/async-storage";

const BACKUP_RECOVERY_KEY = "vaultKeeperBackupRecoveryEnvelope";

export async function getBackupRecoveryEnvelope(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(BACKUP_RECOVERY_KEY);
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

export async function setBackupRecoveryEnvelope(envelope: string): Promise<void> {
  await AsyncStorage.setItem(BACKUP_RECOVERY_KEY, envelope);
}

export async function hasBackupRecoveryEnvelope(): Promise<boolean> {
  return (await getBackupRecoveryEnvelope()) != null;
}

export async function clearBackupRecoveryEnvelope(): Promise<void> {
  await AsyncStorage.removeItem(BACKUP_RECOVERY_KEY);
}