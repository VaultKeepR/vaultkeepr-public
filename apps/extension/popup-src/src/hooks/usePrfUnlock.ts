import { useCallback, useState } from "react";
import type { VaultEntry } from "../types";
import { sendMessage } from "../lib/chromeMessaging";
import { buildAllowCredentials, buildPrfGetOptions, buildPrfSalt } from "../lib/prfWebauthn";

interface PrfUnlockResult {
  ok: boolean;
  error?: string;
  cancelled?: boolean;
}

interface UsePrfUnlockOptions {
  onUnlocked?: (entries?: VaultEntry[]) => void | Promise<void>;
}








export function usePrfUnlock({ onUnlocked }: UsePrfUnlockOptions = {}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unlock = useCallback(async (): Promise<PrfUnlockResult> => {
    if (busy) return { ok: false, error: "busy" };
    setBusy(true);
    setError(null);
    try {
      const prfData = await new Promise<Array<{credentialId: string;}>>(
        (resolve) => {
          chrome.storage.local.get("vaultKeeperPrfCredentials", (data) => {
            resolve(
              Array.isArray(data?.vaultKeeperPrfCredentials) ?
              data.vaultKeeperPrfCredentials :
              []
            );
          });
        }
      );
      if (!prfData.length) {
        setError("no-enrollment");
        return { ok: false, error: "no-enrollment" };
      }

      const prfSalt = buildPrfSalt();
      const assertion = (await navigator.credentials.get(
        buildPrfGetOptions({
          allowCredentials: buildAllowCredentials(prfData),
          prfSalt
        })
      )) as PublicKeyCredential | null;
      if (!assertion) {
        setError("cancelled");
        return { ok: false, cancelled: true };
      }


      const prfResults = assertion.getClientExtensionResults()?.prf;
      let prfKey: string | undefined;
      if (prfResults?.results?.first) {
        prfKey = Array.from(
          new Uint8Array(prfResults.results.first as ArrayBuffer)
        ).
        map((b) => b.toString(16).padStart(2, "0")).
        join("");
      }

      if (!prfKey) {
        setError("not-supported");
        return { ok: false, error: "not-supported" };
      }

      const result = (await sendMessage({
        type: "PASSKEY_PRF_UNLOCK",
        prfKey,
        // The background opens only the envelope sealed for this credential.
        credentialId: assertion.id
      })) as {ok: boolean;error?: string;entries?: VaultEntry[];};

      if (result?.ok) {
        await onUnlocked?.(result.entries);
        setError(null);
        return { ok: true };
      }
      setError(result?.error || "unlock-failed");
      return { ok: false, error: result?.error || "unlock-failed" };
    } catch (e: unknown) {
      const err = e as Error;
      if (err?.name === "NotAllowedError") {
        setError("cancelled");
        return { ok: false, cancelled: true };
      }
      setError(err?.message || "biometric-failed");
      return { ok: false, error: err?.message || "biometric-failed" };
    } finally {
      setBusy(false);
    }
  }, [busy, onUnlocked]);

  return { unlock, busy, error };
}