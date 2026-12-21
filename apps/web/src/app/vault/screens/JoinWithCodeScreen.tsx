"use client";

import { useState } from "react";
import { ArrowLeft, KeyRound } from "lucide-react";
import { Button, Input } from "@vaultkeepr/ui";
import { useVault } from "@/lib/vault-web/useVault";
import { useVaultLocale } from "../i18n";

const MASTER_PASSWORD_MIN = 12;

/**
 * First run: join an account that already exists on another device.
 *
 * The code is read once and gives the account key; the account's published encrypted vault is
 * fetched, sealed under the password typed here, then unlocked and synced as usual. A different
 * account already present on this browser is refused, never replaced.
 */
export function JoinWithCodeScreen({ onBack }: { onBack: () => void }) {
  const { t } = useVaultLocale();
  const vault = useVault();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    setError(null);
    if (!code.trim()) {
      setError(t("keyJoinInvalid"));
      return;
    }
    if (password.length < MASTER_PASSWORD_MIN) {
      setError(t("passwordTooShort"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("keyJoinPasswordMismatch"));
      return;
    }
    setBusy(true);
    try {
      const result = await vault.joinWithCode(code.trim(), password);
      if (result.ok) return;
      setError(
        result.reason === "invalid_code"
          ? t("keyJoinInvalid")
          : result.reason === "not_found"
            ? t("keyJoinExpired")
            : result.reason === "already_joined"
              ? t("keyJoinAlreadyJoined")
              : result.reason === "account_mismatch"
                ? t("keyJoinAccountMismatch")
                : result.reason === "no_remote_vault"
                  ? t("keyJoinNoRemoteVault")
                  : t("keyJoinSyncFailed")
      );
    } catch {
      setError(t("keyJoinJoinFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      data-testid="vault-join-with-code"
      className="relative flex min-h-screen flex-col items-center justify-center gap-6 bg-vk-bg p-6 text-vk-text"
    >
      <div className="w-full max-w-md">
        <button
          type="button"
          data-testid="join-code-back"
          onClick={onBack}
          className="mb-4 flex items-center gap-2 text-sm text-vk-muted hover:text-vk-text"
        >
          <ArrowLeft size={16} strokeWidth={2} />
          {t("keyJoinBack")}
        </button>
        <div className="vk-panel flex flex-col gap-4 p-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
            <KeyRound size={20} strokeWidth={2} />
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{t("keyJoinJoinTitle")}</h1>
            <p className="mt-1 text-sm text-vk-muted">{t("keyJoinJoinBody")}</p>
          </div>
          <label className="flex flex-col gap-1 text-sm text-vk-text">
            {t("keyJoinCodeLabel")}
            <Input
              data-testid="join-code-input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
            />
          </label>
          <p className="text-xs text-vk-muted">{t("keyJoinExpiryHint")}</p>
          <label className="flex flex-col gap-1 text-sm text-vk-text">
            {t("keyJoinPasswordLabel")}
            <Input
              data-testid="join-code-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-vk-text">
            {t("keyJoinPasswordConfirmLabel")}
            <Input
              data-testid="join-code-password-confirm"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <p className="text-xs text-vk-muted">{t("keyJoinPasswordHint")}</p>
          {error ? (
            <p data-testid="join-code-error" role="alert" className="text-sm text-vk-destructive">
              {error}
            </p>
          ) : null}
          <Button
            type="button"
            data-testid="join-code-submit"
            disabled={busy}
            onClick={() => void submit()}
            variant="accent-ink"
            size="sm"
            className="self-start text-sm"
          >
            {busy ? t("keyJoinJoining") : t("keyJoinJoinAction")}
          </Button>
        </div>
      </div>
    </main>
  );
}
