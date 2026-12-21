"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button, Input } from "@vaultkeepr/ui";
import { useVault } from "@/lib/vault-web/useVault";
import { getPrfSalt } from "@/lib/vault-web/prf";
import { VaultLocaleToggle, useVaultLocale } from "../i18n";
import { logger } from "@vaultkeepr/logger";

const MASTER_PASSWORD_MIN = 12;

function getDeviceId(): string {
  let deviceId = "";
  try {
    deviceId = window.localStorage.getItem("vk-device-id") ?? "";
  } catch {}
  if (!deviceId) {
    deviceId =
      "vk-" +
      Array.from(crypto.getRandomValues(new Uint8Array(4)))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    try {
      window.localStorage.setItem("vk-device-id", deviceId);
    } catch (e) { logger.warn("[web] device id save failed:", (e as Error)?.message); }
  }
  return deviceId;
}

export function CreateVaultScreen({ onBack }: { onBack: () => void }) {
  const { t } = useVaultLocale();
  const { state, createWithPassword, createWithPrf } = useVault();
  const [mode, setMode] = useState<"password" | "passkey">("password");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shownError = error ?? (state.error ? t("errorGeneric") : null);

  const submitPassword = async () => {
    setError(null);
    if (password.length < MASTER_PASSWORD_MIN) {
      setError(t("passwordTooShort"));
      return;
    }
    setBusy(true);
    try {
      await createWithPassword(password);
    } catch {
      setError(t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  };

  const submitPasskey = async () => {
    setError(null);
    setBusy(true);
    try {
      const deviceId = getDeviceId();
      const userIdBytes = new TextEncoder().encode(deviceId.padEnd(16, "0").slice(0, 16));
      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name: "VaultKeepR" },
          user: { id: userIdBytes, name: deviceId, displayName: "VaultKeepR" },
          pubKeyCredParams: [
            { type: "public-key", alg: -7 },
            { type: "public-key", alg: -257 }
          ],
          authenticatorSelection: {
            residentKey: "preferred",
            userVerification: "preferred"
          },
          extensions: {
            prf: { eval: { first: getPrfSalt() as unknown as BufferSource } }
          }
        }
      })) as PublicKeyCredential | null;
      if (!credential) {
        setBusy(false);
        return;
      }
      const rawIdBytes = new Uint8Array(credential.rawId);
      const credentialId = btoa(String.fromCharCode(...rawIdBytes))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=/g, "");
      const prfExt = (credential.getClientExtensionResults() as { prf?: { enabled?: boolean } }).prf;
      if (prfExt?.enabled === false) {
        setError(t("passkeyNotSupported"));
        setBusy(false);
        return;
      }
      await createWithPrf(credentialId);
    } catch {
      setError(t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      data-testid="vault-create"
      className="relative flex min-h-screen flex-col items-center justify-center gap-6 bg-vk-bg p-6 text-vk-text"
    >
      <div className="absolute top-4 right-4">
        <VaultLocaleToggle />
      </div>
      <div className="text-center">
        <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
          <KeyRound size={20} strokeWidth={2} />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">{t("createTitle")}</h1>
      </div>
      {mode === "password" ? (
        <form
          className="flex w-full max-w-sm flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submitPassword();
          }}
        >
          <label className="text-sm font-medium" htmlFor="vault-master-password">
            {t("masterPassword")}
          </label>
          <Input
            id="vault-master-password"
            type="password"
            data-testid="master-password-input"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="text-xs text-vk-muted">{t("masterPasswordHint")}</p>
          {shownError && (
            <p data-testid="create-error" role="alert" className="text-sm text-vk-destructive">
              {shownError}
            </p>
          )}
          <Button variant="accent-ink"
            type="submit"
            data-testid="create-vault-submit"
            disabled={busy}
            className="py-2.5"
          >
            {t("createButton")}
          </Button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode("passkey");
            }}
            className="text-xs text-vk-muted transition hover:text-vk-text"
          >
            {t("usePasskey")}
          </button>
        </form>
      ) : (
        <div className="flex w-full max-w-sm flex-col gap-3">
          {shownError && (
            <p data-testid="create-error" role="alert" className="text-sm text-vk-destructive">
              {shownError}
            </p>
          )}
          <Button variant="accent-ink"
            type="button"
            data-testid="create-passkey"
            onClick={() => void submitPasskey()}
            disabled={busy}
            className="py-2.5"
          >
            {t("createButton")}
          </Button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode("password");
            }}
            className="text-xs text-vk-muted transition hover:text-vk-text"
          >
            {t("usePassword")}
          </button>
        </div>
      )}
      <button type="button" onClick={onBack} className="text-xs text-vk-muted transition hover:text-vk-text">
        {t("back")}
      </button>
    </main>
  );
}
