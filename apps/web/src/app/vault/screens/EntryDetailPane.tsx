"use client";

import { useEffect, useState } from "react";
import { Badge, Button, ConfirmDialog, SectionHeader, useToasts } from "@vaultkeepr/ui";
import {
  getPwnedPasswordCount,
  updateEntry,
  type Vault,
  type VaultEntry,
  type CustomField
} from "@vaultkeepr/core";
import { Star } from "lucide-react";
import { useVaultLocale, type VaultMessageKey } from "../i18n";
import { ColoredPassword } from "./ColoredPassword";
import { useTOTP } from "./useTOTP";
import { useCopyFlash } from "./useCopyFlash";
import { customFieldValueLabel, historyRows } from "./detailHelpers";
import { getEntryTitle } from "./entryLabel";
import { SiteAvatar } from "./SiteAvatar";
import { getTagColor } from "./tagColors";
import { IdentityView } from "./IdentityView";
import {
  cardRows,
  identityRows,
  maskedCardValue,
  type CardRow
} from "./identityFields";

const PASSWORD_MASK = "********";

function normalizeGroup(value: string | undefined): string {
  return (value || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function structuredGroup(entry: VaultEntry): "identites" | "cartes" | null {
  const custom = (entry.customGroup || "").trim().toLowerCase();
  if (custom === "identites") return "identites";
  if (custom === "cartes") return "cartes";
  const folder = normalizeGroup(entry.folder);
  if (folder === "identites" || folder === "identity" || folder === "identities") return "identites";
  if (folder === "cartes") return "cartes";
  return null;
}

interface EntryDetailPaneProps {
  entry: VaultEntry | null;
  vault: Vault;
  commit(next: Vault): Promise<boolean>;
  onEdit(): void;
  onDelete(): void;
}

const fieldTypeKeys: Record<CustomField["type"], VaultMessageKey> = {
  text: "fieldTypeText",
  hidden: "fieldTypeHidden",
  url: "fieldTypeUrl",
  boolean: "fieldTypeBoolean"
};

function CopyButton({
  text,
  toastMessage,
  testId,
  clear
}: {
  text: string;
  toastMessage: string;
  testId: string;
  clear?: boolean;
}) {
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const { copied, failed, copy } = useCopyFlash();

  const handleCopy = async () => {
    if (await copy(text, testId, { clear })) push(toastMessage, "success");
  };

  return (
    <button
      type="button"
      data-testid={testId}
      onClick={() => {
        void handleCopy();
      }}
      className="rounded-vk-sm border border-vk-border px-2 py-1 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
    >
      {copied === testId ? t("copied") : failed === testId ? t("copyFailed") : t("copy")}
    </button>
  );
}

const TOTP_COPY_KEY = "totp-code";

function TOTPSection({ secret, algorithm }: { secret: string; algorithm: string | undefined }) {
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const { code, remaining } = useTOTP(secret, algorithm);
  const { copied, failed, copy } = useCopyFlash();

  const handleCopy = async () => {
    if (!code) return;
    if (await copy(code, TOTP_COPY_KEY, { clear: true })) push(t("totpCopied"), "success");
  };

  const ringRadius = 11;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringFraction = Math.min(remaining / 30, 1);

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-vk-muted">{t("totpLabel")}</span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          data-testid="detail-totp-code"
          onClick={() => {
            void handleCopy();
          }}
          className="rounded-vk-sm font-mono text-2xl tracking-widest text-vk-text transition ease-vk hover:text-vk-accent"
        >
          {code ?? "------"}
        </button>
        <span
          data-testid="detail-totp-timer"
          className="relative flex h-8 w-8 shrink-0 items-center justify-center"
        >
          <svg viewBox="0 0 28 28" className="absolute inset-0 h-8 w-8 -rotate-90">
            <circle cx="14" cy="14" r={ringRadius} fill="none" strokeWidth="2" className="stroke-vk-border" />
            <circle
              cx="14"
              cy="14"
              r={ringRadius}
              fill="none"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference * (1 - ringFraction)}
              className="stroke-vk-accent transition-[stroke-dashoffset] duration-1000 ease-linear"
            />
          </svg>
          <span className="text-xs font-semibold tabular-nums text-vk-text">{remaining}</span>
        </span>
        {copied === TOTP_COPY_KEY ? (
          <span className="text-xs text-vk-accent">{t("totpCopied")}</span>
        ) : failed === TOTP_COPY_KEY ? (
          <span className="text-xs text-vk-destructive">{t("copyFailed")}</span>
        ) : null}
      </div>
    </div>
  );
}

const cardLabels: Record<string, VaultMessageKey> = {
  number: "cardNumberLabel",
  expiry: "cardExpiryLabel",
  cardholderName: "cardholderLabel",
  cvv: "cardCvvLabel"
};

const CARD_MONO_KEYS = new Set(["number", "cvv"]);

function CardRowItem({ row }: { row: CardRow }) {
  const { t } = useVaultLocale();
  const [revealed, setRevealed] = useState(false);
  const label = cardLabels[row.key];
  if (!label) return null;
  const masked = row.masked === true;
  const value = masked && !revealed
    ? row.hiddenField && row.key !== "cvv" ? PASSWORD_MASK : maskedCardValue(row.key, row.value)
    : row.value;

  return (
    <div data-testid={`detail-card-${row.key}`} className="flex flex-col gap-1">
      <span className="text-xs font-medium text-vk-muted">{t(label)}</span>
      <div className="flex items-center gap-2">
        <span
          data-testid={`detail-card-value-${row.key}`}
          className={`break-all text-vk-text ${CARD_MONO_KEYS.has(row.key) ? "font-mono" : ""}`}
        >
          {value}
        </span>
        {masked ? (
          <button
            type="button"
            data-testid={`detail-card-reveal-${row.key}`}
            onClick={() => setRevealed((r) => !r)}
            className="rounded-vk-sm border border-vk-border px-2 py-0.5 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
          >
            {revealed ? t("hidePassword") : t("showPassword")}
          </button>
        ) : null}
        <CopyButton
          text={row.value}
          toastMessage={t("copied")}
          testId={`detail-card-copy-${row.key}`}
          clear={masked}
        />
      </div>
    </div>
  );
}

function CustomFieldRow({ field }: { field: CustomField }) {
  const { t } = useVaultLocale();
  const [revealed, setRevealed] = useState(false);

  return (
    <div data-testid={`detail-field-${field.name}`} className="flex flex-col gap-1">
      <span className="text-xs font-medium text-vk-muted">
        {field.name}
        <span className="ml-2 lowercase">{t(fieldTypeKeys[field.type])}</span>
      </span>
      {field.type === "hidden" ? (
        field.value === "" ? (
          <span data-testid={`detail-field-empty-${field.name}`} className="text-vk-muted">
            {t("noValueSaved")}
          </span>
        ) : (
          <div className="flex items-center gap-2">
            <span
              data-testid={`detail-field-value-${field.name}`}
              className="whitespace-pre-wrap break-all font-mono text-vk-text"
            >
              {revealed ? field.value : PASSWORD_MASK}
            </span>
            <button
              type="button"
              data-testid={`detail-field-reveal-${field.name}`}
              onClick={() => setRevealed((r) => !r)}
              className="rounded-vk-sm border border-vk-border px-2 py-0.5 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
            >
              {revealed ? t("hidePassword") : t("showPassword")}
            </button>
          </div>
        )
      ) : field.type === "url" ? (
        <a
          href={field.value}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-vk-accent hover:underline"
        >
          {field.value}
        </a>
      ) : field.type === "boolean" ? (
        <span className="text-vk-text">{customFieldValueLabel(field, t)}</span>
      ) : (
        <span className="break-all text-vk-text">{customFieldValueLabel(field, t)}</span>
      )}
    </div>
  );
}

function HistoryRow({ password, changedAt }: { password: string; changedAt: number }) {
  const { t } = useVaultLocale();
  const [revealed, setRevealed] = useState(false);

  return (
    <div className="flex items-center gap-3 rounded-vk-sm border border-vk-border px-3 py-2">
      <span className="min-w-0 flex-1 break-all font-mono text-vk-text">
        {revealed ? password : PASSWORD_MASK}
      </span>
      <span className="shrink-0 text-xs text-vk-muted">
        {new Date(changedAt).toLocaleString()}
      </span>
      <button
        type="button"
        onClick={() => setRevealed((r) => !r)}
        className="shrink-0 rounded-vk-sm border border-vk-border px-2 py-0.5 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
      >
        {revealed ? t("hidePassword") : t("showPassword")}
      </button>
    </div>
  );
}

export function EntryDetailPane({ entry, vault, commit, onEdit, onDelete }: EntryDetailPaneProps) {
  const { t } = useVaultLocale();
  const [revealed, setRevealed] = useState(false);
  const [notesRevealed, setNotesRevealed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pwnedCount, setPwnedCount] = useState<number | null>(null);

  const entryId = entry?.id;
  const entryPassword = entry && typeof entry.password === "string" ? entry.password : "";

  useEffect(() => {
    setRevealed(false);
    setNotesRevealed(false);
    setPwnedCount(null);
  }, [entryId]);

  useEffect(() => {
    if (!revealed || !entryPassword) return;
    let cancelled = false;
    getPwnedPasswordCount(entryPassword)
      .then((count) => {
        if (!cancelled) setPwnedCount(count);
      })
      .catch(() => {
        if (!cancelled) setPwnedCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [revealed, entryId, entryPassword]);

  if (!entry) {
    return <p className="text-sm text-vk-muted">{t("noSelection")}</p>;
  }

  const urls = [
    ...(entry.urls ?? []).map((uri) => uri.uri),
    entry.url
  ].filter((url, index, all) => url.length > 0 && all.indexOf(url) === index);
  const history = historyRows(entry);
  const group = structuredGroup(entry);
  const cards = group === "cartes" ? cardRows(entry) : [];
  const identities = group === "identites" ? identityRows(entry) : [];
  const structuredHiddenFields = new Set([...cards, ...identities].map((row) => row.hiddenField));
  const visibleCustomFields = (entry.customFields ?? []).filter(
    (field) => group === null || (field.type === "hidden" && !structuredHiddenFields.has(field))
  );

  return (
    <div className="vk-panel w-full p-6">
      <div className="flex flex-wrap items-center gap-2">
        <SiteAvatar
          url={entry.url || entry.urls?.[0]?.uri}
          title={getEntryTitle(entry) || entry.username}
          size={36}
          testId="detail-site-avatar"
        />
        <h2 className="text-xl font-semibold tracking-tight text-vk-text">
          {getEntryTitle(entry) || entry.username}
        </h2>
        <button
          type="button"
          data-testid="detail-favorite"
          aria-pressed={Boolean(entry.favorite)}
          aria-label={t("favoriteToggle")}
          onClick={() => {
            void commit(updateEntry(vault, entry.id, { favorite: !entry.favorite }));
          }}
          className={`rounded-vk-sm p-1 transition ease-vk hover:text-vk-warning ${entry.favorite ? "text-vk-warning" : "text-vk-muted"}`}
        >
          <Star size={18} fill={entry.favorite ? "currentColor" : "none"} />
        </button>
        {revealed && pwnedCount !== null && pwnedCount > 0 ? (
          <span data-testid="detail-pwned">
            <Badge tone="warning">{t("pwnedWarning")}</Badge>
          </span>
        ) : null}
        {entry.tags?.map((tag) => {
          const color = getTagColor(tag);
          return (
            <span
              key={tag}
              data-testid={`detail-tag-${tag}`}
              className="inline-flex items-center rounded-vk-sm px-2 py-0.5 text-xs font-medium"
              style={{
                backgroundColor: color.bg,
                color: color.text,
                border: `1px solid ${color.border}66`
              }}
            >
              {tag}
            </span>
          );
        })}
      </div>
      <div className="mt-4 flex flex-col gap-3 text-sm">
        {group === "identites" ? (
          <div className="mt-2 flex flex-col gap-2">
            <SectionHeader title={t("identitySectionLabel")} />
            <IdentityView key={entry.id} rows={identities} />
          </div>
        ) : null}
        {group === "cartes" ? (
          <div className="mt-2 flex flex-col gap-2">
            <SectionHeader title={t("cardSectionLabel")} />
            {cards.map((row) => (
              <CardRowItem key={`${entry.id}-${row.key}`} row={row} />
            ))}
          </div>
        ) : null}
        {group === null ? (
          <>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-vk-muted">{t("usernameLabel")}</span>
            <div className="flex items-center gap-2">
              <span className="break-all text-vk-text">{entry.username}</span>
              <CopyButton
                text={entry.username}
                toastMessage={t("copiedUsername")}
                testId="detail-copy-username"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-vk-muted">{t("passwordLabel")}</span>
            {entryPassword ? (
              <div className="flex items-center gap-2">
                <ColoredPassword password={entryPassword} revealed={revealed} />
                <CopyButton
                  text={entryPassword}
                  toastMessage={t("copiedPassword")}
                  testId="detail-copy-password"
                  clear
                />
                <button
                  type="button"
                  data-testid="detail-password-reveal"
                  onClick={() => setRevealed((r) => !r)}
                  className="rounded-vk-sm border border-vk-border px-3 py-1.5 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
                >
                  {revealed ? t("hidePassword") : t("showPassword")}
                </button>
              </div>
            ) : (
              <span data-testid="detail-password-empty" className="text-vk-muted">
                {t("noPasswordSaved")}
              </span>
            )}
          </div>
          {entry.totpSecret ? (
            <TOTPSection secret={entry.totpSecret} algorithm={entry.totpAlgorithm} />
          ) : null}
          {urls.length > 0 ? (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-vk-muted">{t("urlLabel")}</span>
              {urls.map((url) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-vk-accent hover:underline"
                >
                  {url}
                </a>
              ))}
            </div>
          ) : null}
          {entry.notes ? (
            <div data-testid="detail-notes" className="flex flex-col gap-1">
              <span className="text-xs font-medium text-vk-muted">{t("notesLabel")}</span>
              {entry.notesMasked ? (
                <div className="flex items-center gap-2">
                  <span
                    data-testid="detail-notes-value"
                    className="whitespace-pre-wrap break-all text-vk-text"
                  >
                    {notesRevealed ? entry.notes : PASSWORD_MASK}
                  </span>
                  <button
                    type="button"
                    data-testid="detail-notes-reveal"
                    onClick={() => setNotesRevealed((r) => !r)}
                    className="rounded-vk-sm border border-vk-border px-2 py-0.5 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
                  >
                    {notesRevealed ? t("hidePassword") : t("showPassword")}
                  </button>
                </div>
              ) : (
                <span data-testid="detail-notes-value" className="whitespace-pre-wrap break-all text-vk-text">
                  {entry.notes}
                </span>
              )}
            </div>
          ) : null}
          </>
        ) : null}
        {visibleCustomFields.length > 0 ? (
          <div className="mt-2 flex flex-col gap-2">
            <SectionHeader title={t("customFieldsLabel")} />
            {visibleCustomFields.map((field) => (
              <CustomFieldRow key={`${entry.id}-${field.name}`} field={field} />
            ))}
          </div>
        ) : null}
        {group === null && history.length > 0 ? (
          <div data-testid="detail-history" className="mt-2 flex flex-col gap-2">
            <SectionHeader title={`${t("passwordHistoryLabel")} (${history.length})`} />
            {history.map((row, index) => (
              <HistoryRow
                key={`${entry.id}-${row.changedAt}-${index}`}
                password={row.password}
                changedAt={row.changedAt}
              />
            ))}
          </div>
        ) : null}
      </div>
      <div className="mt-4 flex gap-2">
        <Button type="button" onClick={onEdit} variant="secondary">
          {t("editEntry")}
        </Button>
        <Button type="button" onClick={() => setConfirmOpen(true)} variant="danger-outline">
          {t("deleteEntry")}
        </Button>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        title={t("deleteEntry")}
        body={t("deleteConfirm")}
        confirmLabel={t("confirmDelete")}
        cancelLabel={t("confirmCancel")}
        destructive
        confirmTestId="entry-delete-confirm"
        onConfirm={() => {
          setConfirmOpen(false);
          onDelete();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
