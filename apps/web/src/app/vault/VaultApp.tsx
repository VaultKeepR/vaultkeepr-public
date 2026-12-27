"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ToastProvider, useToasts } from "@vaultkeepr/ui";
import { isPremiumUntilValid, type PremiumTier } from "@vaultkeepr/premium";
import { fetchWalletPremiumStatus } from "./premiumStatus";
import { useVault } from "@/lib/vault-web/useVault";
import { createIndexedDbVaultStore } from "@/lib/vault-web/storeIndexedDb";
import {
  POST_IMPORT_OFFER_EVENT,
  shouldShowPostImportOffer,
  resolvePostImportNoticeVariant,
  type PostImportOfferBodyKey,
  type PostImportNoticeVariant
} from "@/lib/vault-web/postImportNotice";
import type { VaultMessageKey } from "./i18n";
import type { VaultStatus } from "@/lib/vault-web/state";
import { clearGenHistory } from "@/lib/vault-web/genHistory";
import { FirstRunScreen } from "./screens/FirstRunScreen";
import { PairScreen } from "./screens/PairScreen";
import { PostImportNoticeModal } from "./screens/PostImportNoticeModal";
import { LockedScreen } from "./screens/LockedScreen";
import { VaultMainScreen } from "./screens/VaultMainScreen";
import { CloudPanel } from "./screens/CloudPanel";
import { ToolsPanel } from "./screens/ToolsPanel";
import { SettingsPanel } from "./screens/SettingsPanel";
import { useSettings } from "./screens/settingsStore";
import { CommandPalette } from "./screens/CommandPalette";
import { buildCommands } from "./screens/paletteHelpers";
import { AliasPanel, type PremiumView } from "./screens/AliasPanel";
import { VaultShell } from "./shell/VaultShell";
import type { PanelId } from "./shell/nav";
import { useVaultLocale } from "./i18n";
import type { Vault } from "@vaultkeepr/core";
import { logger } from "@vaultkeepr/logger";

const BUILTIN_PREFIX = "builtin-";

function SyncChip() {
  const { syncState, syncNow, backupStatus } = useVault();
  const { t } = useVaultLocale();
  const effectiveStatus = backupStatus
    ? backupStatus === "saved" ? "synced" : backupStatus === "pending" ? "syncing" : "error"
    : syncState.status;

  const syncLabel = backupStatus
    ? backupStatus === "saved"
      ? t("backupSaved")
      : backupStatus === "pending"
        ? t("backupPending")
        : t("backupFailed")
    : effectiveStatus === "synced"
      ? t("syncSynced")
      : effectiveStatus === "syncing"
        ? t("syncSyncing")
        : effectiveStatus === "error"
          ? t("syncError")
          : effectiveStatus === "offline"
            ? t("syncOffline")
            : t("syncStatus");

  const syncChipClass =
    effectiveStatus === "synced"
      ? "border border-vk-success bg-vk-success-soft text-vk-success hover:opacity-90"
      : effectiveStatus === "syncing"
        ? "border border-vk-warning bg-vk-warning-soft text-vk-warning hover:opacity-90"
        : effectiveStatus === "error" || effectiveStatus === "offline"
          ? "border border-vk-destructive bg-vk-destructive-soft text-vk-destructive hover:opacity-90"
          : "border border-vk-border bg-vk-surface text-vk-muted hover:bg-vk-surface-hover";

  const syncDotClass =
    effectiveStatus === "synced"
      ? "bg-vk-success"
      : effectiveStatus === "syncing"
        ? "animate-pulse bg-vk-warning"
        : effectiveStatus === "error" || effectiveStatus === "offline"
          ? "bg-vk-destructive"
          : "bg-vk-muted";

  const handleSyncNow = () => {
    syncNow().catch(() => undefined);
  };

  return (
    <button
      type="button"
      data-testid="sync-status"
      onClick={handleSyncNow}
      title={syncState.syncedAt ? new Date(syncState.syncedAt).toISOString() : undefined}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${syncChipClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${syncDotClass}`} />
      <span data-testid="sync-now">{syncLabel}</span>
    </button>
  );
}

function CloudScreen() {
  const { state, masterKey, saveVault } = useVault();
  const { push } = useToasts();
  const { t } = useVaultLocale();
  const [saveError, setSaveError] = useState(false);
  const vault = state.vault;
  if (state.status !== "unlocked" || !vault || !masterKey) return null;
  const commit = async (next: Vault): Promise<boolean> => {
    try {
      await saveVault(next);
    } catch {
      setSaveError(true);
      push(t("saveFailedToast"), "danger");
      return false;
    }
    setSaveError(false);
    return true;
  };
  return (
    <div className="flex flex-col">
      {saveError ? (
        <p data-testid="vault-error" role="alert" className="mb-2 text-sm text-vk-destructive">
          {t("errorGeneric")}
        </p>
      ) : null}
      <CloudPanel vault={vault} masterKey={masterKey} commit={commit} />
    </div>
  );
}

function ToolsScreen() {
  const { state } = useVault();
  const vault = state.vault;
  if (!vault) return null;
  return <ToolsPanel entries={vault.entries} />;
}

function ShareScreen() {
  const { t } = useVaultLocale();
  return (
    <div className="flex flex-col gap-3 p-6">
      <h2 className="text-base font-semibold text-vk-text">{t("shareTitle")}</h2>
      <p className="text-sm text-vk-muted">{t("sharePanelPlaceholder")}</p>
    </div>
  );
}

function SettingsScreen({ onOpenVault, onOpenPair, premium }: {
  onOpenVault?: () => void;
  onOpenPair?: () => void;
  premium: PremiumView | null;
}) {
  const { settings, update } = useSettings();
  return <SettingsPanel settings={settings} update={update} onOpenVault={onOpenVault} onOpenPair={onOpenPair} premium={premium} />;
}

const tierLabels: Record<PremiumTier, string> = {
  free: "Free",
  premium: "Premium",
  cloud_pro: "Cloud Pro",
  ultimate: "Ultimate"
};

interface PanelContentProps {
  panel: PanelId;
  selectedId: string | null;
  onSelectEntry(id: string | null): void;
  creating: boolean;
  onCreatingChange(creating: boolean): void;
  activeFolderId: string | null;
  onSelectFolder(folderId: string | null): void;
  onOpenTools(): void;
  onOpenVault(): void;
  onOpenPair(): void;
  premium: PremiumView | null;
}

function AliasScreen({ premium }: { premium: PremiumView | null }) {
  const { walletAddress } = useVault();
  if (!walletAddress) return null;
  return <AliasPanel premium={premium} />;
}

function PanelContent({
  panel,
  selectedId,
  onSelectEntry,
  creating,
  onCreatingChange,
  activeFolderId,
  onSelectFolder,
  onOpenTools,
  onOpenVault,
  onOpenPair,
  premium
}: PanelContentProps) {
  switch (panel) {
    case "vault":
      return (
        <VaultMainScreen
          selectedId={selectedId}
          onSelectEntry={onSelectEntry}
          creating={creating}
          onCreatingChange={onCreatingChange}
          activeFolderId={activeFolderId}
          onSelectFolder={onSelectFolder}
          onOpenTools={onOpenTools}
        />
      );
    default: {
      const content =
        panel === "cloud" ? (
          <CloudScreen />
        ) : panel === "tools" ? (
          <ToolsScreen />
        ) : panel === "share" ? (
          <ShareScreen />
        ) : panel === "alias" ? (
          <AliasScreen premium={premium} />
        ) : (
          <SettingsScreen onOpenVault={onOpenVault} onOpenPair={onOpenPair} premium={premium} />
        );
      return (
        <div className="mx-auto w-full max-w-3xl p-4 md:p-6">
          {content}
        </div>
      );
    }
  }
}

function VaultUnlocked() {
  const { state, lock, walletAddress, signWalletAuth } = useVault();
  const { t } = useVaultLocale();
  const [panel, setPanel] = useState<PanelId>("vault");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [pairOpen, setPairOpen] = useState(false);
  const [premium, setPremium] = useState<{ tier: PremiumTier; premiumUntil: string | null; licenseKey: string | null } | null>(null);
  const vault = state.vault;

  useEffect(() => {
    if (!walletAddress) {
      setPremium(null);
      return;
    }
    let cancelled = false;
    fetchWalletPremiumStatus(walletAddress, signWalletAuth)
      .then((status) => {
        if (!cancelled && status) {
          setPremium({ tier: status.tier, premiumUntil: status.premiumUntil, licenseKey: status.licenseKey });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [walletAddress, signWalletAuth]);

  const premiumTierLabel = useMemo(() => {
    if (!premium) return null;
    if (premium.tier === "free") return null;
    return isPremiumUntilValid(premium.premiumUntil) ? tierLabels[premium.tier] : null;
  }, [premium]);

  const premiumView = useMemo<PremiumView | null>(() => {
    if (!premium) return null;
    const isPremium = premium.tier !== "free" && isPremiumUntilValid(premium.premiumUntil);
    return { isPremium, licenseKey: premium.licenseKey, tierLabel: tierLabels[premium.tier] };
  }, [premium]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const commands = useMemo(() => {
    if (!vault) return [];
    return buildCommands({
      entries: vault.entries,
      folders: (vault.folderTree ?? []).filter(
        (node) => !node.id.startsWith(BUILTIN_PREFIX) && !vault.folderTombstones?.[node.id]
      ),
      actions: [
        {
          id: "action-new-entry",
          label: t("actionNewEntry"),
          run: () => {
            setPanel("vault");
            setCreating(true);
          }
        },
        { id: "action-lock", label: t("actionLock"), run: () => lock() },
        { id: "action-open-cloud", label: t("actionOpenCloud"), run: () => setPanel("cloud") },
        { id: "action-open-tools", label: t("actionOpenTools"), run: () => setPanel("tools") },
        { id: "action-open-share", label: t("actionOpenShare"), run: () => setPanel("share") }
      ],
      onSelectEntry: (id) => {
        setPanel("vault");
        setSelectedId(id);
      },
      onSelectFolder: (id) => {
        setPanel("vault");
        setActiveFolderId(id);
      }
    });
  }, [vault, t, lock]);

  return (
    <ToastProvider>
      <VaultShell
        panel={panel}
        onPanelChange={setPanel}
        syncSlot={<SyncChip />}
        premiumTierLabel={premiumTierLabel}
      >
        <PanelContent
          panel={panel}
          selectedId={selectedId}
          onSelectEntry={setSelectedId}
          creating={creating}
          onCreatingChange={setCreating}
          activeFolderId={activeFolderId}
          onSelectFolder={(id) => {
            // Changer de dossier ramène à la liste : on désélectionne l'entrée ouverte.
            setSelectedId(null);
            setActiveFolderId(id);
          }}
          onOpenTools={() => setPanel("tools")}
          onOpenVault={() => setPanel("vault")}
          onOpenPair={() => setPairOpen(true)}
          premium={premiumView}
        />
        {pairOpen ? (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-vk-bg">
            <PairScreen onCancel={() => setPairOpen(false)} />
          </div>
        ) : null}
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
      </VaultShell>
    </ToastProvider>
  );
}

export function VaultApp() {
  const { state, unlockWithPassword, unlockWithPrf, startPairing, cancelPairing } = useVault();
  const [postImportModal, setPostImportModal] = useState<{
    variant: PostImportNoticeVariant;
    bodyKey?: VaultMessageKey;
  } | null>(null);
  const prevStatusRef = useRef<VaultStatus>(state.status);

  useEffect(() => {
    if (state.status !== "unlocked") {
      clearGenHistory();
    }
  }, [state.status]);

  useEffect(() => {
    const fromPairing = prevStatusRef.current === "pairing";
    const createdLocally = prevStatusRef.current === "no-vault";
    if ((fromPairing || createdLocally) && state.status === "unlocked") {
      const entryKind = state.entryKind;
      if (entryKind === "created" || entryKind === "pair-import" || entryKind === "join-code") {
        void createIndexedDbVaultStore()
          .get()
          .then((blob) => {
            if (!shouldShowPostImportOffer(blob, true)) return;
            const variant = resolvePostImportNoticeVariant(entryKind, blob);
            if (variant) setPostImportModal({ variant });
          })
          .catch((e) => { logger.warn("[web] post-import notice read failed:", (e as Error)?.message); return undefined; });
      }
    }
    prevStatusRef.current = state.status;
  }, [state.status, state.entryKind]);

  useEffect(() => {
    const onOfferRequested = (event: Event) => {
      const bodyKey = ((event as CustomEvent<{ bodyKey?: PostImportOfferBodyKey }>).detail?.bodyKey) ?? "postImportNoticeCreated";
      void createIndexedDbVaultStore()
        .get()
        .then((blob) => {
          if (shouldShowPostImportOffer(blob, true)) setPostImportModal({ variant: "create", bodyKey });
        })
        .catch((e) => { logger.warn("[web] post-import offer read failed:", (e as Error)?.message); return undefined; });
    };
    window.addEventListener(POST_IMPORT_OFFER_EVENT, onOfferRequested);
    return () => window.removeEventListener(POST_IMPORT_OFFER_EVENT, onOfferRequested);
  }, []);

  return (
    <ToastProvider>
      {(() => {
        switch (state.status) {
          case "boot":
            return <div data-testid="vault-boot" />;
          case "no-vault":
            return <FirstRunScreen onCreate={() => undefined} onPair={startPairing} />;
          case "pairing":
            return <PairScreen onCancel={cancelPairing} />;
          case "locked":
            return <LockedScreen onUnlockPassword={unlockWithPassword} onUnlockPrf={unlockWithPrf} />;
          case "unlocked":
            return <VaultUnlocked />;
        }
      })()}
      {postImportModal ? (
        <PostImportNoticeModal
          variant={postImportModal.variant}
          bodyKey={postImportModal.bodyKey}
          onClose={() => setPostImportModal(null)}
        />
      ) : null}
    </ToastProvider>
  );
}
