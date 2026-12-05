import React, { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getAutosaveEnabled, setAutosaveEnabled } from "../sync/autosavePref";

export type AutosaveStatus = "idle" | "syncing" | "synced" | "error";

interface AutosaveContextValue {
  enabled: boolean;
  setEnabled: (v: boolean) => Promise<void>;
  status: AutosaveStatus;
  setStatus: (s: AutosaveStatus) => void;
  errorMessage: string | null;
  setErrorMessage: (msg: string | null) => void;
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

  useEffect(() => {
    getAutosaveEnabled().then(setEnabledState);
  }, []);

  const setEnabled = useCallback(async (v: boolean) => {
    setEnabledState(v);
    await setAutosaveEnabled(v);
  }, []);

  const value: AutosaveContextValue = {
    enabled,
    setEnabled,
    status,
    setStatus,
    errorMessage,
    setErrorMessage
  };

  return (
    <AutosaveContext.Provider value={value}>
      {children}
    </AutosaveContext.Provider>);

}