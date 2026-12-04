import { useState, useEffect } from "react";
import { Mail, Plus, Copy, Crown, Trash2, Save } from "lucide-react";
import { useAlias } from "../hooks/useAlias";
import { useIdentity } from "@vaultkeepr/smart-account";
import { usePremium } from "../hooks/usePremium";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { ConfirmDialog } from "./ConfirmDialog";
import { useConfirmDialog } from "../hooks/useConfirmDialog";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { Toggle, Badge, SettingsRow } from "./SettingsUI";

const DESTINATION_KEY = "vaultKeeperAliasDestination";

export function AliasPanel() {
  const { t } = useLocale();
  const confirmDialog = useConfirmDialog();
  const { address: vaultAddress, isPremium: vaultIsPremium } = useVault();
  const { address: identityAddress } = useIdentity();




  const resolvedAddress = vaultAddress || identityAddress || undefined;
  const {
    isPremium: hookIsPremium,
    getUpgradeUrl,
    licenseKey
  } = usePremium(resolvedAddress);
  const isPremium = vaultIsPremium || hookIsPremium;
  const [destination, setDestination] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (typeof chrome !== "undefined" && chrome?.storage?.local) {
      chrome.storage.local.get([DESTINATION_KEY], (r) => {
        if (r[DESTINATION_KEY]) setDestination(r[DESTINATION_KEY] as string);
      });
    } else {
      const v = localStorage.getItem(DESTINATION_KEY);
      if (v) setDestination(v);
    }
  }, []);

  const saveDestination = (v: string) => {
    setDestination(v);
    if (typeof chrome !== "undefined" && chrome?.storage?.local) {
      chrome.storage.local.set({ [DESTINATION_KEY]: v.trim() || "" });
    } else {
      localStorage.setItem(DESTINATION_KEY, v.trim() || "");
    }
  };

  const {
    aliases,
    mainAddress,
    mainAliasActive,
    loading,
    error,
    create,
    toggleActive,
    toggleMainAliasActive,
    refresh,
    canUse,
    remove
  } = useAlias(destination.trim() || null, licenseKey, resolvedAddress || null);

  const handleCreate = async () => {
    if (!canUse) return;
    setCreating(true);
    try {
      await create();
    } finally {
      setCreating(false);
    }
  };


  if (!isPremium) {
    return (
      <div style={{ padding: "14px 18px" }}>
        <SettingsRow
          icon={<Mail size={18} stroke="var(--vk-text-muted)" />}
          iconBg="rgba(99,102,241,0.12)"
          label={t("alias.title")}
          description={t("alias.premiumRequired")}
          action={
          <Badge variant="accent">
              <Crown size={10} /> Premium
            </Badge>
          }
          last />
        
        <a
          href={getUpgradeUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="settings-btn settings-btn-secondary"
          style={{ marginTop: 8, fontSize: 12, textAlign: "center" }}>
          
          {t("header.subscribeAnnual")}
        </a>
      </div>);

  }


  if (!resolvedAddress) {
    return (
      <div style={{ padding: "14px 18px" }}>
        <SettingsRow
          icon={<Mail size={18} stroke="var(--vk-text-muted)" />}
          iconBg="rgba(99,102,241,0.12)"
          label={t("alias.title")}
          description={t("alias.walletRequired")}
          last />
        
      </div>);

  }

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {}
      <div
        style={{
          padding: "14px 18px",
          borderBottom: "1px solid rgba(255,255,255,0.04)"
        }}>
        
        <div
          className="detail-field-label"
          style={{ fontSize: 11, marginBottom: 6 }}>
          
          {t("alias.destinationEmail")}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="email"
            className="add-input"
            placeholder={t("alias.destinationPlaceholder")}
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            onBlur={() => saveDestination(destination)}
            style={{
              flex: 1,
              backgroundColor: "rgba(255,255,255,0.04)",
              border: "1px solid var(--vk-border)",
              color: "var(--vk-text)",
              padding: "10px 14px",
              borderRadius: 8,
              fontSize: 13
            }} />
          
          <button
            type="button"
            className="settings-btn settings-btn-secondary"
            onClick={() => saveDestination(destination)}
            style={{ padding: "10px 12px", width: "auto" }}>
            
            <Save size={16} />
          </button>
        </div>
        <p
          style={{
            fontSize: 11,
            color: "var(--vk-text-muted)",
            marginTop: 6,
            lineHeight: 1.4
          }}>
          
          {t("alias.description")}
        </p>
      </div>

      {error &&
      <div style={{ padding: "8px 18px" }}>
          <span style={{ fontSize: 11, color: "var(--vk-destructive)" }}>
            {error}
          </span>
        </div>
      }

      {}
      <div
        style={{
          padding: "10px 18px",
          display: "flex",
          gap: 8,
          borderBottom: "1px solid rgba(255,255,255,0.04)"
        }}>
        
        <button
          type="button"
          className="settings-btn settings-btn-primary"
          onClick={handleCreate}
          disabled={!canUse || creating}
          style={{ flex: 1 }}>
          
          <Plus size={14} />
          {creating ? t("common.loading") : t("alias.create")}
        </button>
        <button
          type="button"
          className="settings-btn settings-btn-secondary"
          onClick={refresh}
          disabled={loading}>
          
          {t("common.sync")}
        </button>
      </div>

      {}
      {mainAddress && mainAliasActive != null &&
      <SettingsRow
        icon={
        <Mail size={18} stroke={mainAliasActive ? "#34d399" : "#ef4444"} />
        }
        iconBg={
        mainAliasActive ? "rgba(52,211,153,0.12)" : "rgba(239,68,68,0.12)"
        }
        label={t("alias.mainAddress")}
        description={mainAddress}
        action={
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
            type="button"
            className="btn-copy"
            onClick={() => copyWithAutoClear(mainAddress)}
            style={{ padding: "4px 8px" }}>
            
                <Copy size={12} />
              </button>
              <Toggle
            on={mainAliasActive}
            onChange={(v) => toggleMainAliasActive(v)} />
          
            </div>
        } />

      }

      {}
      {loading && aliases.length === 0 ?
      <div
        style={{
          padding: "12px 18px",
          fontSize: 12,
          color: "var(--vk-text-muted)"
        }}>
        
          {t("common.loading")}
        </div> :
      aliases.length === 0 ?
      <div
        style={{
          padding: "12px 18px",
          fontSize: 12,
          color: "var(--vk-text-muted)"
        }}>
        
          {t("alias.empty")}
        </div> :

      aliases.map((a) =>
      <SettingsRow
        key={a.id}
        icon={
        <Mail
          size={16}
          stroke={a.active ? "var(--vk-accent)" : "var(--vk-text-muted)"} />

        }
        iconBg={
        a.active ? "rgba(99,102,241,0.12)" : "rgba(255,255,255,0.06)"
        }
        label={a.address}
        description={a.siteName || undefined}
        action={
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
            type="button"
            className="btn-copy"
            onClick={() => copyWithAutoClear(a.address)}
            style={{ padding: "4px 8px" }}>
            
                  <Copy size={12} />
                </button>
                <Toggle on={a.active} onChange={(v) => toggleActive(a.id, v)} />
                <button
            type="button"
            className="btn-copy"
            onClick={() => {
              const aliasId = a.id;
              confirmDialog.ask({
                title: t("common.delete"),
                message: "Êtes-vous sûr de vouloir supprimer cet alias ?",
                variant: "danger",
                confirmLabel: t("common.delete"),
                onConfirm: () => {void remove(aliasId);}
              });
            }}
            style={{ padding: "4px 8px", color: "#ef4444" }}>
            
                  <Trash2 size={14} />
                </button>
              </div>
        } />

      )
      }
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.req?.title || ""}
        message={confirmDialog.req?.message || ""}
        variant={confirmDialog.req?.variant || "danger"}
        confirmLabel={confirmDialog.req?.confirmLabel}
        cancelLabel={confirmDialog.req?.cancelLabel}
        onConfirm={() => {
          confirmDialog.req?.onConfirm();
          confirmDialog.close();
        }}
        onCancel={confirmDialog.close} />
      
    </div>);

}