"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Loader2, Send } from "lucide-react";
import { Button, Input, Modal, useToasts } from "@vaultkeepr/ui";
import {
  PAIR_SEND_POLL_INTERVAL_MS,
  encryptVaultForReceiver,
  formatPairSendCountdown,
  pairSendSecondsLeft,
  pollSendOnce,
  startSendRequest,
  submitEncryptedVault,
  type PairSendRequest
} from "@/lib/vault-web/pairSend";
import { createIndexedDbVaultStore } from "@/lib/vault-web/storeIndexedDb";
import { useVault } from "@/lib/vault-web/useVault";
import { useCopyFlash } from "./useCopyFlash";
import { useVaultLocale } from "../i18n";

type PairSendStatus = "idle" | "waiting" | "encrypting" | "sent" | "expired" | "error";

const DEVICE_NAME = "VaultKeepR Web";

export function PairSendPanel() {
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const { copy, copied } = useCopyFlash();
  const context = useVault();
  const vault = context.state?.vault ?? null;
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<PairSendStatus>("idle");
  const [password, setPassword] = useState("");
  const [uri, setUri] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef<PairSendRequest | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const expiresAtRef = useRef(0);
  const sentRef = useRef(false);
  const passwordRef = useRef("");
  const vaultRef = useRef(vault);
  vaultRef.current = vault;

  const cleanupTimers = useCallback(() => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
    pollTimerRef.current = null;
    countdownRef.current = null;
  }, []);

  useEffect(() => cleanupTimers, [cleanupTimers]);

  const close = useCallback(() => {
    cleanupTimers();
    requestRef.current = null;
    sentRef.current = false;
    passwordRef.current = "";
    setOpen(false);
    setStatus("idle");
    setUri(null);
    setSecondsLeft(0);
    setError(null);
    setPassword("");
  }, [cleanupTimers]);

  const deliver = useCallback(
    async (receiverPublicKeyHex: string) => {
      const request = requestRef.current;
      const vault = vaultRef.current;
      if (!request || !vault || sentRef.current) return;
      sentRef.current = true;
      cleanupTimers();
      setStatus("encrypting");
      try {
        const blob = await createIndexedDbVaultStore()
          .get()
          .catch(() => null);
        const walletAddress = blob?.syncWalletAddress ?? blob?.pairWalletAddress ?? undefined;
        const secretKey = blob?.pairSecretKey ?? undefined;
        const encrypted = encryptVaultForReceiver(
          request.keypair,
          receiverPublicKeyHex,
          vault,
          passwordRef.current,
          walletAddress,
          undefined,
          secretKey
        );
        await submitEncryptedVault(request.sessionId, request.keypair.publicKeyHex, encrypted);
        setStatus("sent");
        push(t("pairSendSent"), "success");
      } catch {
        setStatus("error");
        setError(t("pairSendError"));
      }
    },
    [cleanupTimers, push, t]
  );

  const start = useCallback(async () => {
    cleanupTimers();
    sentRef.current = false;
    setError(null);
    setStatus("waiting");
    const vault = vaultRef.current;
    if (!vault || vault.entries.length === 0) {
      setStatus("error");
      setError(t("pairSendEmpty"));
      return;
    }
    passwordRef.current = password;
    try {
      const request = await startSendRequest(DEVICE_NAME);
      requestRef.current = request;
      expiresAtRef.current = request.expiresAt;
      setUri(request.uri);
      setSecondsLeft(pairSendSecondsLeft(request.expiresAt));
      countdownRef.current = setInterval(() => {
        const remaining = pairSendSecondsLeft(expiresAtRef.current);
        setSecondsLeft(remaining);
        if (remaining <= 0) {
          cleanupTimers();
          setStatus("expired");
        }
      }, 1_000);
      pollTimerRef.current = setInterval(() => {
        const request = requestRef.current;
        if (!request || sentRef.current) return;
        void (async () => {
          try {
            const result = await pollSendOnce(request.sessionId);
            if (result.status === "expired") {
              cleanupTimers();
              setStatus("expired");
              return;
            }
            if (result.status === "accepted" && result.receiverPublicKeyHex) {
              await deliver(result.receiverPublicKeyHex);
            }
          } catch {
            return;
          }
        })();
      }, PAIR_SEND_POLL_INTERVAL_MS);
    } catch {
      setStatus("error");
      setError(t("pairSendError"));
    }
  }, [cleanupTimers, deliver, password, t]);

  const unlocked = vault !== null;
  const emptyVault = unlocked && vault !== null && vault.entries.length === 0;
  const countdownUrgent = secondsLeft < 60;

  return (
    <div data-testid="pair-send-section" className="flex flex-col gap-2 border-t border-vk-border pt-4">
      <div className="flex items-center gap-2">
        <Send size={16} strokeWidth={2} className="text-vk-success" />
        <span className="text-sm font-medium text-vk-text">{t("pairSendTitle")}</span>
      </div>
      <p className="text-sm text-vk-muted">{t("pairSendDescription")}</p>
      <Button
        type="button"
        data-testid="pair-send-action"
        disabled={!unlocked}
        onClick={() => {
          cleanupTimers();
          setStatus("idle");
          setUri(null);
          setSecondsLeft(0);
          setError(null);
          sentRef.current = false;
          setOpen(true);
        }}
        variant="secondary"
        size="sm"
        className="self-start text-sm"
      >
        {t("pairSendAction")}
      </Button>
      <Modal open={open} onClose={close} title={t("pairSendModalTitle")}>
        {status === "idle" ? (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm text-vk-text">
              {t("masterPassword")}
              <Input
                type="password"
                data-testid="pair-send-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="px-3 py-1.5"
              />
            </label>
            <p className="text-xs text-vk-muted">{t("pairSendPasswordHint")}</p>
            {emptyVault ? (
              <p data-testid="pair-send-empty" className="text-sm text-vk-warning">
                {t("pairSendEmpty")}
              </p>
            ) : null}
            <div className="flex gap-2">
              <Button variant="accent-ink"
                type="button"
                data-testid="pair-send-start"
                disabled={password.length === 0 || emptyVault}
                onClick={() => void start()}
              >
                {t("pairSendStart")}
              </Button>
              <Button type="button" data-testid="pair-send-cancel" onClick={close} variant="secondary">
                {t("cancel")}
              </Button>
            </div>
          </div>
        ) : null}
        {status === "waiting" && uri !== null ? (
          <div className="flex flex-col items-center gap-4">
            <div data-testid="pair-qr" className="rounded-vk-sm bg-white p-3">
              <QRCodeSVG value={uri} size={200} level="M" />
            </div>
            <p className="text-center text-sm text-vk-muted">{t("pairSendScanInstructions")}</p>
            <div className="flex w-full flex-col gap-1">
              <span className="text-xs text-vk-muted">{t("pairSendCodeLabel")}</span>
              <div className="flex items-center gap-2">
                <code
                  data-testid="pair-code-display"
                  className="min-w-0 flex-1 break-all rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-1.5 font-mono text-xs text-vk-text"
                >
                  {uri}
                </code>
                <Button
                  type="button"
                  data-testid="pair-send-copy"
                  onClick={() => void copy(uri, "pair-send-copy")}
                  variant="secondary"
                  size="sm"
                  className="shrink-0 text-sm"
                >
                  {copied === "pair-send-copy" ? t("copied") : t("copy")}
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm text-vk-muted">
              <Loader2 size={14} className="animate-spin text-vk-success" />
              <span>{t("pairSendWaiting")}</span>
              <span
                data-testid="pair-send-countdown"
                className={`font-mono font-semibold ${countdownUrgent ? "text-vk-destructive" : "text-vk-text"}`}
              >
                {formatPairSendCountdown(secondsLeft)}
              </span>
            </div>
            <Button type="button" data-testid="pair-send-cancel" onClick={close} variant="secondary">
              {t("cancel")}
            </Button>
          </div>
        ) : null}
        {status === "encrypting" ? (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 size={32} className="animate-spin text-vk-success" />
            <p className="text-sm font-semibold text-vk-muted">{t("pairSendEncrypting")}</p>
          </div>
        ) : null}
        {status === "sent" ? (
          <div className="flex flex-col items-center gap-3 py-6">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-vk-success-soft">
              <Check size={24} strokeWidth={2} className="text-vk-success" />
            </span>
            <p data-testid="pair-send-sent" className="text-sm font-semibold text-vk-success">
              {t("pairSendSent")}
            </p>
          </div>
        ) : null}
        {status === "expired" ? (
          <div className="flex flex-col items-center gap-3 py-2">
            <p data-testid="pair-send-expired" className="text-sm text-vk-warning">
              {t("pairExpired")}
            </p>
            <div className="flex gap-2">
              <Button variant="accent-ink" type="button" data-testid="pair-send-retry" onClick={() => void start()}>
                {t("pairRetry")}
              </Button>
              <Button type="button" data-testid="pair-send-cancel" onClick={close} variant="secondary">
                {t("cancel")}
              </Button>
            </div>
          </div>
        ) : null}
        {status === "error" ? (
          <div className="flex flex-col items-center gap-3 py-2">
            <p data-testid="pair-send-error" role="alert" className="text-center text-sm text-vk-destructive">
              {error ?? t("pairSendError")}
            </p>
            <div className="flex gap-2">
              <Button variant="accent-ink" type="button" data-testid="pair-send-retry" onClick={() => void start()}>
                {t("pairRetry")}
              </Button>
              <Button type="button" data-testid="pair-send-cancel" onClick={close} variant="secondary">
                {t("cancel")}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
