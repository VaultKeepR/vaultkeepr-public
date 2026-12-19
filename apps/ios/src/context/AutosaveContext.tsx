import React, { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getAutosaveEnabled, setAutosaveEnabled } from "../sync/autosavePref";
import { getBackupStatus, setBackupStatus as persistBackupStatus, type BackupStatus } from "../sync/autosaveStatus";

export type AutosaveStatus = "idle" | "syncing" | "synced" | "error";

interface AutosaveContextValue {
  enabled: boolean;
  setEnabled: (v: boolean) => Promise<void>;
  status: AutosaveStatus;
  setStatus: (s: AutosaveStatus) => void;
  errorMessage: string | null;
  setErrorMessage: (msg: string | null) => void;
  backupStatus: BackupStatus | null;
  setBackupStatus: (status: BackupStatus, error?: string | null) => Promise<void>;
}

const AutosaveContext = createContext<AutosaveContextValue | null>(null);

export function useAutosave(): AutosaveContextValue {
  const ctx = useContext(AutosaveContext);
  if (!ctx) throw new Error("useAutosave must be used within AutosaveProvider");
  return ctx;
}

export function AutosaveProvider({ children }: {children: ReactNode;}) {
  const [enabled, setEnabledState] = useState(true);
  const [status, setStatus] = useState<AutosaveStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [backupStatus, setBackupStatusState] = useState<BackupStatus | null>(null);

  useEffect(() => {
    getAutosaveEnabled().then(setEnabledState);
    getBackupStatus().then((stored) => {
      if (!stored) return;
      setBackupStatusState(stored.status);
      if (stored.status === "failed") {
        setStatus("error");
        setErrorMessage(stored.error);
      }
    }).catch(() => undefined);
  }, []);

  const setEnabled = useCallback(async (v: boolean) => {
    setEnabledState(v);
    await setAutosaveEnabled(v);
  }, []);

  const setBackupStatus = useCallback(async (next: BackupStatus, error: string | null = null) => {
    setBackupStatusState(next);
    if (next === "failed" && error) setErrorMessage(error);
    if (next === "saved") setErrorMessage(null);
    await persistBackupStatus(next, error);
  }, []);

  const value: AutosaveContextValue = {
    enabled,
    setEnabled,
    status,
    setStatus,
    errorMessage,
    setErrorMessage,
    backupStatus,
    setBackupStatus
  };

  return (
    <AutosaveContext.Provider value={value}>
      {children}
    </AutosaveContext.Provider>);

}