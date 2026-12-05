import { useState, useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Copy,
  Check,
  ExternalLink,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Key,
  KeyRound,
  User,
  CreditCard,
  Calendar,
  Lock,
  FileText,
  Globe,
  Star,
  Wallet,
  Share2,
  Shield,
  LogIn,
  ChevronLeft } from
"lucide-react";
import { useVault } from "../context/VaultContext";
import { usePremium } from "../hooks/usePremium";
import { useLocale } from "../context/LocaleContext";
import { useConfirmDialog } from "../hooks/useConfirmDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { DEFAULT_GROUP } from "../types";
import {
  entryToIdentity,
  entryToCard,
  entryToSeed,
  getDisplaySiteName,
  maskCardNumber } from
"../lib/entries";
import { apiKeyDaysLeft } from "../lib/apiKey";
import { CARD_BRAND_LABELS } from "../lib/cards";
import { CardBrandLogo } from "./CardBrandLogo";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { getTOTPCode, getTOTPRemainingSeconds } from "@vaultkeepr/core";
import { ColoredPassword } from "./ColoredPassword";
import { getTagColor } from "../lib/tags";
import { formatTotp } from "../lib/format";
import { useDemoMode } from "../context/DemoContext";
import { DEMO_EMAIL, DEMO_USERNAME, DEMO_NOTES } from "../lib/demo";
import type { VaultEntry } from "../types";
import { SharePanel } from "./SharePanel";
import { QuickSharePanel } from "./QuickSharePanel";

function useDetailContentMotion() {
  const reduce = useReducedMotion();
  if (reduce) {
    return {
      initial: false as const,
      animate: {},
      transition: { duration: 0 }
    };
  }
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: {
      type: "spring" as const,
      stiffness: 380,
      damping: 32,
      mass: 0.85
    }
  };
}

function CopyButton({
  text,
  label,
  copiedLabel,
  onUse,
  icon,
  compact = false







}: {text: string;label?: string;copiedLabel?: string;onUse?: () => void;icon?: React.ReactNode;compact?: boolean;}) {
  const [copied, setCopied] = useState(false);
  const handleClick = () => {
    onUse?.();
    if (text) copyWithAutoClear(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      type="button"
      className={
      "btn-copy" + (compact ? " compact" : "") + (copied ? " copied" : "")
      }
      onClick={handleClick}
      aria-label={label}>
      
      {copied ?
      <Check size={icon ? 14 : 12} strokeWidth={2.5} aria-hidden /> :
      icon ?
      icon :
      null}
      <span className="btn-copy-label">
        {copied ? copiedLabel ?? "—" : label ?? "—"}
      </span>
    </button>);

}

function PasswordHistoryBlock({
  history,
  t



}: {history: {password: string;changedAt: number;}[];t: (k: string) => string;}) {
  const [expanded, setExpanded] = useState(false);
  const [revealedSet, setRevealedSet] = useState<Set<number>>(new Set());

  const toggleReveal = (index: number) => {
    setRevealedSet((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);else
      next.add(index);
      return next;
    });
  };

  const formatDate = (ts: number) =>
  new Date(ts).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  return (
    <div style={{ margin: "0 -14px", borderTop: "1px solid var(--vk-border)" }}>
      <button
        type="button"
        className="list-toggle-link"
        style={{
          width: "100%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "10px 14px",
          fontSize: 11,
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.5px",
          color: "var(--vk-text-muted)"
        }}
        onClick={() => setExpanded(!expanded)}>
        
        <span>
          {t("detailPane.passwordHistory")} ({history.length})
        </span>
        <span style={{ fontSize: 10 }}>{expanded ? "^" : "v"}</span>
      </button>
      {expanded &&
      [...history].reverse().map((item, i) => {
        const isRevealed = revealedSet.has(i);
        return (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 14px",
              borderTop: "1px solid var(--vk-border)",
              gap: 8
            }}>
            
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                style={{
                  fontFamily: "monospace",
                  fontSize: 11,
                  color: isRevealed ?
                  "var(--vk-text)" :
                  "var(--vk-text-muted)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap"
                }}>
                
                  {isRevealed ? item.password : "••••••••••••••••"}
                </div>
                <div
                style={{
                  fontSize: 10,
                  color: "var(--vk-text-muted)",
                  marginTop: 2
                }}>
                
                  {formatDate(item.changedAt)}
                </div>
              </div>
              <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                <button
                type="button"
                className="btn-copy btn-toggle"
                onClick={() => toggleReveal(i)}
                title={t("common.see")}
                aria-label={t("common.see")}
                style={{ padding: "4px 6px" }}>
                
                  {isRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <CopyButton
                text={item.password}
                label={t("common.copy")}
                copiedLabel={t("common.copied")} />
              
              </div>
            </div>);

      })}
    </div>);

}

export function DetailPane({ onBack }: {onBack?: () => void;} = {}) {
  const {
    selectedEntry,
    beginEditEntry,
    beginAddIdentity,
    deleteEntry,
    fillCredentials,
    fillIdentity,
    fillBusy,
    recordEntryUse,
    address
  } = useVault();
  const { isPremium, getUpgradeUrl } = usePremium(address || undefined);
  const { isDemoMode } = useDemoMode();
  const { t } = useLocale();
  const confirmDialog = useConfirmDialog();
  const confirmDialogElement = (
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
  );
  const [passRevealed, setPassRevealed] = useState(false);
  const [cardNumRevealed, setCardNumRevealed] = useState(false);
  const [cardCvvRevealed, setCardCvvRevealed] = useState(false);
  const [noteRevealed, setNoteRevealed] = useState(false);
  const [apiValueRevealed, setApiValueRevealed] = useState(false);
  const [totpCode, setTotpCode] = useState<string>("—");
  const [totpSecNum, setTotpSecNum] = useState(0);

  const entry = selectedEntry;
  const group = (entry?.folder || DEFAULT_GROUP) as string;
  const detailMotion = useDetailContentMotion();
  const [isSharing, setIsSharing] = useState(false);
  const [isQuickSharing, setIsQuickSharing] = useState(false);

  useEffect(() => {
    if (!entry?.totpSecret) return;
    const update = () => {
      setTotpCode(
        getTOTPCode(entry.totpSecret!, entry.totpAlgorithm as any) || "—"
      );
      const sec = getTOTPRemainingSeconds();
      setTotpSecNum(sec);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [entry?.totpSecret]);

  if (isSharing && entry) {
    return (
      <SharePanel
        entry={entry as unknown as import("@vaultkeepr/core").VaultEntry}
        onBack={() => setIsSharing(false)} />);


  }

  if (isQuickSharing) {
    return <QuickSharePanel onBack={() => setIsQuickSharing(false)} />;
  }

  if (!entry) {
    return (
      <div className="detail-pane">
        <motion.div
          className="detail-content"
          key="__empty__"
          initial={detailMotion.initial}
          animate={detailMotion.animate}
          transition={detailMotion.transition}>
          
          <div
            className="empty-detail"
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              gap: 16
            }}>
            
            <div
              className="empty-detail-icon"
              style={{
                width: 80,
                height: 80,
                borderRadius: "50%",
                background: "rgba(255,255,255,0.03)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "inset 0 2px 10px rgba(0,0,0,0.5)"
              }}>
              
              <Key size={32} strokeWidth={1.5} color="var(--vk-accent)" />
            </div>
            {t("detailPane.selectEntry")}
            {}
            <button
              type="button"
              onClick={() => setIsQuickSharing(true)}
              style={{
                marginTop: 8,
                display: "flex",
                alignItems: "center",
                gap: 7,
                padding: "10px 16px",
                borderRadius: 12,
                border: "none",
                cursor: "pointer",
                background:
                "rgba(229,87,87,0.1)",
                outline: "1px solid rgba(229,87,87,0.25)",
                color: "#e55757",
                fontWeight: 700,
                fontSize: 12
              }}>
              
              <Lock size={13} />
              {t("share.quickShareTitle") || "Nouveau partage sécurisé"}
            </button>
          </div>
        </motion.div>
        {confirmDialogElement}
      </div>);

  }

  const identity = entryToIdentity(entry);
  if (identity) {
    let fullName =
    [identity.firstName, identity.lastName].filter(Boolean).join(" ") ||
    t("detailPane.noName");
    if (isDemoMode) fullName = t("common.demoUser");
    const line = (label: string, value: string, isSensitive?: boolean) =>
    value ?
    <div key={label} className="detail-field">
          <span className="detail-field-icon">
            <User size={18} strokeWidth={2} />
          </span>
          <div className="detail-field-content">
            <div className="detail-field-label">{label}</div>
            <div className="detail-field-value">
              {isDemoMode && isSensitive ?
          label.toLowerCase().includes("email") ?
          DEMO_EMAIL :
          "••••••••" :
          value}
            </div>
          </div>
          <CopyButton text={value} onUse={() => recordEntryUse(entry)} />
        </div> :
    null;
    return (
      <div className="detail-pane">
        <motion.div
          className="detail-content"
          key={entry.id}
          initial={detailMotion.initial}
          animate={detailMotion.animate}
          transition={detailMotion.transition}>
          
          <div className="detail-header">
            {onBack &&
            <button
              type="button"
              className="detail-back-btn"
              onClick={onBack}
              aria-label={t("common.back")}>
              
                <ChevronLeft size={18} />
              </button>
            }
            <div className="detail-title">{fullName}</div>
            <div className="detail-header-actions">
              {entry.id &&
              <>
                  <button
                  type="button"
                  onClick={() => beginAddIdentity(entry.id)}
                  title={t("detailPane.edit")}
                  aria-label={t("detailPane.edit")}>
                  
                    <Pencil size={15} />
                  </button>
                  <button
                  type="button"
                  onClick={() =>
                  confirmDialog.ask({
                    title: t("common.delete"),
                    message: t("detailPane.deleteIdentity"),
                    variant: "danger",
                    confirmLabel: t("common.delete"),
                    onConfirm: () => deleteEntry(entry)
                  })
                  }
                  title={t("detailPane.delete")}
                  aria-label={t("detailPane.delete")}>
                  
                    <Trash2 size={15} />
                  </button>
                </>
              }
            </div>
          </div>
          <div className="detail-section">
            <div className="detail-group">
              {line(t("identityForm.civility"), identity.civility)}
              {line(t("identityForm.firstName"), identity.firstName)}
              {line(t("identityForm.lastName"), identity.lastName)}
              {line(t("identityForm.email"), identity.email, true)}
              {line(t("identityForm.phone"), identity.phone, true)}
              {line(t("identityForm.birthDate"), identity.birthDate, true)}
              {line(t("identityForm.address"), identity.address, true)}
              {line(t("identityForm.postalCode"), identity.postalCode, true)}
              {line(t("identityForm.city"), identity.city, true)}
              {line(t("identityForm.country"), identity.country)}
            </div>
          </div>
          <div
            className="action-bar"
            style={{ marginTop: 24, marginBottom: 16 }}>
            
            <button
              type="button"
              className="btn-fill"
              onClick={() => fillIdentity(identity)}>
              
              <Globe
                size={18}
                strokeWidth={2.5}
                style={{ filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.2))" }} />
              
              {t("detailPane.fillForm")}
            </button>
          </div>
        </motion.div>
        {confirmDialogElement}
      </div>);

  }

  if (group === "api") {
    const apiTitle =
    (entry.title || "").trim() ||
    (entry.url ? getDisplaySiteName(entry.url) : t("listScreen.apiKeys"));
    const daysLeft = apiKeyDaysLeft(entry);
    const apiValue = entry.password || "";
    return (
      <div className="detail-pane">
        <motion.div
          className="detail-content"
          key={entry.id}
          initial={detailMotion.initial}
          animate={detailMotion.animate}
          transition={detailMotion.transition}>

          <div className="detail-header">
            {onBack &&
            <button
              type="button"
              className="detail-back-btn"
              onClick={onBack}
              aria-label={t("common.back")}>

                <ChevronLeft size={18} />
              </button>
            }
            <div className="detail-title">
              <KeyRound
                size={20}
                strokeWidth={2}
                style={{ verticalAlign: "middle", marginRight: 6 }} />

              {apiTitle}
            </div>
            <div className="detail-header-actions">
              {entry.id &&
              <>
                  <button
                    type="button"
                    onClick={() => beginEditEntry(entry.id)}
                    title={t("detailPane.edit")}
                    aria-label={t("detailPane.edit")}>

                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                    confirmDialog.ask({
                      title: t("common.delete"),
                      message: t("detailPane.deleteLogin"),
                      variant: "danger",
                      confirmLabel: t("common.delete"),
                      onConfirm: () => deleteEntry(entry)
                    })
                    }
                    title={t("detailPane.delete")}
                    aria-label={t("detailPane.delete")}>

                    <Trash2 size={15} />
                  </button>
                </>
              }
            </div>
          </div>

          <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon">
                  <Key size={18} strokeWidth={2} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("apiEntry.key")}</div>
                  <div
                  className={
                    "detail-field-value font-mono" + (
                    apiValueRevealed ? "" : " masked")
                  }>

                    {apiValueRevealed ? apiValue : "••••••••••"}
                  </div>
                </div>
                <div className="detail-field-actions">
                  <CopyButton
                    text={apiValue}
                    label={t("common.copy")}
                    copiedLabel={t("common.copied")}
                    onUse={() => recordEntryUse(entry)} />
                  <button
                    type="button"
                    className="btn-copy btn-toggle"
                    onClick={() => setApiValueRevealed((v) => !v)}
                    title={t("common.see")}
                    aria-label={t("common.see")}>

                    {apiValueRevealed ?
                    <EyeOff size={14} /> :

                    <Eye size={14} />
                    }
                  </button>
                </div>
              </div>

              {entry.url &&
              <div className="detail-field">
                  <span className="detail-field-icon">
                    <Globe size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">
                      {t("apiEntry.serviceUrl")}
                    </div>
                    <div className="detail-field-value">{entry.url}</div>
                  </div>
                  <CopyButton
                    text={entry.url}
                    label={t("common.copy")}
                    copiedLabel={t("common.copied")}
                    onUse={() => recordEntryUse(entry)} />
                </div>
              }

              {entry.notes &&
              <div className="detail-field">
                  <span className="detail-field-icon">
                    <FileText size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">{t("apiEntry.note")}</div>
                    <div className="detail-field-value">{entry.notes}</div>
                  </div>
                </div>
              }

              {daysLeft !== null &&
              <div className="detail-field">
                  <span className="detail-field-icon">
                    <Calendar size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">
                      {t("apiEntry.expirationDays")}
                    </div>
                    <div className="detail-field-value">
                      {daysLeft} j
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>
        </motion.div>
        {confirmDialogElement}
      </div>);

  }

  const card = entryToCard(entry);
  if (card) {
    const brandLabel = card.brand ?
    CARD_BRAND_LABELS[card.brand] :
    t("detailPane.card");
    const displayNum = maskCardNumber(entry.password || "");
    return (
      <div className="detail-pane">
        <motion.div
          className="detail-content"
          key={entry.id}
          initial={detailMotion.initial}
          animate={detailMotion.animate}
          transition={detailMotion.transition}>
          
          <div className="detail-header">
            {onBack &&
            <button
              type="button"
              className="detail-back-btn"
              onClick={onBack}
              aria-label={t("common.back")}>
              
                <ChevronLeft size={18} />
              </button>
            }
            <div
              className="detail-title"
              style={{ display: "flex", alignItems: "center", gap: 10 }}>
              
              {card.brand && <CardBrandLogo brand={card.brand} />}
              {isDemoMode ?
              t("common.demoCard") :
              card.cardTitle ||
              `${brandLabel} •••• ${card.last4 || "****"}`}
            </div>
            <div className="detail-header-actions">
              {entry.id &&
              <>
                  <button
                  type="button"
                  onClick={() => beginEditEntry(entry.id)}
                  title={t("detailPane.edit")}
                  aria-label={t("detailPane.edit")}>
                  
                    <Pencil size={15} />
                  </button>
                  <button
                  type="button"
                  onClick={() => setIsSharing(true)}
                  title={t("share.createTitle")}
                  aria-label={t("share.createTitle")}>
                  
                    <Share2 size={15} />
                  </button>
                  <button
                  type="button"
                  onClick={() =>
                  confirmDialog.ask({
                    title: t("common.delete"),
                    message: t("detailPane.deleteCard"),
                    variant: "danger",
                    confirmLabel: t("common.delete"),
                    onConfirm: () => deleteEntry(entry)
                  })
                  }
                  title={t("detailPane.delete")}
                  aria-label={t("detailPane.delete")}>
                  
                    <Trash2 size={15} />
                  </button>
                </>
              }
            </div>
          </div>

          <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon">
                  <CreditCard size={18} strokeWidth={2} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">
                    {t("detailPane.number")}
                  </div>
                  <div
                    className={
                    "detail-field-value font-mono" + (
                    cardNumRevealed && !isDemoMode ? "" : " masked")
                    }>
                    
                    {isDemoMode ?
                    "•••• •••• •••• 4242" :
                    cardNumRevealed ?
                    entry.password || "" :
                    displayNum}
                  </div>
                </div>
                <div className="detail-field-actions">
                  <CopyButton
                    text={
                    isDemoMode ? "4242424242424242" : entry.password || ""
                    }
                    label={t("common.copy")}
                    copiedLabel={t("common.copied")}
                    onUse={() => recordEntryUse(entry)} />
                  
                  <button
                    type="button"
                    className="btn-copy btn-toggle"
                    onClick={() => !isDemoMode && setCardNumRevealed((v) => !v)}
                    title={t("common.see")}
                    aria-label={t("common.see")}>
                    
                    {cardNumRevealed && !isDemoMode ?
                    <EyeOff size={14} /> :

                    <Eye size={14} />
                    }
                  </button>
                </div>
              </div>

              {card.expiry &&
              <div className="detail-field">
                  <span className="detail-field-icon">
                    <Calendar size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">
                      {t("detailPane.expiration")}
                    </div>
                    <div className="detail-field-value">{card.expiry}</div>
                  </div>
                  <CopyButton
                  text={card.expiry}
                  label={t("common.copy")}
                  copiedLabel={t("common.copied")}
                  onUse={() => recordEntryUse(entry)} />
                
                </div>
              }

              {card.cardholderName &&
              <div className="detail-field">
                  <span className="detail-field-icon">
                    <User size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">
                      {t("detailPane.cardholder")}
                    </div>
                    <div className="detail-field-value">
                      {isDemoMode ? "Demo John" : card.cardholderName}
                    </div>
                  </div>
                  <CopyButton
                  text={isDemoMode ? "Demo John" : card.cardholderName}
                  label={t("common.copy")}
                  copiedLabel={t("common.copied")}
                  onUse={() => recordEntryUse(entry)} />
                
                </div>
              }

              <div className="detail-field">
                <span className="detail-field-icon">
                  <Lock size={18} strokeWidth={2} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("addForm.cvv")}</div>
                  <div className="detail-field-value masked">
                    {cardCvvRevealed && !isDemoMode ? card.cvv || "—" : "•••"}
                  </div>
                </div>
                <div className="detail-field-actions">
                  <CopyButton
                    text={isDemoMode ? "123" : card.cvv || ""}
                    label={t("common.copy")}
                    copiedLabel={t("common.copied")}
                    onUse={() => recordEntryUse(entry)} />
                  
                  <button
                    type="button"
                    className="btn-copy btn-toggle"
                    onClick={() => !isDemoMode && setCardCvvRevealed((v) => !v)}
                    title={t("common.see")}
                    aria-label={t("common.see")}>
                    
                    {cardCvvRevealed && !isDemoMode ?
                    <EyeOff size={14} /> :

                    <Eye size={14} />
                    }
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
        {confirmDialogElement}
      </div>);

  }


  const entryAny = entry as unknown as Record<string, unknown>;
  if (group === "passkeys" || entryAny.type === "passkey") {
    const rpName =
    entryAny.rpName as string || entry.url || t("passkey.label");
    const credId = entryAny.credentialId as string || "—";
    const counter = entryAny.counter as number ?? 0;
    const createdAt = entryAny.createdAt as string || "";
    const lastUsedAt = entryAny.lastUsedAt as string || "";
    const rpId = entryAny.rpId as string || entry.url || "";
    const displayCredId =
    credId.length > 20 ?
    credId.slice(0, 10) + "…" + credId.slice(-6) :
    credId;

    return (
      <div className="detail-pane">
        <motion.div
          className="detail-content"
          key={entry.id}
          initial={detailMotion.initial}
          animate={detailMotion.animate}
          transition={detailMotion.transition}>
          
          <div className="detail-header">
            <div
              className="detail-title"
              style={{ display: "flex", alignItems: "center", gap: 8 }}>
              
              <KeyRound
                size={20}
                strokeWidth={2}
                style={{ color: "var(--vk-accent)", flexShrink: 0 }} />
              
              {isDemoMode ? t("common.demoPasskey") : rpName}
            </div>
            <div className="detail-header-actions">
              {entry.id &&
              <button
                type="button"
                onClick={() =>
                confirmDialog.ask({
                  title: t("common.delete"),
                  message: t("passkey.deleteConfirm"),
                  variant: "danger",
                  confirmLabel: t("common.delete"),
                  onConfirm: () => deleteEntry(entry)
                })
                }
                title={t("detailPane.delete")}
                aria-label={t("detailPane.delete")}>
                
                  <Trash2 size={15} />
                </button>
              }
            </div>
          </div>

          <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon">
                  <User size={18} strokeWidth={2} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">
                    {t("vault.username")}
                  </div>
                  <div className="detail-field-value">
                    {isDemoMode ? DEMO_USERNAME : entry.username || "—"}
                  </div>
                </div>
                <CopyButton
                  text={isDemoMode ? DEMO_USERNAME : entry.username || ""}
                  label={t("common.copy")}
                  copiedLabel={t("common.copied")} />
                
              </div>

              <div className="detail-field">
                <span className="detail-field-icon">
                  <Globe size={18} strokeWidth={2} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("passkey.rpId")}</div>
                  <div className="detail-field-value">
                    {isDemoMode ? "demo.xyz" : rpId}
                  </div>
                </div>
                <CopyButton
                  text={isDemoMode ? "demo.xyz" : rpId}
                  label={t("common.copy")}
                  copiedLabel={t("common.copied")} />
                
              </div>

              <div className="detail-field">
                <span className="detail-field-icon">
                  <Key size={18} strokeWidth={2} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">
                    {t("passkey.credentialId")}
                  </div>
                  <div
                    className="detail-field-value font-mono"
                    style={{ fontSize: 11, wordBreak: "break-all" }}>
                    
                    {isDemoMode ? "DemoID_123456789" : displayCredId}
                  </div>
                </div>
                <CopyButton
                  text={isDemoMode ? "DemoID_123456789" : credId}
                  label={t("common.copy")}
                  copiedLabel={t("common.copied")} />
                
              </div>

              <div className="detail-field">
                <span className="detail-field-icon">
                  <Lock size={18} strokeWidth={2} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">
                    {t("passkey.counter")}
                  </div>
                  <div className="detail-field-value">{counter}</div>
                </div>
              </div>

              {createdAt &&
              <div className="detail-field">
                  <span className="detail-field-icon">
                    <Calendar size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">
                      {t("passkey.created")}
                    </div>
                    <div className="detail-field-value">
                      {new Date(createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              }

              {lastUsedAt &&
              <div className="detail-field">
                  <span className="detail-field-icon">
                    <Calendar size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">
                      {t("passkey.lastUsed")}
                    </div>
                    <div className="detail-field-value">
                      {new Date(lastUsedAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>

          <div
            style={{
              padding: "12px 16px",
              fontSize: 12,
              color: "var(--vk-text-muted)",
              lineHeight: 1.5
            }}>
            
            {t("passkey.providerDescription")}
          </div>
        </motion.div>
        {confirmDialogElement}
      </div>);

  }

  if (group === "notes") {
    const noteTitle = (entry.username || "").trim() || t("detailPane.noTitle");
    const noteContent = entry.notes || "";
    const isMasked = !!entry.notesMasked;
    const showing = !isMasked || noteRevealed;
    return (
      <div className="detail-pane">
        <motion.div
          className="detail-content"
          key={entry.id}
          initial={detailMotion.initial}
          animate={detailMotion.animate}
          transition={detailMotion.transition}>
          
          <div className="detail-header">
            {onBack &&
            <button
              type="button"
              className="detail-back-btn"
              onClick={onBack}
              aria-label={t("common.back")}>
              
                <ChevronLeft size={18} />
              </button>
            }
            <div className="detail-title">
              <FileText
                size={20}
                strokeWidth={2}
                style={{ verticalAlign: "middle", marginRight: 6 }} />
              
              {isDemoMode ? t("common.demoNote") : noteTitle}
            </div>
            <div className="detail-header-actions">
              {entry.id &&
              <>
                  <button
                  type="button"
                  onClick={() => beginEditEntry(entry.id)}
                  title={t("detailPane.edit")}
                  aria-label={t("detailPane.edit")}>
                  
                    <Pencil size={15} />
                  </button>
                  <button
                  type="button"
                  onClick={() => setIsSharing(true)}
                  title={t("share.createTitle")}
                  aria-label={t("share.createTitle")}>
                  
                    <Share2 size={15} />
                  </button>
                  <button
                  type="button"
                  onClick={() =>
                  confirmDialog.ask({
                    title: t("common.delete"),
                    message: t("detailPane.deleteNote"),
                    variant: "danger",
                    confirmLabel: t("common.delete"),
                    onConfirm: () => deleteEntry(entry)
                  })
                  }
                  title={t("detailPane.delete")}
                  aria-label={t("detailPane.delete")}>
                  
                    <Trash2 size={15} />
                  </button>
                </>
              }
            </div>
          </div>

          <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon">
                  <FileText size={18} strokeWidth={2} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">
                    {t("detailPane.content")}
                  </div>
                  <div className="detail-field-value">
                    {isDemoMode ?
                    DEMO_NOTES :
                    showing ?
                    noteContent :
                    "••••••••••"}
                  </div>
                </div>
                <div className="detail-field-actions">
                  {isMasked &&
                  <button
                    type="button"
                    className="btn-copy btn-toggle"
                    onClick={() => setNoteRevealed((v) => !v)}>
                    
                      {noteRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  }
                  <CopyButton
                    text={noteContent}
                    label={t("common.copy")}
                    copiedLabel={t("common.copied")}
                    onUse={() => recordEntryUse(entry)} />
                  
                </div>
              </div>
            </div>
          </div>
        </motion.div>
        {confirmDialogElement}
      </div>);

  }

  const seed = entryToSeed(entry);
  if (seed && group === "seeds") {
    const seedTitle = seed.walletName || t("seed.cryptoSeedTitle");
    const seedWords = entry.password ? entry.password.split(" ") : [];
    const isMasked = !passRevealed;
    return (
      <div className="detail-pane">
        <motion.div
          className="detail-content"
          key={entry.id}
          initial={detailMotion.initial}
          animate={detailMotion.animate}
          transition={detailMotion.transition}>
          
          <div className="detail-header">
            {onBack &&
            <button
              type="button"
              className="detail-back-btn"
              onClick={onBack}
              aria-label={t("common.back")}>
              
                <ChevronLeft size={18} />
              </button>
            }
            <div className="detail-title">
              <Wallet
                size={20}
                strokeWidth={2}
                style={{ verticalAlign: "middle", marginRight: 6 }} />
              
              {seedTitle}
            </div>
            <div className="detail-header-actions">
              {entry.id &&
              <>
                  <button
                  type="button"
                  onClick={() => beginEditEntry(entry.id)}
                  title={t("detailPane.edit")}
                  aria-label={t("detailPane.edit")}>
                  
                    <Pencil size={15} />
                  </button>
                  <button
                  type="button"
                  onClick={() => setIsSharing(true)}
                  title={t("share.createTitle")}
                  aria-label={t("share.createTitle")}>
                  
                    <Share2 size={15} />
                  </button>
                  <button
                  type="button"
                  onClick={() =>
                  confirmDialog.ask({
                    title: t("common.delete"),
                    message: t("seed.deleteConfirm"),
                    variant: "danger",
                    confirmLabel: t("common.delete"),
                    onConfirm: () => deleteEntry(entry)
                  })
                  }
                  title={t("detailPane.delete")}
                  aria-label={t("detailPane.delete")}>
                  
                    <Trash2 size={15} />
                  </button>
                </>
              }
            </div>
          </div>

          <div className="detail-section">
            {seed.appPassword &&
            <div className="detail-group">
                <div className="detail-field">
                  <span className="detail-field-icon">
                    <Lock size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">
                      {t("vault.password")} (Optionnel)
                    </div>
                    <div
                    className={
                    "detail-field-value font-mono" + (
                    passRevealed ? "" : " masked")
                    }>
                    
                      {passRevealed ? seed.appPassword : "••••••••••"}
                    </div>
                  </div>
                  <div className="detail-field-actions">
                    <CopyButton
                    text={seed.appPassword || ""}
                    label={t("common.copy")}
                    copiedLabel={t("common.copied")}
                    onUse={() => recordEntryUse(entry)} />
                  
                    <button
                    type="button"
                    className="btn-copy btn-toggle"
                    onClick={() => !isDemoMode && setPassRevealed((v) => !v)}
                    title={t("common.see")}
                    aria-label={t("common.see")}>
                    
                      {passRevealed && !isDemoMode ?
                    <EyeOff size={14} /> :

                    <Eye size={14} />
                    }
                    </button>
                  </div>
                </div>
              </div>
            }
          </div>

          {seedWords.length <= 1 && entry.password &&
          <div className="detail-section" style={{ marginTop: 12 }}>
              <div className="detail-group">
                <div className="detail-field">
                  <span className="detail-field-icon">
                    <Key size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">
                      {t("vault.password") || "Mot de passe"}
                    </div>
                    <div
                    className={
                    "detail-field-value font-mono" + (
                    passRevealed ? "" : " masked")
                    }>
                    
                      {passRevealed ? entry.password : "••••••••••"}
                    </div>
                  </div>
                  <div className="detail-field-actions">
                    <CopyButton
                    text={entry.password}
                    label={t("common.copy")}
                    copiedLabel={t("common.copied")}
                    onUse={() => recordEntryUse(entry)} />
                  
                    <button
                    type="button"
                    className="btn-copy btn-toggle"
                    onClick={() => !isDemoMode && setPassRevealed((v) => !v)}
                    title={t("common.see")}
                    aria-label={t("common.see")}>
                    
                      {passRevealed && !isDemoMode ?
                    <EyeOff size={14} /> :

                    <Eye size={14} />
                    }
                    </button>
                  </div>
                </div>
              </div>
            </div>
          }

          {seedWords.length > 1 &&
          <div className="detail-section">
              <div
              className="detail-section-title"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}>
              
                <span>{t("seed.bip39Phrase")}</span>
                <div
                className="detail-field-actions"
                style={{ flexDirection: "row", marginTop: -6 }}>
                
                  <CopyButton
                  text={entry.password || ""}
                  label={t("common.copy")}
                  copiedLabel={t("common.copied")}
                  onUse={() => recordEntryUse(entry)} />
                
                  <button
                  type="button"
                  className="btn-copy btn-toggle"
                  onClick={() => !isDemoMode && setPassRevealed((v) => !v)}
                  title={t("common.see")}
                  aria-label={t("common.see")}>
                  
                    {passRevealed && !isDemoMode ?
                  <EyeOff size={14} /> :

                  <Eye size={14} />
                  }
                  </button>
                </div>
              </div>
              <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 6,
                marginTop: 12
              }}>
              
                {seedWords.map((word, i) =>
              <div
                key={i}
                style={{
                  background: "var(--vk-bg)",
                  border: "1px solid var(--vk-border)",
                  borderRadius: 6,
                  padding: "4px 8px",
                  display: "flex",
                  alignItems: "center",
                  gap: 6
                }}>
                
                    <span
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    color: "var(--vk-text-muted)",
                    width: 16,
                    textAlign: "right",
                    opacity: 0.7
                  }}>
                  
                      {i + 1}.
                    </span>
                    <span
                  style={{
                    fontSize: 12,
                    fontFamily: "monospace",
                    filter: isDemoMode ?
                    "blur(4px)" :
                    isMasked ?
                    "blur(4px)" :
                    "none",
                    transition: "filter 0.3s",
                    userSelect: isMasked ? "none" : "auto"
                  }}>
                  
                      {isDemoMode ? "secret" : word}
                    </span>
                  </div>
              )}
              </div>
            </div>
          }
        </motion.div>
        {confirmDialogElement}
      </div>);

  }

  const siteTitle = entry.url ?
  getDisplaySiteName(entry.url) :
  entry.username || t("detailPane.noName");
  const url = entry.url ?
  entry.url.startsWith("http") ?
  entry.url :
  "https://" + entry.url :
  "";
  return (
    <div className="detail-pane">
      <motion.div
        className="detail-content"
        key={entry.id}
        initial={detailMotion.initial}
        animate={detailMotion.animate}
        transition={detailMotion.transition}>
        
        <div className="detail-header">
          {onBack &&
          <button
            type="button"
            className="detail-back-btn"
            onClick={onBack}
            aria-label={t("common.back")}>
            
              <ChevronLeft size={18} />
            </button>
          }
          <div className="detail-title-line">
            <span className="detail-title-text">
              {isDemoMode ? t("common.demoLogin") : siteTitle}
            </span>
            {entry.favorite &&
            <Star
              size={14}
              fill="#f59e0b"
              color="#f59e0b"
              style={{ flexShrink: 0 }} />

            }
            {entry.tags &&
            entry.tags.map((tag) => {
              const color = getTagColor(tag);
              return (
                <span
                  key={tag}
                  className="detail-tags-item"
                  style={{
                    backgroundColor: color.bg,
                    color: color.text,
                    borderColor: `${color.border}66`
                  }}>
                  
                    {tag}
                  </span>);

            })}
          </div>
          <div className="detail-header-actions">
            {entry.id &&
            <>
                <button
                type="button"
                onClick={() => beginEditEntry(entry.id)}
                title={t("detailPane.edit")}
                aria-label={t("detailPane.edit")}>
                
                  <Pencil size={15} />
                </button>
                <button
                type="button"
                onClick={() => setIsSharing(true)}
                title={t("share.createTitle")}
                aria-label={t("share.createTitle")}>
                
                  <Share2 size={15} />
                </button>
                <button
                type="button"
                className="danger"
                onClick={() =>
                confirmDialog.ask({
                  title: t("common.delete"),
                  message: t("detailPane.deleteLogin"),
                  variant: "danger",
                  confirmLabel: t("common.delete"),
                  onConfirm: () => deleteEntry(entry)
                })
                }
                title={t("detailPane.delete")}
                aria-label={t("detailPane.delete")}>
                
                  <Trash2 size={15} />
                </button>
              </>
            }
            <div className="copy-menu-wrap">
              <CopyMenu
                entry={entry}
                isPremium={isPremium}
                t={t}
                onUse={() => recordEntryUse(entry)} />
              
            </div>
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-group">
            <div className="detail-field">
              <span className="detail-field-icon">
                <User size={18} strokeWidth={2} />
              </span>
              <div className="detail-field-content">
                <div className="detail-field-label">{t("vault.username")}</div>
                <div className="detail-field-value">
                  {isDemoMode ? DEMO_USERNAME : entry.username || "—"}
                </div>
              </div>
              <div className="detail-field-actions">
                <CopyButton
                  text={isDemoMode ? DEMO_USERNAME : entry.username || ""}
                  label={t("common.copy")}
                  copiedLabel={t("common.copied")}
                  onUse={() => recordEntryUse(entry)}
                  icon={<Copy size={14} strokeWidth={2} />}
                  compact />
                
              </div>
            </div>

            <div className="detail-field">
              <span className="detail-field-icon">
                <Key size={18} strokeWidth={2} />
              </span>
              <div className="detail-field-content">
                <div className="detail-field-label">{t("vault.password")}</div>
                <div
                  className={
                  "detail-field-value" + (passRevealed ? "" : " masked")
                  }>
                  
                  <ColoredPassword
                    text={entry.password}
                    masked={!passRevealed} />
                  
                </div>
              </div>
              <div className="detail-field-actions">
                <CopyButton
                  text={isDemoMode ? "DemoPassword123!" : entry.password || ""}
                  label={t("common.copy")}
                  copiedLabel={t("common.copied")}
                  onUse={() => recordEntryUse(entry)}
                  icon={<Copy size={14} strokeWidth={2} />}
                  compact />
                
                <button
                  type="button"
                  className="btn-toggle"
                  onClick={() => !isDemoMode && setPassRevealed((v) => !v)}
                  title={t("common.see")}
                  aria-label={t("common.see")}>
                  
                  {passRevealed && !isDemoMode ?
                  <EyeOff size={14} /> :

                  <Eye size={14} />
                  }
                </button>
              </div>
            </div>

            {}
            {entry.passwordHistory && entry.passwordHistory.length > 0 &&
            <div
              className="detail-field"
              style={{
                flexDirection: "column",
                alignItems: "stretch",
                gap: 0
              }}>
              
                <PasswordHistoryBlock history={entry.passwordHistory} t={t} />
              </div>
            }

            {entry.totpSecret && (
            !isPremium ?
            <div
              className="detail-field"
              style={{
                flexDirection: "column",
                alignItems: "stretch",
                gap: 8
              }}>
              
                  <span
                className="detail-field-label"
                style={{ display: "flex", alignItems: "center", gap: 6 }}>
                
                    <Lock size={14} /> {t("detailPane.premiumRequired")}
                  </span>
                  <p
                style={{
                  margin: 0,
                  fontSize: 13,
                  color: "var(--vk-text-muted)"
                }}>
                
                    {t("detailPane.totpInPremium")}
                  </p>
                  <a
                href={getUpgradeUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-fill"
                style={{
                  display: "inline-flex",
                  width: "auto",
                  minWidth: 0
                }}>
                
                    {t("sync.subscribe")}
                  </a>
                </div> :

            <div className="detail-field">
                  <span className="detail-field-icon">
                    <Shield size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">{t("vault.totp")}</div>
                    <div
                  className={
                  "totp-value" + (
                  totpSecNum === 0 ?
                  " expired" :
                  totpSecNum <= 5 ?
                  " warning" :
                  "")
                  }>
                  
                      {formatTotp(totpCode)}
                    </div>
                  </div>
                  <div className="totp-ring" aria-hidden>
                    <svg
                  width="36"
                  height="36"
                  viewBox="0 0 36 36"
                  style={{ transform: "rotate(-90deg)" }}>
                  
                      <circle
                    className="totp-ring-track"
                    cx="18"
                    cy="18"
                    r="15">
                  </circle>
                      <circle
                    className={
                    "totp-ring-fill" + (
                    totpSecNum === 0 ?
                    " expired" :
                    totpSecNum <= 5 ?
                    " warning" :
                    "")
                    }
                    cx="18"
                    cy="18"
                    r="15"
                    strokeDasharray="94.2"
                    strokeDashoffset={94.2 * (1 - totpSecNum / 30)}>
                  </circle>
                    </svg>
                    <span
                  className={
                  "totp-ring-label" + (
                  totpSecNum === 0 ?
                  " expired" :
                  totpSecNum <= 5 ?
                  " warning" :
                  "")
                  }>
                  
                      {totpSecNum}
                    </span>
                  </div>
                  <CopyButton
                text={totpCode !== "—" ? totpCode : ""}
                label={t("common.copy")}
                copiedLabel={t("common.copied")}
                onUse={() => recordEntryUse(entry)}
                icon={<Copy size={14} strokeWidth={2} />}
                compact />
              
                </div>)
            }

            <div className="detail-field">
              <span className="detail-field-icon">
                <Globe size={18} strokeWidth={2} />
              </span>
              <div className="detail-field-content">
                <div className="detail-field-label">
                  {t("detailPane.siteUrl")}
                </div>
                <div className="detail-field-value">
                  {isDemoMode ? "demo.xyz" : entry.url || "—"}
                </div>
              </div>
              <div className="detail-field-actions">
                <CopyButton
                  text={isDemoMode ? "demo.xyz" : entry.url || ""}
                  label={t("common.copy")}
                  copiedLabel={t("common.copied")}
                  onUse={() => recordEntryUse(entry)}
                  icon={<Copy size={14} strokeWidth={2} />}
                  compact />
                
              </div>
            </div>
          </div>
        </div>

        {entry.notes &&
        <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon">
                  <FileText size={18} strokeWidth={2} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("vault.notes")}</div>
                  <div className="detail-field-value">
                    {entry.notesMasked ? "••••••••••" : entry.notes}
                  </div>
                </div>
              </div>
            </div>
          </div>
        }

        <div className="action-bar">
          <button
            type="button"
            className="btn-fill"
            disabled={fillBusy}
            onClick={() =>
            fillCredentials(entry.username || "", entry.password || "", entry)
            }>
            
            {fillBusy ?
            <span className="spinner spinner-sm" aria-hidden="true" /> :

            <LogIn size={16} strokeWidth={2.5} />
            }
            {fillBusy ? t("detailPane.filling") : t("detailPane.fill")}
          </button>
          {url &&
          <button
            type="button"
            className="btn-launch"
            onClick={() => chrome.tabs.create({ url })}
            title={t("detailPane.openSite")}
            aria-label={t("detailPane.openSite")}>
            
              <ExternalLink size={16} />
            </button>
          }
        </div>
      </motion.div>
      {confirmDialogElement}

    </div>);

}

function CopyMenu({
  entry,
  isPremium,
  t,
  onUse





}: {entry: VaultEntry;isPremium: boolean;t: (k: string) => string;onUse: () => void;}) {
  const [open, setOpen] = useState(false);
  const [totpCode, setTotpCode] = useState("—");
  useEffect(() => {
    if (!entry.totpSecret || !isPremium) return;
    const up = () =>
    setTotpCode(
      getTOTPCode(entry.totpSecret!, entry.totpAlgorithm as any) || "—"
    );
    up();
    const id = setInterval(up, 1000);
    return () => clearInterval(id);
  }, [entry.totpSecret, isPremium]);

  const copy = (text: string) => {
    onUse();
    if (text) copyWithAutoClear(text);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        className="copy-menu-btn"
        onClick={() => setOpen((o) => !o)}
        title={t("common.copy")}
        aria-label={t("common.copy")}
        style={{ width: 34, height: 34, padding: 0, justifyContent: "center" }}>
        
        <Copy size={15} />
      </button>
      {open &&
      <div className="copy-menu-panel">
          <button type="button" onClick={() => copy(entry.username || "")}>
            {t("detailPane.copyUsername")}
          </button>
          <button type="button" onClick={() => copy(entry.password || "")}>
            {t("detailPane.copyPassword")}
          </button>
          {entry.totpSecret && isPremium &&
        <button type="button" onClick={() => copy(totpCode)}>
              {t("detailPane.copyTotp")}
            </button>
        }
          <button type="button" onClick={() => copy(entry.url || "")}>
            {t("detailPane.copySite")}
          </button>
        </div>
      }
    </>);

}