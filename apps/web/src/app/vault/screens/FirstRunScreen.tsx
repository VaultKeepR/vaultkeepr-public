"use client";

import { useState } from "react";
import { KeyRound, Plus, QrCode } from "lucide-react";
import { CreateVaultScreen } from "./CreateVaultScreen";
import { JoinWithCodeScreen } from "./JoinWithCodeScreen";
import { VaultLocaleToggle, useVaultLocale } from "../i18n";

export function FirstRunScreen({ onCreate, onPair }: { onCreate: () => void; onPair: () => void }) {
  const { t } = useVaultLocale();
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);

  if (creating) {
    return <CreateVaultScreen onBack={() => setCreating(false)} />;
  }
  if (joining) {
    return <JoinWithCodeScreen onBack={() => setJoining(false)} />;
  }

  return (
    <main
      data-testid="vault-first-run"
      className="relative flex min-h-screen flex-col items-center justify-center gap-8 bg-vk-bg p-6 text-vk-text"
    >
      <div className="absolute top-4 right-4">
        <VaultLocaleToggle />
      </div>
      <div className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight">VaultKeepR</h1>
        <p className="mt-2 max-w-md text-sm text-vk-muted">{t("firstRunSubtitle")}</p>
      </div>
      <div className="grid w-full max-w-2xl gap-4 sm:grid-cols-3">
        <button
          type="button"
          data-testid="create-vault-choice"
          onClick={() => {
            setCreating(true);
            onCreate();
          }}
          className="vk-panel flex flex-col items-start gap-2 p-6 text-left transition hover:bg-vk-surface-hover duration-200 ease-vk"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
            <Plus size={20} strokeWidth={2} />
          </span>
          <span className="font-semibold">{t("firstRunCreateTitle")}</span>
          <span className="text-sm text-vk-muted">{t("firstRunCreateBody")}</span>
        </button>
        <button
          type="button"
          data-testid="pair-vault-choice"
          onClick={onPair}
          className="vk-panel flex flex-col items-start gap-2 p-6 text-left transition hover:bg-vk-surface-hover duration-200 ease-vk"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
            <QrCode size={20} strokeWidth={2} />
          </span>
          <span className="font-semibold">{t("firstRunPairTitle")}</span>
          <span className="text-sm text-vk-muted">{t("firstRunPairBody")}</span>
        </button>
        <button
          type="button"
          data-testid="join-code-vault-choice"
          onClick={() => setJoining(true)}
          className="vk-panel flex flex-col items-start gap-2 p-6 text-left transition hover:bg-vk-surface-hover duration-200 ease-vk"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
            <KeyRound size={20} strokeWidth={2} />
          </span>
          <span className="font-semibold">{t("keyJoinJoinTitle")}</span>
          <span className="text-sm text-vk-muted">{t("firstRunJoinCodeBody")}</span>
        </button>
      </div>
    </main>
  );
}