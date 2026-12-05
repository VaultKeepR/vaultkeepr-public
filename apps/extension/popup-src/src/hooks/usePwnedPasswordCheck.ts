import { useState, useEffect } from "react";
import { getPwnedPasswordCount } from "@vaultkeepr/core";

export type PwnedPasswordUiState =
{kind: "none";} |
{kind: "pwned";count: number;} |
{kind: "safe";} |
{kind: "error";};

const DEBOUNCE_MS = 500;

export function usePwnedPasswordCheck(password: string): PwnedPasswordUiState {
  const [state, setState] = useState<PwnedPasswordUiState>({ kind: "none" });

  useEffect(() => {
    if (!password) {
      setState({ kind: "none" });
      return;
    }

    const ac = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const n = await getPwnedPasswordCount(password, { signal: ac.signal });
        if (ac.signal.aborted) return;
        setState(n > 0 ? { kind: "pwned", count: n } : { kind: "safe" });
      } catch {
        if (ac.signal.aborted) return;
        setState({ kind: "error" });
      }
    }, DEBOUNCE_MS);

    return () => {
      ac.abort();
      clearTimeout(timer);
    };
  }, [password]);

  return state;
}