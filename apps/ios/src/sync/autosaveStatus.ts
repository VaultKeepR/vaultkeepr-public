import AsyncStorage from "@react-native-async-storage/async-storage";

export type BackupStatus = "saved" | "pending" | "failed";

export interface StoredBackupStatus {
  status: BackupStatus;
  error: string | null;
  updatedAt: number;
}

const KEY = "vault-keeper-backup-status";

function isBackupStatus(value: unknown): value is BackupStatus {
  return value === "saved" || value === "pending" || value === "failed";
}

export async function getBackupStatus(): Promise<StoredBackupStatus | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredBackupStatus>;
    if (!isBackupStatus(parsed.status)) return null;
    return {
      status: parsed.status,
      error: typeof parsed.error === "string" ? parsed.error : null,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0
    };
  } catch {
    return null;
  }
}

export async function setBackupStatus(status: BackupStatus, error: string | null = null): Promise<void> {
  const next: StoredBackupStatus = {
    status,
    error: status === "failed" ? error : null,
    updatedAt: Date.now()
  };
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // The local vault remains saved even if the status marker cannot be persisted.
  }
}

export const AUTOSAVE_RETRY_MS = 30_000;

/** Retry a failed/pending upload without waiting for a new vault edit. */
export function scheduleUploadRetry(run: () => void, delayMs: number = AUTOSAVE_RETRY_MS): () => void {
  const timer = setTimeout(run, delayMs);
  return () => clearTimeout(timer);
}
