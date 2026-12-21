"use client";

import { useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import { Button, Input } from "@vaultkeepr/ui";
import { useVault } from "@/lib/vault-web/useVault";
import { VaultLocaleToggle, useVaultLocale } from "../i18n";

export function LockedScreen({
  onUnlockPassword,
  onUnlockPrf
}: {
  onUnlockPassword: (password: string) => Promise<void>;
  onUnlockPrf: () => Promise<void>;
}) {
  const { t } = useVaultLocale();
  const { state, passkeyUnlock, backupPasswordSet, unlockWithBackupPassword } = useVault();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<"password" | "passkey" | "backup">("password");

  const shownError =
    error ??
    (state.error
      ? attempt === "passkey"
        ? t("errorGeneric")
        : attempt === "backup"
          ? t("backupPasswordIncorrect")
          : t("wrongPassword")
      : null);

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setAttempt(attempt === "backup" ? "backup" : "password");
    if (!password) return;
    setBusy(true);
    try {
      if (attempt === "backup") {
        await unlockWithBackupPassword(password);
      } else {
        await onUnlockPassword(password);
      }
    } catch (e) {
      setError(
        e instanceof Error && e.message === "backupPasswordIncorrect"
          ? t("backupPasswordIncorrect")
          : attempt === "backup"
            ? t("backupPasswordIncorrect")
            : t("wrongPassword")
      );
    } finally {
      setBusy(false);
    }
  };

  const submitPasskey = async () => {
    setError(null);
    setAttempt("passkey");
    setBusy(true);
    try {
      await onUnlockPrf();
    } catch {
      setError(t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      data-testid="vault-locked"
      className="relative flex min-h-screen flex-col items-center justify-center gap-6 bg-vk-bg p-6 text-vk-text"
    >
      <div className="absolute top-4 right-4">
        <VaultLocaleToggle />
      </div>
      <div className="text-center">
        <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
          <Lock size={20} strokeWidth={2} />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">{t("unlockTitle")}</h1>
      </div>
      <form className="flex w-full max-w-sm flex-col gap-3" onSubmit={(e) => void submitPassword(e)}>
        <label className="text-sm font-medium" htmlFor="vault-unlock-password">
          {attempt === "backup" ? t("backupPasswordTitle") : t("unlockPassword")}
        </label>
        <Input
          id="vault-unlock-password"
          type="password"
          data-testid="unlock-password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {shownError && (
          <p data-testid="unlock-error" role="alert" className="text-sm text-vk-destructive">
            {shownError}
          </p>
        )}
        <Button variant="accent-ink"
          type="submit"
          data-testid="unlock-submit"
          disabled={busy}
          className="py-2.5"
        >
          {t("unlockButton")}
        </Button>
      </form>
      {backupPasswordSet ? (
        <Button
          type="button"
          data-testid="unlock-backup-toggle"
          onClick={() => {
            setError(null);
            setAttempt(attempt === "backup" ? "password" : "backup");
            setPassword("");
          }}
          disabled={busy}
          variant="ghost"
          size="sm"
          className="text-sm"
        >
          {attempt === "backup" ? t("unlockPassword") : t("backupUnlock")}
        </Button>
      ) : null}
      {passkeyUnlock ? (
        <button
          type="button"
          data-testid="unlock-passkey"
          onClick={() => void submitPasskey()}
          disabled={busy}
          className="rounded-vk-sm border border-vk-border px-4 py-2 text-sm font-medium text-vk-muted transition duration-200 ease-vk hover:bg-vk-surface-hover hover:text-vk-text disabled:opacity-50"
        >
          {t("unlockWithPasskey")}
        </button>
      ) : null}
    </main>
  );
}
