"use client";

import { useContext, useEffect, useState } from "react";
import { KeyRound, Puzzle, ShieldAlert, Trash2 } from "lucide-react";
import { Button, Checkbox, ConfirmDialog, Input, SectionHeader, Select, Tabs, useToasts } from "@vaultkeepr/ui";
import { bytesToHex, deriveKeyFromPasswordArgon2, hexToBytes } from "@vaultkeepr/core";
import { useVault } from "@/lib/vault-web/useVault";
import { createIndexedDbVaultStore } from "@/lib/vault-web/storeIndexedDb";
import { resolveLocalIdentity, resolveIdentityPair, addressOnlyAccount, type SyncIdentity } from "@/lib/vault-web/syncIdentity";
import { clearGenHistory } from "@/lib/vault-web/genHistory";
import { deriveWebLocalIdentityAccount, isValidVaultSecretKey } from "@/lib/vault-web/webLocalIdentity";
import { VaultContext, type SyncStatus } from "@/lib/vault-web/VaultProvider";
import type { StoredPrfCredential } from "@/lib/vault-web/store";
import { useVaultLocale, VaultLocaleToggle, type Locale, type VaultMessageKey } from "../i18n";
import { usePasskeyEnroll } from "./usePasskeyEnroll";
import type { Settings } from "./settingsStore";
import { DataSection } from "./DataSection";
import { PairSendPanel } from "./PairSendPanel";
import { KeyJoinPanel } from "./KeyJoinPanel";
import { ShamirSetup } from "./ShamirSetup";
import { ShamirRecovery } from "./ShamirRecovery";
import { LegacySwitchPanel } from "./LegacySwitchPanel";
import { BillingSection } from "./BillingSection";
import { logger } from "@vaultkeepr/logger";

type SettingsSection = "security" | "data" | "legacySwitch" | "recovery" | "sync" | "billing" | "general" | "danger";

const SECTIONS: { id: SettingsSection; labelKey: VaultMessageKey }[] = [
  { id: "security", labelKey: "settingsSectionSecurity" },
  { id: "data", labelKey: "settingsSectionData" },
  { id: "legacySwitch", labelKey: "settingsSectionLegacySwitch" },
  { id: "recovery", labelKey: "settingsSectionRecovery" },
  { id: "sync", labelKey: "settingsSectionSync" },
  { id: "billing", labelKey: "settingsSectionBilling" },
  { id: "general", labelKey: "settingsSectionGeneral" },
  { id: "danger", labelKey: "settingsSectionDanger" }
];

const AUTO_LOCK_CHOICES: { value: string; labelKey: VaultMessageKey }[] = [
  { value: "60000", labelKey: "settingsAutoLock1m" },
  { value: "300000", labelKey: "settingsAutoLock5m" },
  { value: "900000", labelKey: "settingsAutoLock15m" },
  { value: "3600000", labelKey: "settingsAutoLock60m" },
  { value: "0", labelKey: "settingsAutoLockNever" }
];

const CLIPBOARD_CHOICES: { value: string; labelKey: VaultMessageKey }[] = [
  { value: "10000", labelKey: "settingsClipboard10s" },
  { value: "30000", labelKey: "settingsClipboard30s" },
  { value: "60000", labelKey: "settingsClipboard60s" },
  { value: "0", labelKey: "settingsClipboardOff" }
];

export function backupStatusLabelKey(status: "saved" | "pending" | "failed"): VaultMessageKey {
  if (status === "saved") return "backupSaved";
  if (status === "pending") return "backupPending";
  return "backupFailed";
}

export function syncStatusLabelKey(status: SyncStatus): VaultMessageKey {
  if (status === "synced") return "syncSynced";
  if (status === "syncing") return "syncSyncing";
  if (status === "error") return "syncError";
  if (status === "offline") return "syncOffline";
  return "syncStatus";
}

/**
 * Maps a sync failure to a user-facing message instead of showing the raw
 * internal token (e.g. `sync-upload-failed-500`). Unknown errors fall back to
 * a safe generic copy so no server string ever leaks into the interface.
 */
export function syncErrorLabelKey(error: string | null | undefined): VaultMessageKey {
  if (!error) return "syncErrorGeneric";
  if (error.startsWith("sync-upload-failed")) return "syncErrorUpload";
  if (error.startsWith("sync-cid-failed")) return "syncErrorFetch";
  if (error === "sync-auth-failed") return "syncErrorAuth";
  if (error.startsWith("sync-identity-")) return "syncErrorIdentity";
  return "syncErrorGeneric";
}

export function maskWalletAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function canonicalIdentityAddress(aaAddress: string | null, eoaAddress: string): string {
  return aaAddress ?? eoaAddress;
}

interface CanonicalIdentity {
  aaAddress: string | null;
  eoaAddress: string;
  paired: boolean;
}

function IdentityView() {
  const { t } = useVaultLocale();
  const [identity, setIdentity] = useState<CanonicalIdentity | null>(null);

  useEffect(() => {
    let cancelled = false;
    void createIndexedDbVaultStore()
      .get()
      .then(async (blob) => {
        if (cancelled || !blob?.syncWalletAddress) return;
        const eoaAddress = blob.syncWalletAddress;
        const pair = await resolveIdentityPair(addressOnlyAccount(eoaAddress));
        if (cancelled) return;
        setIdentity({ aaAddress: pair.aaAddress, eoaAddress, paired: Boolean(blob.pairWalletAddress) });
      })
      .catch((e) => { logger.warn("[web] identity read (settings) failed:", (e as Error)?.message); return undefined; });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div data-testid="identity-view" className="flex flex-col gap-2">
      <SectionHeader title={t("settingsIdentityTitle")} />
      {identity ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-vk-text">{t("settingsIdentityOwner")}</span>
            <span data-testid="identity-source" className="text-sm text-vk-muted">
              {identity.paired ? t("settingsIdentityOwnerPaired") : t("settingsIdentityOwnerLocal")}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-vk-text">{t("settingsIdentityAddressLabel")}</span>
            <span data-testid="identity-address" className="font-mono text-sm text-vk-muted select-all">
              {maskWalletAddress(canonicalIdentityAddress(identity.aaAddress, identity.eoaAddress))}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-vk-text">{t("settingsIdentityEoaLabel")}</span>
            <span data-testid="identity-eoa-sub" className="font-mono text-xs text-vk-muted select-all">
              {maskWalletAddress(identity.eoaAddress)}
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function formatSyncedAt(syncedAt: number, locale: Locale): string {
  return new Date(syncedAt).toLocaleString(locale === "fr" ? "fr-FR" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

export function dangerGate(input: string, expected: string): boolean {
  return input.trim() === expected;
}

const DANGER_GATE_WORD = "DELETE";

const LEGACY_LOCAL_KEYS = [
  "vaultKeeperLegacyClaims",
  "vaultKeeperLegacyPendingClaims",
  "vaultKeeperLegacyBeneficiaries"
];

export async function purgeLocalData(): Promise<void> {
  const store = createIndexedDbVaultStore();
  await store.clear();
  const doomed: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key && (key.startsWith("vk-") || LEGACY_LOCAL_KEYS.includes(key))) doomed.push(key);
  }
  for (const key of doomed) window.localStorage.removeItem(key);
}

interface DangerState {
  phase: "idle" | "gate" | "code";
  busy: boolean;
  error: boolean;
}

function DangerSection() {
  const { t, locale } = useVaultLocale();
  const { push } = useToasts();
  const { state } = useVault();
  const [deleteState, setDeleteState] = useState<DangerState>({ phase: "idle", busy: false, error: false });
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteGate, setDeleteGate] = useState("");
  const [deleteCode, setDeleteCode] = useState("");
  const [purgeState, setPurgeState] = useState<DangerState>({ phase: "idle", busy: false, error: false });
  const [purgeDialogOpen, setPurgeDialogOpen] = useState(false);
  const [purgeGate, setPurgeGate] = useState("");

  const finishLocally = async (message: VaultMessageKey): Promise<never> => {
    push(t(message), "success");
    await purgeLocalData();
    window.location.reload();
    throw new Error("vault-purged");
  };

  const resolveSigningIdentity = async (password: string): Promise<SyncIdentity> => {
    const blob = await createIndexedDbVaultStore().get();
    const vaultSecretKey = state.status === "unlocked" ? state.vault?.secretKey ?? null : null;
    if (vaultSecretKey && isValidVaultSecretKey(vaultSecretKey)) {
      const account = await deriveWebLocalIdentityAccount(password, vaultSecretKey);
      const identity: SyncIdentity = { account, address: account.address, source: "local" };
      if (blob?.syncWalletAddress && identity.address.toLowerCase() !== blob.syncWalletAddress.toLowerCase()) {
        throw new Error("sync-identity-mismatch");
      }
      return identity;
    }
    if (!blob?.kdfSaltHex) throw new Error("kdf-salt-missing");
    const ownerKeyHex = bytesToHex(await deriveKeyFromPasswordArgon2(password, hexToBytes(blob.kdfSaltHex)));
    const identity = resolveLocalIdentity(ownerKeyHex);
    if (blob.syncWalletAddress && identity.address.toLowerCase() !== blob.syncWalletAddress.toLowerCase()) {
      throw new Error("sync-identity-mismatch");
    }
    return identity;
  };

  const requestDeletionCode = async (): Promise<void> => {
    if (!dangerGate(deleteGate, DANGER_GATE_WORD) || !deleteEmail.trim() || !deletePassword) return;
    setDeleteState({ phase: "gate", busy: true, error: false });
    try {
      const identity = await resolveSigningIdentity(deletePassword);
      const walletAddress = identity.address;
      const message = `VaultKeepR: Send deletion OTP for ${walletAddress.toLowerCase()} to ${deleteEmail.trim().toLowerCase()}`;
      const signature = await identity.account.signMessage({ message });
      const res = await fetch("/api/vault-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress, email: deleteEmail.trim().toLowerCase(), message, signature, locale })
      });
      if (!res.ok) throw new Error("delete-request-failed");
      setDeleteEmail(deleteEmail.trim().toLowerCase());
      setDeleteGate("");
      setDeleteState({ phase: "code", busy: false, error: false });
    } catch {
      setDeleteState({ phase: "gate", busy: false, error: true });
    }
  };

  const confirmDeletion = async (): Promise<void> => {
    if (!deleteCode.trim()) return;
    setDeleteState({ phase: "code", busy: true, error: false });
    try {
      const identity = await resolveSigningIdentity(deletePassword);
      const walletAddress = identity.address;
      const message = `VaultKeepR: Confirm vault deletion for ${walletAddress.toLowerCase()}`;
      const signature = await identity.account.signMessage({ message });
      const res = await fetch("/api/vault-delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress, code: deleteCode.trim(), message, signature })
      });
      if (!res.ok) throw new Error("delete-confirm-failed");
      await finishLocally("settingsDangerDeleted");
    } catch {
      setDeleteState({ phase: "code", busy: false, error: true });
    }
  };

  const confirmPurge = async (): Promise<void> => {
    if (!dangerGate(purgeGate, DANGER_GATE_WORD)) return;
    setPurgeState({ phase: "gate", busy: true, error: false });
    try {
      await finishLocally("settingsDangerPurged");
    } catch {
      setPurgeState({ phase: "gate", busy: false, error: true });
    }
  };

  const deleteGateReady = dangerGate(deleteGate, DANGER_GATE_WORD) && deleteEmail.trim().length > 0 && deletePassword.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <SectionHeader title={t("settingsDangerDeleteTitle")} />
        <p className="text-sm text-vk-muted">{t("settingsDangerDeleteDescription")}</p>
        <Button
          type="button"
          data-testid="danger-delete-vault"
          onClick={() => {
            setDeleteState({ phase: "gate", busy: false, error: false });
            setDeleteEmail("");
            setDeletePassword("");
            setDeleteGate("");
            setDeleteCode("");
            setDeleteDialogOpen(true);
          }}
          variant="danger-outline"
          className="self-start"
        >
          {t("settingsDangerDeleteAction")}
        </Button>
      </div>

      {deleteState.phase !== "idle" ? (
        <div className="flex flex-col gap-3 rounded-vk-sm border border-vk-destructive bg-vk-destructive-soft p-3">
          {deleteState.error ? (
            <p data-testid="danger-error" role="alert" className="text-sm text-vk-destructive">
              {t("settingsDangerError")}
            </p>
          ) : null}
          <label className="flex flex-col gap-1 text-sm text-vk-text">
            {t("settingsDangerDeleteEmailLabel")}
            <Input
              type="email"
              data-testid="danger-delete-email"
              value={deleteEmail}
              onChange={(e) => setDeleteEmail(e.target.value)}
              className="px-3 py-1.5"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-vk-text">
            {t("settingsDangerDeletePasswordLabel")}
            <Input
              type="password"
              data-testid="danger-delete-password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              className="px-3 py-1.5"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-vk-destructive">
            {t("settingsDangerDeleteGateHint")}
            <Input
              type="text"
              data-testid="danger-confirm-input"
              value={deleteGate}
              onChange={(e) => setDeleteGate(e.target.value)}
              aria-label={t("settingsDangerDeleteGateHint")}
              className="max-w-56 px-3 py-1.5 font-mono"
            />
          </label>
          {deleteState.phase === "gate" ? (
            <Button
              type="button"
              data-testid="danger-delete-request"
              disabled={!deleteGateReady || deleteState.busy}
              onClick={() => void requestDeletionCode()}
              variant="destructive"
              className="self-start"
            >
              {t("settingsDangerDeleteRequest")}
            </Button>
          ) : (
            <>
              <label className="flex flex-col gap-1 text-sm text-vk-text">
                {t("settingsDangerDeleteCodeLabel")}
                <Input
                  type="text"
                  data-testid="danger-delete-code"
                  value={deleteCode}
                  onChange={(e) => setDeleteCode(e.target.value)}
                  className="max-w-56 px-3 py-1.5 font-mono"
                />
              </label>
              <Button
                type="button"
                data-testid="danger-confirm-delete"
                disabled={deleteCode.trim().length === 0 || deleteState.busy}
                onClick={() => void confirmDeletion()}
                variant="destructive"
                className="self-start"
              >
                {t("settingsDangerDeleteConfirm")}
              </Button>
            </>
          )}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <SectionHeader title={t("settingsDangerPurgeTitle")} />
        <p className="text-sm text-vk-muted">{t("settingsDangerPurgeDescription")}</p>
        <Button
          type="button"
          data-testid="danger-purge-local"
          onClick={() => {
            setPurgeState({ phase: "gate", busy: false, error: false });
            setPurgeGate("");
            setPurgeDialogOpen(true);
          }}
          variant="danger-outline"
          className="self-start"
        >
          {t("settingsDangerPurgeAction")}
        </Button>
      </div>

      {purgeState.phase !== "idle" ? (
        <div className="flex flex-col gap-3 rounded-vk-sm border border-vk-destructive bg-vk-destructive-soft p-3">
          {purgeState.error ? (
            <p data-testid="danger-purge-error" role="alert" className="text-sm text-vk-destructive">
              {t("settingsDangerError")}
            </p>
          ) : null}
          <label className="flex flex-col gap-1 text-xs text-vk-destructive">
            {t("settingsDangerPurgeGateHint")}
            <Input
              type="text"
              data-testid="danger-purge-confirm-input"
              value={purgeGate}
              onChange={(e) => setPurgeGate(e.target.value)}
              aria-label={t("settingsDangerPurgeGateHint")}
              className="max-w-56 px-3 py-1.5 font-mono"
            />
          </label>
          <Button
            type="button"
            data-testid="danger-purge-confirm"
            disabled={!dangerGate(purgeGate, DANGER_GATE_WORD) || purgeState.busy}
            onClick={() => void confirmPurge()}
            variant="destructive"
            className="self-start"
          >
            {t("settingsDangerPurgeConfirm")}
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteDialogOpen}
        title={t("settingsDangerDeleteConfirmTitle")}
        body={t("settingsDangerDeleteConfirmBody")}
        confirmLabel={t("settingsDangerDeleteAction")}
        cancelLabel={t("cancel")}
        destructive
        busy={deleteState.busy}
        confirmTestId="danger-delete-dialog-confirm"
        onConfirm={() => setDeleteDialogOpen(false)}
        onCancel={() => {
          setDeleteDialogOpen(false);
          setDeleteState({ phase: "idle", busy: false, error: false });
        }}
      />

      <ConfirmDialog
        open={purgeDialogOpen}
        title={t("settingsDangerPurgeConfirmTitle")}
        body={t("settingsDangerPurgeConfirmBody")}
        confirmLabel={t("settingsDangerPurgeAction")}
        cancelLabel={t("cancel")}
        destructive
        busy={purgeState.busy}
        confirmTestId="danger-purge-dialog-confirm"
        onConfirm={() => setPurgeDialogOpen(false)}
        onCancel={() => {
          setPurgeDialogOpen(false);
          setPurgeState({ phase: "idle", busy: false, error: false });
        }}
      />
    </div>
  );
}

function SyncSection() {
  const { syncState, syncNow, remoteCid, backupStatus } = useVault();
  const { t, locale } = useVaultLocale();
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void createIndexedDbVaultStore()
      .get()
      .then((blob) => {
        if (!cancelled) setAddress(blob?.syncWalletAddress ?? null);
      })
      .catch((e) => { logger.warn("[web] sync address read (settings) failed:", (e as Error)?.message); return undefined; });
    return () => {
      cancelled = true;
    };
  }, []);

  const lastSyncLabel =
    syncState.syncedAt === null ? t("settingsSyncLastNone") : formatSyncedAt(syncState.syncedAt, locale);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-vk-text">{t("settingsSyncStatusLabel")}</span>
        <span data-testid="settings-sync-status" className="text-sm text-vk-muted">
          {backupStatus ? t(backupStatusLabelKey(backupStatus)) : t(syncStatusLabelKey(syncState.status))}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm text-vk-text">{t("settingsSyncCidLabel")}</span>
        <span data-testid="settings-sync-cid" className="font-mono text-xs text-vk-muted break-all select-all">
          {remoteCid ?? t("settingsSyncCidNone")}
        </span>
      </div>
      {syncState.status === "error" && syncState.error ? (
        <p data-testid="settings-sync-error" role="alert" className="text-xs text-vk-destructive break-all">
          {t(syncErrorLabelKey(syncState.error))}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-vk-text">{t("settingsSyncLastLabel")}</span>
        <span data-testid="settings-sync-last" className="text-sm text-vk-muted">
          {lastSyncLabel}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-vk-text">{t("settingsSyncAddressLabel")}</span>
        <span data-testid="settings-sync-address" className="font-mono text-sm text-vk-muted">
          {address ? maskWalletAddress(address) : t("settingsSyncAddressNone")}
        </span>
      </div>
      <Button
        type="button"
        data-testid="settings-sync-now"
        onClick={() => {
          syncNow().catch((e) => console.warn("[VK] sync now failed:", e));
        }}
        variant="secondary"
        size="sm"
        className="self-start text-sm"
      >
        {t("syncNow")}
      </Button>
    </div>
  );
}

interface SettingsPanelProps {
  settings: Settings;
  update(patch: Partial<Settings>): void;
  onOpenVault?: () => void;
  onOpenPair?: () => void;
  premium?: { isPremium: boolean } | null;
}

function BackupPasswordSection({ onBack }: { onBack: () => void }) {
  const vault = useVault();
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);

  const handleSave = async () => {
    if (busy) return;
    if (password.length < 12) {
      setError(t("backupPasswordTooShort"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("backupPasswordMismatch"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await vault.setBackupPassword(password);
      push(t("backupPasswordSetToast"), "success");
      setPassword("");
      setConfirmPassword("");
    } catch (e) {
      setError(
        e instanceof Error && e.message === "backupPasswordTooShort"
          ? t("backupPasswordTooShort")
          : t("errorGeneric")
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setRemoveOpen(false);
    try {
      await vault.removeBackupPassword();
      push(t("backupPasswordRemovedToast"), "success");
    } catch {
      push(t("errorGeneric"), "danger");
    }
  };

  const isSet = vault.backupPasswordSet;

  return (
    <div data-testid="backup-password-section" className="flex flex-col gap-4">
      <SectionHeader title={t("backupPasswordTitle")} />
      <p className="text-sm text-vk-muted">{t("backupPasswordDescription")}</p>
      {isSet ? (
        <p
          data-testid="backup-password-status"
          className="rounded-vk-sm border border-vk-success bg-vk-success-soft p-3 text-sm text-vk-success"
        >
          {t("backupPasswordSetToast")}
        </p>
      ) : null}
      <label className="flex flex-col gap-1 text-sm text-vk-text">
        {t("backupPasswordTitle")}
        <Input
          type="password"
          data-testid="backup-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError(null);
          }}
          autoComplete="new-password"
          className="px-3 py-1.5"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm text-vk-text">
        {t("backupPasswordConfirmLabel")}
        <Input
          type="password"
          data-testid="backup-password-confirm"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            setError(null);
          }}
          autoComplete="new-password"
          className="px-3 py-1.5"
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-vk-destructive">
          {error}
        </p>
      ) : null}
      <Button variant="accent-ink"
        type="button"
        data-testid="backup-create"
        disabled={busy || !password || !confirmPassword}
        onClick={() => void handleSave()}
        className="self-start"
      >
        {isSet ? t("backupPasswordChange") : t("backupPasswordCreate")}
      </Button>
      {isSet ? (
        <Button
          type="button"
          data-testid="backup-password-remove"
          onClick={() => setRemoveOpen(true)}
          variant="danger-outline"
          size="sm"
          className="self-start text-sm"
        >
          {t("backupPasswordRemoveTitle")}
        </Button>
      ) : null}
      <Button type="button" onClick={onBack} variant="secondary" className="self-start">
        {t("back")}
      </Button>
      <ConfirmDialog
        open={removeOpen}
        title={t("backupPasswordRemoveTitle")}
        body={t("backupPasswordRemoveBody")}
        confirmLabel={t("backupPasswordRemoveTitle")}
        cancelLabel={t("cancel")}
        destructive
        confirmTestId="backup-remove-confirm"
        onConfirm={() => void handleRemove()}
        onCancel={() => setRemoveOpen(false)}
      />
    </div>
  );
}

function RecoverySection({ onAdopted }: { onAdopted?: () => void }) {
  const vault = useVault();
  const { t } = useVaultLocale();
  const [view, setView] = useState<"menu" | "setup" | "recovery" | "backup">("menu");
  const needsBackupPassword = vault.requiresBackupPassword && !vault.backupPasswordSet;
  const showBackupPassword = vault.passkeyUnlock || vault.requiresBackupPassword || vault.backupPasswordSet;

  if (view === "setup") {
    return <ShamirSetup onBack={() => setView("menu")} />;
  }
  if (view === "recovery") {
    return <ShamirRecovery onBack={() => setView("menu")} onAdopted={onAdopted} />;
  }
  if (view === "backup") {
    return <BackupPasswordSection onBack={() => setView("menu")} />;
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-vk-muted">{t("shamirSectionIntro")}</p>
      {needsBackupPassword ? (
        <p
          data-testid="shamir-backup-required"
          className="rounded-vk-sm border border-vk-destructive bg-vk-destructive-soft p-3 text-sm text-vk-destructive"
        >
          {t("shamirBackupRequired")}
        </p>
      ) : null}
      <div className={`grid gap-4 ${showBackupPassword ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {showBackupPassword ? (
          <button
            type="button"
            data-testid="backup-password-card"
            onClick={() => setView("backup")}
            className="vk-panel flex flex-col items-start gap-2 p-6 text-left transition hover:bg-vk-surface-hover duration-200 ease-vk"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
              <ShieldAlert size={20} strokeWidth={2} />
            </span>
            <span className="font-semibold">{t("backupPasswordTitle")}</span>
            <span className="text-sm text-vk-muted">{t("backupPasswordCardBody")}</span>
          </button>
        ) : null}
        <button
          type="button"
          data-testid="shamir-setup-card"
          onClick={() => setView(needsBackupPassword ? "backup" : "setup")}
          className="vk-panel flex flex-col items-start gap-2 p-6 text-left transition hover:bg-vk-surface-hover duration-200 ease-vk"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
            <Puzzle size={20} strokeWidth={2} />
          </span>
          <span className="font-semibold">{t("shamirSetupCardTitle")}</span>
          <span className="text-sm text-vk-muted">{t("shamirSetupCardBody")}</span>
        </button>
        <button
          type="button"
          data-testid="shamir-recovery-card"
          onClick={() => setView("recovery")}
          className="vk-panel flex flex-col items-start gap-2 p-6 text-left transition hover:bg-vk-surface-hover duration-200 ease-vk"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
            <KeyRound size={20} strokeWidth={2} />
          </span>
          <span className="font-semibold">{t("shamirRecoveryCardTitle")}</span>
          <span className="text-sm text-vk-muted">{t("shamirRecoveryCardBody")}</span>
        </button>
      </div>
    </div>
  );
}

function PasskeyEnrollSection() {
  const vault = useContext(VaultContext);
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const { enroll, busy, errorKey } = usePasskeyEnroll();
  const [deleteTarget, setDeleteTarget] = useState<StoredPrfCredential | null>(null);
  if (!vault) return null;

  const confirmRemove = async () => {
    if (!deleteTarget) return;
    const credentialId = deleteTarget.credentialId;
    setDeleteTarget(null);
    try {
      await vault.removePrfCredential(credentialId);
      push(t("prfRemoved"), "success");
    } catch (e) {
      push(
        e instanceof Error && e.message === "prfDeleteBlocked" ? t("prfDeleteBlocked") : t("errorGeneric"),
        "danger"
      );
    }
  };

  return (
    <div data-testid="passkey-enroll-section" className="flex flex-col gap-2 border-t border-vk-border pt-4">
      <span className="text-sm font-medium text-vk-text">{t("settingsPrfTitle")}</span>
      <p className="text-xs text-vk-muted">{t("settingsPrfDescription")}</p>
      {errorKey ? (
        <p data-testid="passkey-enroll-error" role="alert" className="text-xs text-vk-destructive">
          {t(errorKey)}
        </p>
      ) : null}
      <Button
        type="button"
        data-testid="passkey-enroll"
        disabled={vault.state?.status !== "unlocked" || busy}
        onClick={() => void enroll()}
        variant="secondary"
        size="sm"
        className="self-start text-sm"
      >
        {t("settingsPrfEnroll")}
      </Button>
      {vault.prfCredentials.length === 0 ? (
        <p data-testid="prf-empty" className="text-xs text-vk-muted">
          {t("settingsPrfEmpty")}
        </p>
      ) : (
        vault.prfCredentials.map((cred) => (
          <div
            key={cred.credentialId}
            data-testid={`prf-credential-${cred.credentialId}`}
            className="flex items-center justify-between gap-2 rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-vk-text">{t(cred.deviceName as VaultMessageKey)}</p>
              <p className="text-xs text-vk-muted">{new Date(cred.createdAt).toLocaleDateString()}</p>
            </div>
            <Button
              type="button"
              data-testid={`prf-remove-${cred.credentialId}`}
              aria-label={t("settingsPrfRemove")}
              onClick={() => setDeleteTarget(cred)}
              variant="danger-outline"
              size="xs"
              className="shrink-0"
            >
              <Trash2 size={12} />
            </Button>
          </div>
        ))
      )}
      <ConfirmDialog
        open={deleteTarget !== null}
        title={t("prfDeleteTitle")}
        body={t("prfDeleteBody")}
        confirmLabel={t("settingsPrfRemove")}
        cancelLabel={t("cancel")}
        destructive
        confirmTestId="prf-delete-confirm"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export function SettingsPanel({ settings, update, onOpenVault, onOpenPair, premium }: SettingsPanelProps) {
  const { t } = useVaultLocale();
  const vault = useContext(VaultContext);
  const [section, setSection] = useState<SettingsSection>("security");
  const active = SECTIONS.find((s) => s.id === section)!;

  return (
    <div data-testid="settings-panel" className="flex flex-col gap-4 p-6">
      <SectionHeader title={t("settingsTitle")} />
      <Tabs
        tabs={SECTIONS.map((s) => ({ id: s.id, label: t(s.labelKey) }))}
        active={section}
        onChange={(id) => setSection(id as SettingsSection)}
        className="flex-wrap"
        testIdPrefix="settings-tab-"
        ariaLabel={t("settingsTitle")}
      />
      <div data-testid={`settings-${section}`} className="vk-panel flex flex-col gap-4 p-4">
        <SectionHeader title={t(active.labelKey)} />
        {section === "security" ? (
          <>
            <div data-testid="auto-lock-select" className="flex items-center justify-between gap-3">
              <span className="text-sm text-vk-text">{t("settingsAutoLockLabel")}</span>
              <div className="w-44">
                <Select
                  id="auto-lock-select"
                  ariaLabel={t("settingsAutoLockLabel")}
                  value={String(settings.autoLockMs)}
                  onChange={(value) => update({ autoLockMs: Number(value) })}
                  options={AUTO_LOCK_CHOICES.map((choice) => ({ value: choice.value, label: t(choice.labelKey) }))}
                />
              </div>
            </div>
            <div data-testid="lock-visibility-toggle">
              <Checkbox
                checked={settings.lockOnHidden}
                onChange={(checked) => update({ lockOnHidden: checked })}
                label={t("settingsLockOnHiddenLabel")}
              />
            </div>
            <div data-testid="clipboard-timeout-select" className="flex items-center justify-between gap-3">
              <span className="text-sm text-vk-text">{t("settingsClipboardClearLabel")}</span>
              <div className="w-44">
                <Select
                  id="clipboard-timeout-select"
                  ariaLabel={t("settingsClipboardClearLabel")}
                  value={String(settings.clipboardClearMs)}
                  onChange={(value) => update({ clipboardClearMs: Number(value) })}
                  options={CLIPBOARD_CHOICES.map((choice) => ({ value: choice.value, label: t(choice.labelKey) }))}
                />
              </div>
            </div>
            <div data-testid="panic-mode-toggle">
              <Checkbox
                checked={settings.panicMode}
                onChange={(checked) => {
                  if (!checked) {
                    // Leaving panic mode locks the vault first: nothing stays
                    // accessible under the relaxed settings without re-auth.
                    vault?.lock();
                    clearGenHistory();
                  }
                  update({ panicMode: checked });
                }}
                label={t("panicModeLabel")}
              />
              {settings.panicMode ? (
                <p className="mt-1 text-xs text-vk-muted">{t("panicModeForced")}</p>
              ) : (
                <p className="mt-1 text-xs text-vk-muted">{t("panicModeDesc")}</p>
              )}
            </div>
            <PasskeyEnrollSection />
          </>
        ) : section === "data" ? (
          <DataSection />
        ) : section === "legacySwitch" ? (
          <LegacySwitchPanel premium={premium} />
        ) : section === "recovery" ? (
          <RecoverySection onAdopted={onOpenVault} />
        ) : section === "billing" ? (
          <BillingSection />
        ) : section === "sync" ? (
          <>
            <IdentityView />
            <SyncSection />
            <KeyJoinPanel />
            <PairSendPanel />
            {onOpenPair ? (
              <div data-testid="pair-receive-section" className="flex flex-col gap-2 border-t border-vk-border pt-4">
                <span className="text-sm font-medium text-vk-text">{t("pairReceiveTitle")}</span>
                <p className="text-sm text-vk-muted">{t("pairReceiveDescription")}</p>
                <Button
                  type="button"
                  data-testid="settings-pair-receive"
                  onClick={onOpenPair}
                  variant="secondary"
                  size="sm"
                  className="self-start text-sm"
                >
                  {t("pairReceiveAction")}
                </Button>
              </div>
            ) : null}
          </>
        ) : section === "general" ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-vk-text">{t("settingsLanguageLabel")}</span>
            <VaultLocaleToggle />
          </div>
        ) : section === "danger" ? (
          <DangerSection />
        ) : (
          <p className="text-sm text-vk-muted">{t("settingsSectionComingSoon")}</p>
        )}
      </div>
    </div>
  );
}
