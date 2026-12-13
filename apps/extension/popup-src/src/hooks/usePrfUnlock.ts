import { useCallback, useState } from "react";
import type { VaultEntry } from "../types";
import { sendMessage } from "../lib/chromeMessaging";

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

      const allowCredentials = prfData.map((cred) => {
        const b64 = cred.credentialId.replace(/-/g, "+").replace(/_/g, "/");
        const padded = b64 + "=".repeat((4 - b64.length % 4) % 4);
        const binary = atob(padded);
        const rawId = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) rawId[i] = binary.charCodeAt(i);
        return {
          id: rawId.buffer,
          type: "public-key" as const,
          transports: ["internal" as const]
        };
      });

      const prfSaltBase = new TextEncoder().encode("VaultKeepR-PRF-Bootstrap");
      const prfSalt = new Uint8Array(32);
      prfSalt.set(prfSaltBase.slice(0, 32));

      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials,
          userVerification: "required",
          timeout: 60000,
          extensions: { prf: { eval: { first: prfSalt } } }
        }
      })) as PublicKeyCredential | null;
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