"use client";

import { useCallback, useEffect, useState } from "react";
import { AtSign, Copy, Crown, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button, ConfirmDialog, EmptyState, Input, SectionHeader, useToasts } from "@vaultkeepr/ui";
import { useVault, type WalletSignedAuth } from "@/lib/vault-web/useVault";
import { vaultApiBase } from "@/lib/vault-web/vaultApiBase";
import { useVaultLocale, type VaultMessageKey } from "../i18n";

interface AliasItem {
  id: string;
  address: string;
  siteName: string | null;
  active: boolean;
}

interface AliasListResponse {
  mainAddress: string | null;
  mainAliasActive?: boolean | null;
  aliases: AliasItem[];
}

export interface PremiumView {
  isPremium: boolean;
  licenseKey: string | null;
  tierLabel: string;
}

const DESTINATION_KEY = "vaultKeeperAliasDestination";

function authQuery(auth: WalletSignedAuth): string {
  return `wallet=${encodeURIComponent(auth.wallet)}&signature=${encodeURIComponent(auth.signature)}&message=${encodeURIComponent(auth.message)}`;
}

function mainAliasActiveOf(data: AliasListResponse | null): boolean | null {
  if (!data || data.mainAddress == null) return null;
  return typeof data.mainAliasActive === "boolean" ? data.mainAliasActive : true;
}

interface AliasPanelProps {
  premium: PremiumView | null;
}

export function AliasPanel({ premium }: AliasPanelProps) {
  const { t } = useVaultLocale();
  const { walletAddress, signWalletAuth } = useVault();
  const { push } = useToasts();
  const [destination, setDestination] = useState("");
  const [data, setData] = useState<AliasListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<VaultMessageKey | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AliasItem | null>(null);

  useEffect(() => {
    try {
      const v = localStorage.getItem(DESTINATION_KEY);
      if (v) setDestination(v);
    } catch {}
  }, []);

  const saveDestination = (v: string) => {
    setDestination(v);
    try {
      localStorage.setItem(DESTINATION_KEY, v.trim() || "");
    } catch {}
  };

  const load = useCallback(async () => {
    if (!walletAddress) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const auth = await signWalletAuth();
      if (!auth) throw new Error("aliasWalletRequired");
      const res = await fetch(`${vaultApiBase()}/api/alias?${authQuery(auth)}`);
      if (!res.ok) throw new Error("aliasError");
      setData((await res.json()) as AliasListResponse);
    } catch (e) {
      const key = e instanceof Error && e.message !== "aliasError" ? "aliasWalletRequired" : "aliasError";
      setError(key);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [walletAddress, signWalletAuth]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    const trimmed = destination.trim();
    if (!walletAddress || !trimmed || creating) return;
    setCreating(true);
    setError(null);
    try {
      const auth = await signWalletAuth();
      if (!auth) throw new Error("aliasWalletRequired");
      const res = await fetch(`${vaultApiBase()}/api/alias`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletAddress: auth.wallet,
          signature: auth.signature,
          message: auth.message,
          realDestination: trimmed,
          siteName: null,
          ...(premium?.licenseKey ? { licenseKey: premium.licenseKey } : {})
        })
      });
      if (!res.ok) throw new Error("aliasError");
      const created = (await res.json()) as AliasItem;
      setData((prev) =>
        prev
          ? { ...prev, aliases: [...prev.aliases, created] }
          : { mainAddress: null, mainAliasActive: null, aliases: [created] }
      );
      push(t("aliasCreated"), "success");
    } catch (e) {
      setError(e instanceof Error && e.message === "aliasWalletRequired" ? "aliasWalletRequired" : "aliasError");
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (alias: AliasItem, active: boolean) => {
    const auth = await signWalletAuth();
    if (!auth) {
      setError("aliasWalletRequired");
      return;
    }
    const res = await fetch(`${vaultApiBase()}/api/alias/${alias.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        walletAddress: auth.wallet,
        signature: auth.signature,
        message: auth.message,
        active
      })
    });
    if (!res.ok) {
      setError("aliasError");
      return;
    }
    setData((prev) =>
      prev ? { ...prev, aliases: prev.aliases.map((a) => (a.id === alias.id ? { ...a, active } : a)) } : prev
    );
  };

  const handleToggleMain = async (active: boolean) => {
    const auth = await signWalletAuth();
    if (!auth) {
      setError("aliasWalletRequired");
      return;
    }
    const res = await fetch(`${vaultApiBase()}/api/alias/main`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        walletAddress: auth.wallet,
        signature: auth.signature,
        message: auth.message,
        mainAliasActive: active
      })
    });
    if (!res.ok) {
      setError("aliasError");
      return;
    }
    setData((prev) => (prev ? { ...prev, mainAliasActive: active } : prev));
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const auth = await signWalletAuth();
    if (!auth) {
      setError("aliasWalletRequired");
      return;
    }
    const res = await fetch(`${vaultApiBase()}/api/alias/${target.id}?${authQuery(auth)}`, { method: "DELETE" });
    if (!res.ok) {
      setError("aliasError");
      return;
    }
    setData((prev) => (prev ? { ...prev, aliases: prev.aliases.filter((a) => a.id !== target.id) } : prev));
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      push(t("copied"), "success");
    } catch {
      push(t("copyFailed"), "danger");
    }
  };

  if (!walletAddress) {
    return (
      <div className="flex flex-col gap-3">
        <SectionHeader title={t("aliasTitle")} />
        <p className="text-sm text-vk-muted">{t("aliasWalletRequired")}</p>
      </div>
    );
  }

  if (premium && !premium.isPremium) {
    return (
      <div className="flex flex-col gap-3">
        <SectionHeader
          title={t("aliasTitle")}
          action={
            <span className="inline-flex items-center gap-1 rounded-vk-sm bg-vk-surface-hover px-2 py-0.5 text-xs font-medium text-vk-muted">
              <Crown size={10} /> Premium
            </span>
          }
        />
        <p className="text-sm text-vk-muted">{t("aliasPremiumRequired")}</p>
        <a
          href="/premium"
          className="w-fit rounded-vk-sm border border-vk-border bg-vk-surface px-4 py-2 text-sm font-medium text-vk-accent transition ease-vk hover:bg-vk-surface-hover"
        >
          {t("aliasUpgrade")}
        </a>
      </div>
    );
  }

  const aliases = data?.aliases ?? [];
  const mainAddress = data?.mainAddress ?? null;
  const mainActive = mainAliasActiveOf(data);

  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t("aliasTitle")}
        action={
          <Button
            type="button"
            data-testid="alias-refresh"
            aria-label={t("aliasTitle")}
            onClick={() => {
              void load();
            }}
            variant="ghost"
            size="icon"
          >
            <RefreshCw size={14} />
          </Button>
        }
      />
      {error ? (
        <p role="alert" data-testid="alias-error" className="text-sm text-vk-destructive">
          {t(error)}
        </p>
      ) : null}
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-vk-muted">{t("aliasMainAddress")}</span>
        <div className="flex items-center gap-2">
          <span className="break-all font-mono text-vk-text">
            {mainAddress ?? "—"}
          </span>
          {mainAddress ? (
            <>
              <button
                type="button"
                data-testid="alias-copy-main"
                onClick={() => {
                  void copy(mainAddress);
                }}
                className="rounded-vk-sm border border-vk-border px-2 py-1 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
              >
                {t("copy")}
              </button>
              {mainActive !== null ? (
                <button
                  type="button"
                  data-testid="alias-toggle-main"
                  aria-pressed={mainActive}
                  onClick={() => {
                    void handleToggleMain(!mainActive);
                  }}
                  className={`rounded-vk-sm border px-2 py-1 text-xs font-medium transition ease-vk ${
                    mainActive
                      ? "border-vk-success bg-vk-success-soft text-vk-success"
                      : "border-vk-border bg-vk-surface text-vk-muted hover:bg-vk-surface-hover"
                  }`}
                >
                  {t("aliasActive")}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="alias-destination" className="text-xs font-medium text-vk-muted">
          {t("aliasDestinationLabel")}
        </label>
        <div className="flex items-center gap-2">
          <Input
            id="alias-destination"
            type="email"
            value={destination}
            placeholder={t("aliasDestinationPlaceholder")}
            onChange={(e) => saveDestination(e.target.value)}
            className="px-3 py-2"
          />
          <Button
            type="button"
            data-testid="alias-create"
            disabled={creating || !destination.trim()}
            onClick={() => {
              void handleCreate();
            }}
            variant="secondary"
            className="shrink-0 gap-1.5 px-3"
          >
            <Plus size={14} />
            {t("aliasCreate")}
          </Button>
        </div>
      </div>
      {aliases.length === 0 && !loading ? <EmptyState title={t("aliasEmpty")} /> : null}
      {aliases.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {aliases.map((alias) => (
            <li key={alias.id} data-testid={`alias-item-${alias.id}`}>
              <div className="flex items-center gap-2 rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-2">
                <AtSign size={14} className="shrink-0 text-vk-muted" />
                <span className="min-w-0 flex-1 break-all font-mono text-sm text-vk-text">{alias.address}</span>
                <button
                  type="button"
                  data-testid={`alias-copy-${alias.id}`}
                  aria-label={t("copy")}
                  onClick={() => {
                    void copy(alias.address);
                  }}
                  className="rounded-vk-sm border border-vk-border px-2 py-1 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
                >
                  <Copy size={12} />
                </button>
                <button
                  type="button"
                  data-testid={`alias-toggle-${alias.id}`}
                  aria-pressed={alias.active}
                  onClick={() => {
                    void handleToggle(alias, !alias.active);
                  }}
                  className={`rounded-vk-sm border px-2 py-1 text-xs font-medium transition ease-vk ${
                    alias.active
                      ? "border-vk-success bg-vk-success-soft text-vk-success"
                      : "border-vk-border bg-vk-surface text-vk-muted hover:bg-vk-surface-hover"
                  }`}
                >
                  {t("aliasActive")}
                </button>
                <Button
                  type="button"
                  data-testid={`alias-delete-${alias.id}`}
                  aria-label={t("deleteEntry")}
                  onClick={() => setDeleteTarget(alias)}
                  variant="danger-outline"
                  size="xs"
                >
                  <Trash2 size={12} />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <ConfirmDialog
        open={deleteTarget !== null}
        title={t("deleteEntry")}
        body={t("aliasDeleteBody")}
        confirmLabel={t("confirmDelete")}
        cancelLabel={t("confirmCancel")}
        destructive
        confirmTestId="alias-delete-confirm"
        onConfirm={() => {
          void handleDelete();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
