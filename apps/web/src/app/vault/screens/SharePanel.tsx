"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { CloudFile } from "@vaultkeepr/core";
import {
  createShare,
  fetchShareMeta,
  listShareRecords,
  receiveShare,
  revokeShare,
  type CreateShareResult,
  type ReceiveShareResult,
  type ShareMeta,
  type ShareRecord,
  type ShareTtl
} from "@/lib/vault-web/secureShare";
import { createIndexedDbVaultStore } from "@/lib/vault-web/storeIndexedDb";
import type { VaultStore } from "@/lib/vault-web/store";
import { Banner, Button, EmptyState, Input } from "@vaultkeepr/ui";
import { useVaultLocale } from "../i18n";
import { logger } from "@vaultkeepr/logger";
import { scheduleDefaultClipboardClear } from "./useCopyFlash";

const DAY_MS = 24 * 60 * 60 * 1000;
const EVERGREEN_META_THRESHOLD_MS = 365 * DAY_MS;
const COPIED_RESET_MS = 2000;

const TTL_OPTIONS: ShareTtl[] = ["1h", "24h", "7d", "evergreen"];

const TTL_TESTIDS: Record<ShareTtl, string> = {
  "1h": "share-ttl-1h",
  "24h": "share-ttl-24h",
  "7d": "share-ttl-7d",
  evergreen: "share-ttl-evergreen"
};

const TTL_KEYS: Record<ShareTtl, "shareTtl1h" | "shareTtl24h" | "shareTtl7d" | "shareTtlEvergreen"> = {
  "1h": "shareTtl1h",
  "24h": "shareTtl24h",
  "7d": "shareTtl7d",
  evergreen: "shareTtlEvergreen"
};

export interface ParsedShareUrl {
  shareId: string;
  keyHex: string;
  displayUrl: string;
}

export function parseShareUrl(value: string): ParsedShareUrl | null {
  const hashIndex = value.indexOf("#");
  if (hashIndex < 0) return null;
  const base = value.slice(0, hashIndex);
  const keyHex = value.slice(hashIndex + 1);
  const marker = base.lastIndexOf("/s/");
  if (marker < 0) return null;
  const shareId = base.slice(marker + 3);
  if (!shareId || !keyHex) return null;
  return { shareId, keyHex, displayUrl: base };
}

export function isEvergreenRecord(expiresAt: number): boolean {
  return expiresAt === 0;
}

export function mapMetaExpiry(expiresAt: number, now: number = Date.now()): number {
  return expiresAt > now + EVERGREEN_META_THRESHOLD_MS ? 0 : expiresAt;
}

function isPreviewable(mimeType: string): boolean {
  return mimeType.startsWith("image/") || mimeType === "application/pdf";
}

export interface SharePanelProps {
  masterKey: Uint8Array;
  file: CloudFile | null;
  onBack?: () => void;
}

type ShareView = "send" | "receive" | "my-shares";
type ShareErrorKey = "shareError" | "shareWrongPin" | "shareNeedsLink";
type ShareBusy = "generate" | "check" | "receive" | "revoke";

interface ParsedShare {
  shareId: string;
  keyHex: string;
}

function tabClass(active: boolean): string {
  return `rounded-vk-sm px-2 py-1.5 text-xs font-medium transition ease-vk ${
    active
      ? "bg-vk-accent text-vk-accent-fg hover:bg-vk-accent-hover"
      : "border border-vk-border text-vk-muted hover:bg-vk-surface-hover hover:text-vk-text"
  }`;
}

function labelClass(): string {
  return "text-xs font-medium text-vk-muted";
}

function formatExpiry(expiresAt: number): string {
  return new Date(expiresAt).toLocaleString();
}

export function SharePanel({ masterKey, file, onBack }: SharePanelProps) {
  const { t } = useVaultLocale();
  const [view, setView] = useState<ShareView>(file ? "send" : "receive");
  const [ttl, setTtl] = useState<ShareTtl>("24h");
  const [isPublic, setIsPublic] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [maxViewsInput, setMaxViewsInput] = useState("");
  const [busy, setBusy] = useState<ShareBusy | null>(null);
  const [error, setError] = useState<ShareErrorKey | null>(null);
  const [result, setResult] = useState<CreateShareResult | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);
  const [receiveUrl, setReceiveUrl] = useState("");
  const [receivePin, setReceivePin] = useState("");
  const [parsedShare, setParsedShare] = useState<ParsedShare | null>(null);
  const [meta, setMeta] = useState<ShareMeta | null>(null);
  const [received, setReceived] = useState<ReceiveShareResult | null>(null);
  const [receivedUrl, setReceivedUrl] = useState<string | null>(null);
  const [records, setRecords] = useState<ShareRecord[]>([]);
  const receivedUrlRef = useRef<string | null>(null);
  const storeRef = useRef<VaultStore | null>(null);
  const addressRef = useRef<string | null>(null);

  const parsedMaxViews = useMemo(() => {
    const trimmed = maxViewsInput.trim();
    if (trimmed === "") return undefined;
    const parsed = Number(trimmed);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }, [maxViewsInput]);

  const clearReceivedUrl = useCallback(() => {
    if (receivedUrlRef.current) {
      URL.revokeObjectURL(receivedUrlRef.current);
      receivedUrlRef.current = null;
    }
    setReceivedUrl(null);
  }, []);

  useEffect(() => clearReceivedUrl, [clearReceivedUrl]);

  useEffect(() => {
    if (view === "my-shares") setRecords(listShareRecords());
  }, [view]);

  const resetFeedback = useCallback(() => {
    setError(null);
    setCopiedUrl(false);
    setCopiedPin(false);
  }, []);

  const ensureAddress = useCallback(async (): Promise<string> => {
    if (addressRef.current) return addressRef.current;
    if (!storeRef.current) storeRef.current = createIndexedDbVaultStore();
    const blob = await storeRef.current.get();
    addressRef.current = blob?.syncWalletAddress ?? null;
    if (!addressRef.current) throw new Error("cloud-address-unavailable");
    return addressRef.current;
  }, []);

  const handleGenerate = async () => {
    if (!file || busy !== null) return;
    setBusy("generate");
    resetFeedback();
    setResult(null);
    try {
      const address = await ensureAddress();
      const pin = pinInput.trim();
      setResult(
        await createShare(
          file,
          bytesToHex(masterKey),
          { ttl, isPublic, maxViews: parsedMaxViews },
          isPublic ? undefined : pin === "" ? undefined : pin,
          address
        )
      );
    } catch {
      setError("shareError");
    } finally {
      setBusy(null);
    }
  };

  const copyUrl = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.url);
      scheduleDefaultClipboardClear();
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), COPIED_RESET_MS);
    } catch (e) { logger.warn("[web] share URL copy failed:", (e as Error)?.message); }
  };

  const copyPin = async () => {
    if (!result || result.pin === "") return;
    try {
      await navigator.clipboard.writeText(result.pin);
      scheduleDefaultClipboardClear();
      setCopiedPin(true);
      setTimeout(() => setCopiedPin(false), COPIED_RESET_MS);
    } catch (e) { logger.warn("[web] share PIN copy failed:", (e as Error)?.message); }
  };

  const handleReceiveUrlChange = (value: string) => {
    resetFeedback();
    setMeta(null);
    setReceived(null);
    clearReceivedUrl();
    const parsed = parseShareUrl(value);
    if (parsed) {
      setParsedShare({ shareId: parsed.shareId, keyHex: parsed.keyHex });
      setReceiveUrl(parsed.displayUrl);
    } else {
      setParsedShare(null);
      setReceiveUrl(value);
    }
  };

  const handleCheckMeta = async () => {
    if (busy !== null) return;
    if (!parsedShare) {
      setError("shareNeedsLink");
      return;
    }
    setBusy("check");
    resetFeedback();
    try {
      setMeta(await fetchShareMeta(parsedShare.shareId));
    } catch {
      setError("shareError");
    } finally {
      setBusy(null);
    }
  };

  const handleReceive = async () => {
    if (busy !== null) return;
    if (!parsedShare) {
      setError("shareNeedsLink");
      return;
    }
    setBusy("receive");
    resetFeedback();
    try {
      const pin = receivePin.trim();
      const downloaded = await receiveShare(
        parsedShare.shareId,
        parsedShare.keyHex,
        pin === "" ? null : pin
      );
      clearReceivedUrl();
      const blob = new Blob([downloaded.data.slice().buffer as ArrayBuffer], {
        type: downloaded.mimeType
      });
      const url = URL.createObjectURL(blob);
      receivedUrlRef.current = url;
      setReceivedUrl(url);
      setReceived(downloaded);
    } catch (e) {
      setError(
        e instanceof Error && e.message.includes("403") ? "shareWrongPin" : "shareError"
      );
    } finally {
      setBusy(null);
    }
  };

  const handleRevoke = async (shareId: string) => {
    if (busy !== null) return;
    setBusy("revoke");
    setError(null);
    try {
      await revokeShare(shareId);
    } catch {
      setError("shareError");
    }
    setRecords(listShareRecords());
    setBusy(null);
  };

  return (
    <div data-testid="share-panel" className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        {onBack ? (
          <Button
            type="button"
            data-testid="share-back"
            onClick={onBack}
            variant="secondary"
            size="xs"
            className="py-1.5"
          >
            {t("back")}
          </Button>
        ) : null}
        <h2 className="text-base font-semibold text-vk-text">{t("shareTitle")}</h2>
      </div>
      {error ? <Banner tone="danger">{t(error)}</Banner> : null}
      <div className="flex gap-1">
        <button
          type="button"
          data-testid="share-tab-send"
          onClick={() => setView("send")}
          className={tabClass(view === "send")}
        >
          {t("shareTabSend")}
        </button>
        <button
          type="button"
          data-testid="share-tab-receive"
          onClick={() => setView("receive")}
          className={tabClass(view === "receive")}
        >
          {t("shareTabReceive")}
        </button>
        <button
          type="button"
          data-testid="share-tab-mine"
          onClick={() => setView("my-shares")}
          className={tabClass(view === "my-shares")}
        >
          {t("shareTabMine")}
        </button>
      </div>
      {view === "send" ? (
        <div className="flex flex-col gap-3">
          {file ? (
            <div className="rounded-vk-sm border border-vk-border bg-vk-surface p-2">
              <p className={labelClass()}>{t("shareFileLabel")}</p>
              <p className="truncate text-xs font-medium text-vk-text">{file.fileName}</p>
            </div>
          ) : (
            <p className="text-xs text-vk-muted">{t("shareSelectFile")}</p>
          )}
          <div className="flex flex-col gap-1">
            <p className={labelClass()}>{t("shareTtlLabel")}</p>
            <div className="flex flex-wrap gap-2">
              {TTL_OPTIONS.map((option) => (
                <label key={option} className="flex items-center gap-1.5 text-xs text-vk-muted">
                  <input
                    type="radio"
                    name="share-ttl"
                    data-testid={TTL_TESTIDS[option]}
                    checked={ttl === option}
                    onChange={() => setTtl(option)}
                    disabled={busy !== null}
                    className="h-3.5 w-3.5 accent-vk-accent"
                  />
                  {t(TTL_KEYS[option])}
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <p className={labelClass()}>{t("shareVisibilityLabel")}</p>
            <div className="flex gap-2">
              <label className="flex items-center gap-1.5 text-xs text-vk-muted">
                <input
                  type="radio"
                  name="share-visibility"
                  data-testid="share-visibility-public"
                  checked={isPublic}
                  onChange={() => setIsPublic(true)}
                  disabled={busy !== null}
                  className="h-3.5 w-3.5 accent-vk-accent"
                />
                {t("sharePublic")}
              </label>
              <label className="flex items-center gap-1.5 text-xs text-vk-muted">
                <input
                  type="radio"
                  name="share-visibility"
                  data-testid="share-visibility-pin"
                  checked={!isPublic}
                  onChange={() => setIsPublic(false)}
                  disabled={busy !== null}
                  className="h-3.5 w-3.5 accent-vk-accent"
                />
                {t("sharePinProtected")}
              </label>
            </div>
          </div>
          {!isPublic ? (
            <Input
              type="text"
              data-testid="share-pin-input"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={t("sharePinPlaceholder")}
              disabled={busy !== null}
              className="px-2 py-1.5 text-xs disabled:opacity-50"
            />
          ) : null}
          <div className="flex flex-col gap-1">
            <p className={labelClass()}>{t("shareMaxViewsLabel")}</p>
            <Input
              type="number"
              min={1}
              data-testid="share-max-views"
              value={maxViewsInput}
              onChange={(e) => setMaxViewsInput(e.target.value)}
              placeholder={t("shareMaxViewsPlaceholder")}
              disabled={busy !== null}
              className="px-2 py-1.5 text-xs disabled:opacity-50"
            />
          </div>
          <Button variant="accent-ink"
            type="button"
            data-testid="share-generate"
            onClick={() => {
              void handleGenerate();
            }}
            disabled={!file || busy !== null}
            size="sm"
            className="py-2"
          >
            {busy === "generate" ? t("shareGenerating") : t("shareGenerate")}
          </Button>
          {result ? (
            <div data-testid="share-result" className="flex flex-col gap-2">
              <div className="flex flex-col gap-1">
                <p className={labelClass()}>{t("shareUrlLabel")}</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    data-testid="share-url"
                    value={result.url.slice(0, result.url.indexOf("#"))}
                    className="min-w-0 flex-1 rounded-vk-sm border border-vk-border bg-vk-surface px-2 py-1.5 font-mono text-sm text-vk-text"
                  />
                  <Button
                    type="button"
                    data-testid="share-copy"
                    onClick={() => {
                      void copyUrl();
                    }}
                    variant="secondary"
                    size="xs"
                    className="py-1.5"
                  >
                    {copiedUrl ? t("shareCopied") : t("copy")}
                  </Button>
                </div>
              </div>
              <p data-testid="share-result-expiry" className="text-xs text-vk-muted">
                {result.expiresAt === 0
                  ? `${t("shareExpiresLabel")}: ${t("shareNoExpiry")}`
                  : `${t("shareExpiresLabel")}: ${formatExpiry(result.expiresAt)}`}
              </p>
              {result.pin !== "" ? (
                <div data-testid="share-result-pin" className="flex flex-col gap-1">
                  <p className={labelClass()}>{t("sharePinLabel")}</p>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-vk-warning">
                      {result.pin}
                    </span>
                    <Button
                      type="button"
                      data-testid="share-copy-pin"
                      onClick={() => {
                        void copyPin();
                      }}
                      variant="secondary"
                      size="xs"
                      className="py-1.5"
                    >
                      {copiedPin ? t("shareCopied") : t("copy")}
                    </Button>
                  </div>
                  <p className="text-xs text-vk-muted">{t("sharePinHint")}</p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : view === "receive" ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <p className={labelClass()}>{t("shareUrlLabel")}</p>
            <Input
              type="text"
              data-testid="share-receive-url"
              value={receiveUrl}
              onChange={(e) => handleReceiveUrlChange(e.target.value)}
              placeholder={t("shareReceiveUrlPlaceholder")}
              disabled={busy !== null}
              className="px-2 py-1.5 text-xs disabled:opacity-50"
            />
          </div>
          <Input
            type="text"
            data-testid="share-receive-pin"
            value={receivePin}
            onChange={(e) => setReceivePin(e.target.value)}
            placeholder={t("shareReceivePinPlaceholder")}
            disabled={busy !== null}
            className="px-2 py-1.5 text-xs disabled:opacity-50"
          />
          <div className="flex gap-2">
            <Button
              type="button"
              data-testid="share-receive-check"
              onClick={() => {
                void handleCheckMeta();
              }}
              disabled={busy !== null}
              variant="secondary"
              size="xs"
              className="py-1.5"
            >
              {busy === "check" ? t("shareFetching") : t("shareCheckMeta")}
            </Button>
            <Button variant="accent-ink"
              type="button"
              data-testid="receive-share"
              onClick={() => {
                void handleReceive();
              }}
              disabled={busy !== null}
              size="sm"
              className="py-2"
            >
              {busy === "receive" ? t("shareReceiving") : t("shareReceive")}
            </Button>
          </div>
          {meta ? (
            <div
              data-testid="share-receive-meta"
              className="flex flex-col gap-1 rounded-vk-sm border border-vk-border bg-vk-surface p-2"
            >
              <p data-testid="share-receive-expiry" className="text-xs text-vk-muted">
                {mapMetaExpiry(meta.expiresAt) === 0
                  ? `${t("shareMetaExpiry")}: ${t("shareNoExpiry")}`
                  : `${t("shareMetaExpiry")}: ${formatExpiry(mapMetaExpiry(meta.expiresAt))}`}
              </p>
              <p data-testid="share-receive-views" className="text-xs text-vk-muted">
                {meta.maxViews === 0
                  ? `${t("shareMetaViews")}: ${t("shareUnlimitedViews")}`
                  : `${t("shareMetaViews")}: ${meta.viewCount} / ${meta.maxViews}`}
              </p>
            </div>
          ) : null}
          {received && receivedUrl ? (
            <div
              data-testid="share-received"
              className="flex flex-col gap-2 rounded-vk-sm border border-vk-border bg-vk-surface p-2"
            >
              <p className="truncate text-xs font-medium text-vk-text">{received.fileName}</p>
              {received.mimeType.startsWith("image/") ? (
                <img
                  src={receivedUrl}
                  alt={received.fileName}
                  className="max-h-64 w-auto rounded object-contain"
                />
              ) : received.mimeType === "application/pdf" ? (
                <iframe
                  src={receivedUrl}
                  title={received.fileName}
                  className="h-64 w-full rounded border-0"
                />
              ) : null}
              <a
                data-testid="share-receive-download"
                href={receivedUrl}
                download={received.fileName}
                className="rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-1.5 text-center text-xs font-medium text-vk-text transition ease-vk hover:bg-vk-surface-hover"
              >
                {t("shareDownload")}
              </a>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {records.length === 0 ? <EmptyState title={t("shareMySharesEmpty")} /> : null}
          {records.map((record) => (
            <div
              key={record.id}
              data-testid="share-record-row"
              className="flex items-center gap-2 rounded-vk-sm border border-vk-border bg-vk-surface p-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-vk-text">{record.fileName}</p>
                <p data-testid="share-record-expiry" className="text-xs text-vk-muted">
                  {isEvergreenRecord(record.expiresAt)
                    ? t("shareNoExpiry")
                    : `${t("shareExpiresLabel")}: ${formatExpiry(record.expiresAt)}`}
                </p>
              </div>
              <Button
                type="button"
                data-testid="share-revoke"
                onClick={() => {
                  void handleRevoke(record.id);
                }}
                disabled={busy !== null}
                variant="secondary"
                size="xs"
                className="py-1.5"
              >
                {busy === "revoke" ? t("shareRevoking") : t("shareRevoke")}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}