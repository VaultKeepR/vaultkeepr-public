"use client";

import { useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { Button } from "@vaultkeepr/ui";
import { useVault } from "@/lib/vault-web/useVault";
import { useVaultLocale } from "../i18n";
import { useCopyFlash } from "./useCopyFlash";

/**
 * Settings > Sync: show a temporary pairing code for another device.
 *
 * A code is only produced after a confirmed encrypted sync (the provider refuses otherwise), so a
 * device that joins can never read an older vault. The code is single use and expires; it carries no
 * password, and the account key only ever travels sealed.
 */
export function KeyJoinPanel() {
  const vault = useVault();
  // VaultProvider always supplies `state`; the optional read keeps the panel inert (button disabled)
  // when it is mounted with a partial context, e.g. the settings tests that only stub sync fields.
  const unlocked = vault.state?.status === "unlocked";
  const { t } = useVaultLocale();
  const { copy, copied, failed } = useCopyFlash();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setCode(null);
    try {
      const result = await vault.createJoinCode();
      if (result.ok) {
        setCode(result.code);
        return;
      }
      setError(
        result.reason === "sync_failed"
          ? t("keyJoinSyncFailed")
          : result.reason === "payload_unverified"
            ? t("keyJoinPayloadUnverified")
            : result.reason === "key_invalid"
              ? t("keyJoinKeyInvalid")
              : result.reason === "key_too_large"
                ? t("keyJoinKeyTooLarge")
                : result.reason === "rate_limited"
                  ? t("keyJoinRateLimited")
                  : result.reason === "unavailable"
                    ? t("keyJoinServiceUnavailable")
                    : result.reason === "request_rejected"
                      ? t("keyJoinRequestRejected")
                      : result.reason === "network"
                        ? t("keyJoinNetwork")
                        : result.reason === "locked"
                          ? t("keyJoinLocked")
                          : result.reason === "no_account_key"
                            ? t("keyJoinNoAccountKey")
                            : t("keyJoinCreateFailed")
      );
    } catch {
      setError(t("keyJoinCreateFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="key-join-panel" className="flex flex-col gap-2 border-t border-vk-border pt-4">
      <span className="text-sm font-medium text-vk-text">{t("keyJoinCreateTitle")}</span>
      <p className="text-sm text-vk-muted">{t("keyJoinCreateBody")}</p>
      <p className="text-xs text-vk-muted">{t("keyJoinExpiryHint")}</p>
      {code ? (
        <div className="flex flex-col gap-2">
          <code
            data-testid="key-join-code"
            className="rounded-vk-sm border border-vk-border bg-vk-surface p-3 font-mono text-base break-all tracking-[0.2em] select-all"
          >
            {code}
          </code>
          <p data-testid="key-join-origin" className="text-xs text-vk-muted">
            {t("keyJoinOriginHint")}
          </p>
          <Button
            type="button"
            data-testid="key-join-copy"
            onClick={() => void copy(code, "key-join-copy", { clear: true })}
            variant="secondary"
            size="sm"
            className="self-start text-sm"
          >
            <Copy size={14} strokeWidth={2} className="mr-2" />
            {copied === "key-join-copy" ? t("copied") : failed === "key-join-copy" ? t("copyFailed") : t("keyJoinCopy")}
          </Button>
        </div>
      ) : null}
      {error ? (
        <p data-testid="key-join-error" role="alert" className="text-sm text-vk-destructive">
          {error}
        </p>
      ) : null}
      <Button
        type="button"
        data-testid="key-join-generate"
        disabled={busy || !unlocked}
        onClick={() => void generate()}
        variant="secondary"
        size="sm"
        className="self-start text-sm"
      >
        {busy ? <Loader2 size={14} strokeWidth={2} className="mr-2 animate-spin" /> : null}
        {busy ? t("keyJoinGenerating") : code ? t("keyJoinRegenerate") : t("keyJoinGenerate")}
      </Button>
    </div>
  );
}
