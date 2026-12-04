import { useEffect, useState, useCallback, useRef } from "react";
import { sendMessage } from "../lib/chromeMessaging";
import { useVault } from "../context/VaultContext";

export interface SyncConflictDescriptor {
  detectedAt: number;
  remoteUpdatedAt: number;
  localUpdatedAt: number;
  remoteCid: string;
  localCid: string | null;
}

const POLL_INTERVAL_MS = 5_000;











export function useSyncConflict() {
  const { address } = useVault();
  const [conflict, setConflict] = useState<SyncConflictDescriptor | null>(null);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (!address) {
      setConflict(null);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await sendMessage<SyncConflictDescriptor | null>({
        type: "GET_SYNC_CONFLICT",
        address
      }).catch(() => null);
      setConflict(res ?? null);
    } finally {
      inFlight.current = false;
    }
  }, [address]);

  const dismiss = useCallback(async () => {
    if (!address) return;
    setConflict(null);
    await sendMessage<{ok: boolean;}>({
      type: "RESOLVE_SYNC_CONFLICT",
      address
    }).catch(() => undefined);
  }, [address]);


  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { conflict, refresh, dismiss };
}