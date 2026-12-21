"use client";

import { useCallback, useContext, useState } from "react";
import { VaultContext } from "@/lib/vault-web/VaultProvider";
import type { VaultMessageKey } from "../i18n";

export interface PasskeyEnroll {
  busy: boolean;
  errorKey: VaultMessageKey | null;
  enroll(): Promise<boolean>;
}

export function usePasskeyEnroll(): PasskeyEnroll {
  const vault = useContext(VaultContext);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<VaultMessageKey | null>(null);
  const enroll = useCallback(async (): Promise<boolean> => {
    if (!vault || busy) return false;
    setErrorKey(null);
    setBusy(true);
    try {
      await vault.enrollPasswordPasskey();
      return true;
    } catch (e) {
      setErrorKey(e instanceof Error && e.message === "passkeyNotSupported" ? "passkeyNotSupported" : "errorGeneric");
      return false;
    } finally {
      setBusy(false);
    }
  }, [vault, busy]);
  return { busy, errorKey, enroll };
}
