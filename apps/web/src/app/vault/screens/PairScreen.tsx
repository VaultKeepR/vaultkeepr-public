"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Smartphone } from "lucide-react";
import { generatePairKeypair, type PairKeypair, type Vault } from "@vaultkeepr/core";
import { Button, Input } from "@vaultkeepr/ui";
import { useVault } from "@/lib/vault-web/useVault";
import { shouldShowPostImportOffer, type PostImportNoticeVariant } from "@/lib/vault-web/postImportNotice";
import { pollPairingOnce, startPairingRequest } from "@/lib/vault-web/pairClient";
import {
  PAIR_PASTE_MAX_PAYLOAD_CHARS,
  PAIR_PASTE_POLL_INTERVAL_MS,
  PAIR_PASTE_POLL_TIMEOUT_MS,
  acceptSendSession,
  decryptReceivedPairVault,
  mergeReceivedVault,
  parsePastedPairCode
} from "@/lib/vault-web/pairPaste";
import { encryptVaultForReceiver, submitEncryptedVault } from "@/lib/vault-web/pairSend";
import { createIndexedDbVaultStore } from "@/lib/vault-web/storeIndexedDb";
import { VaultLocaleToggle, useVaultLocale, type VaultMessageKey } from "../i18n";
import { PostImportNoticeModal } from "./PostImportNoticeModal";
import { logger } from "@vaultkeepr/logger";

type PairStatus = "waiting" | "received" | "expired" | "error";
type PasteStatus = "idle" | "accepting" | "polling" | "choosing" | "password" | "sending" | "sent";
type MergeNotice = "adopted" | "legacy" | null;

interface PendingPairPayload {
  keypair: PairKeypair;
  encryptedPayload: string;
  sourcePublicKeyHex: string;
  received: Vault;
}

interface ReceiveOffer {
  sessionId: string;
  publicKeyHex: string;
}

export function PairScreen({ onCancel }: { onCancel: () => void }) {
  const { t } = useVaultLocale();
  const { state, consumePairResult, consumePairMergeResult } = useVault();
  const [uri, setUri] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [status, setStatus] = useState<PairStatus>("waiting");
  const [sessionNonce, setSessionNonce] = useState(0);
  const [pastedCode, setPastedCode] = useState("");
  const [pasteStatus, setPasteStatus] = useState<PasteStatus>("idle");
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPairPayload | null>(null);
  const [mergeNotice, setMergeNotice] = useState<MergeNotice>(null);
  const [passkeyStaysActive, setPasskeyStaysActive] = useState(false);
  const [postImportModal, setPostImportModal] = useState<{
    variant: PostImportNoticeVariant;
    bodyKey?: VaultMessageKey;
  } | null>(null);
  const [offer, setOffer] = useState<ReceiveOffer | null>(null);
  const [offerPassword, setOfferPassword] = useState("");
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const keypairRef = useRef<PairKeypair | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const vaultRef = useRef<Vault | null>(null);
  vaultRef.current = state.vault;
  const pastePollRef = useRef<{ cancelled: boolean } | null>(null);
  const pasteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (state.error) setStatus("error");
  }, [state.error]);

  const stopPastePoll = useCallback(() => {
    if (pastePollRef.current) pastePollRef.current.cancelled = true;
    pastePollRef.current = null;
    if (pasteTimerRef.current) clearTimeout(pasteTimerRef.current);
    pasteTimerRef.current = null;
  }, []);

  useEffect(() => stopPastePoll, [stopPastePoll]);

  const handleReceived = useCallback(
    async (keypair: PairKeypair, encryptedPayload: string, sourcePublicKeyHex: string) => {
      const local = vaultRef.current;
      if (!local) {
        setStatus("received");
        await consumePairResult(keypair, encryptedPayload, sourcePublicKeyHex);
        return;
      }
      try {
        const received = decryptReceivedPairVault(keypair, encryptedPayload, sourcePublicKeyHex);
        setPending({ keypair, encryptedPayload, sourcePublicKeyHex, received });
        setConfirmReplace(false);
        setMergeNotice(null);
        setPasteStatus("choosing");
      } catch {
        setStatus("error");
      }
    },
    [consumePairResult]
  );

  const handleReceivedRef = useRef(handleReceived);
  handleReceivedRef.current = handleReceived;

  useEffect(() => {
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let tickTimer: ReturnType<typeof setInterval> | null = null;

    (async () => {
      try {
        const req = await startPairingRequest("VaultKeepR Web");
        if (cancelled) return;
        keypairRef.current = req.keypair;
        sessionIdRef.current = req.sessionId;
        setUri(req.uri);
        const tick = () => setSecondsLeft(Math.max(0, Math.floor((req.expiresAt - Date.now()) / 1000)));
        tick();
        tickTimer = setInterval(tick, 1_000);

        const poll = async () => {
          if (cancelled || !keypairRef.current || !sessionIdRef.current) return;
          try {
            const result = await pollPairingOnce(keypairRef.current, sessionIdRef.current);
            if (cancelled) return;
            if (result.status === "received" && result.encryptedPayload && result.sourcePublicKeyHex) {
              await handleReceivedRef.current(keypairRef.current, result.encryptedPayload, result.sourcePublicKeyHex);
              return;
            }
            if (result.status === "expired") {
              setStatus("expired");
              return;
            }
          } catch {
            setStatus("error");
            return;
          }
          pollTimer = setTimeout(poll, PAIR_PASTE_POLL_INTERVAL_MS);
        };
        pollTimer = setTimeout(poll, PAIR_PASTE_POLL_INTERVAL_MS);
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      if (tickTimer) clearInterval(tickTimer);
    };
  }, [sessionNonce]);

  const applyMerge = useCallback(async () => {
    const local = vaultRef.current;
    if (!pending || !local || busy) return;
    setBusy(true);
    try {
      const merged = mergeReceivedVault(local, pending.received);
      const adopted = await consumePairMergeResult(merged, pending.keypair, pending.encryptedPayload, pending.sourcePublicKeyHex);
      setMergeNotice(adopted ? "adopted" : "legacy");
      setPasskeyStaysActive(false);
      setPending(null);
      setConfirmReplace(false);
      setPasteStatus("idle");
      setStatus("received");
      const blob = await createIndexedDbVaultStore()
        .get()
        .catch((e) => { logger.warn("[web] indexeddb vault read (pairing) failed:", (e as Error)?.message); return null; });
      if (adopted) {
        if (shouldShowPostImportOffer(blob, true)) setPostImportModal({ variant: "import-passkey" });
      } else {
        const active = Boolean(blob?.prfBlob) || blob?.kdfMode === "prf";
        setPasskeyStaysActive(active);
        if (!active && shouldShowPostImportOffer(blob, true)) {
          setPostImportModal({ variant: "create", bodyKey: "pairMergeLegacyNotice" });
        }
      }
    } catch {
      setPasteError(t("pairMergeFailed"));
    } finally {
      setBusy(false);
    }
  }, [busy, pending, consumePairMergeResult, t]);

  const applyReplace = useCallback(async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await consumePairResult(pending.keypair, pending.encryptedPayload, pending.sourcePublicKeyHex);
      setPending(null);
      setConfirmReplace(false);
      setPasteStatus("idle");
      setStatus("received");
      const blob = await createIndexedDbVaultStore()
        .get()
        .catch((e) => { logger.warn("[web] indexeddb vault read (pairing) failed:", (e as Error)?.message); return null; });
      if (shouldShowPostImportOffer(blob, true)) {
        setPostImportModal({ variant: "import-passkey" });
      }
    } catch {
      setPasteError(t("pairPasteError"));
    } finally {
      setBusy(false);
    }
  }, [busy, consumePairResult, pending, t]);

  const resetPaste = useCallback(() => {
    stopPastePoll();
    setPasteStatus("idle");
    setPasteError(null);
    setPastedCode("");
    setPending(null);
    setMergeNotice(null);
    setPasskeyStaysActive(false);
    setPostImportModal(null);
    setOffer(null);
    setOfferPassword("");
    setConfirmReplace(false);
  }, [stopPastePoll]);

  const submitPaste = useCallback(async () => {
    setPasteError(null);
    setConfirmReplace(false);
    const parsed = parsePastedPairCode(pastedCode);
    if (!parsed) {
      setPasteError(t("pairPasteError"));
      return;
    }
    if (parsed.kind === "receive-offer") {
      if (!vaultRef.current) {
        setPasteError(t("pairPasteNeedsVault"));
        return;
      }
      stopPastePoll();
      setOffer({ sessionId: parsed.sessionId, publicKeyHex: parsed.publicKeyHex });
      setOfferPassword("");
      setPasteStatus("password");
      return;
    }
    stopPastePoll();
    setPasteStatus("accepting");
    const keypair = generatePairKeypair();
    let accepted: boolean;
    try {
      accepted = await acceptSendSession(parsed.sessionId, keypair.publicKeyHex);
    } catch {
      setPasteError(t("pairPasteError"));
      setPasteStatus("idle");
      return;
    }
    if (!accepted) {
      setPasteError(t("pairPasteSessionMissing"));
      setPasteStatus("idle");
      return;
    }
    setPasteStatus("polling");
    const startedAt = Date.now();
    const session = { cancelled: false };
    pastePollRef.current = session;
    const tick = async () => {
      if (session.cancelled) return;
      if (Date.now() - startedAt > PAIR_PASTE_POLL_TIMEOUT_MS) {
        setPasteError(t("pairPasteTimeout"));
        setPasteStatus("idle");
        return;
      }
      try {
        const result = await pollPairingOnce(keypair, parsed.sessionId);
        if (session.cancelled) return;
        if (result.status === "received" && result.encryptedPayload && result.sourcePublicKeyHex) {
          await handleReceivedRef.current(keypair, result.encryptedPayload, result.sourcePublicKeyHex);
          return;
        }
        if (result.status === "expired") {
          setPasteError(t("pairPasteSessionMissing"));
          setPasteStatus("idle");
          return;
        }
      } catch {
        if (session.cancelled) return;
        setPasteError(t("pairPasteError"));
        setPasteStatus("idle");
        return;
      }
      pasteTimerRef.current = setTimeout(() => void tick(), PAIR_PASTE_POLL_INTERVAL_MS);
    };
    pasteTimerRef.current = setTimeout(() => void tick(), PAIR_PASTE_POLL_INTERVAL_MS);
  }, [pastedCode, stopPastePoll, t]);

  const sendToOffer = useCallback(async () => {
    const local = vaultRef.current;
    if (!offer || !local || busy) return;
    setBusy(true);
    setPasteError(null);
    setPasteStatus("sending");
    try {
      const keypair = generatePairKeypair();
      const blob = await createIndexedDbVaultStore()
        .get()
        .catch(() => null);
      const walletAddress = blob?.syncWalletAddress ?? blob?.pairWalletAddress ?? undefined;
      const secretKey = local.secretKey ?? blob?.pairSecretKey ?? undefined;
      const encrypted = encryptVaultForReceiver(keypair, offer.publicKeyHex, local, offerPassword, walletAddress, undefined, secretKey);
      if (encrypted.length > PAIR_PASTE_MAX_PAYLOAD_CHARS) {
        setPasteError(t("pairPasteTooLarge"));
        setPasteStatus("password");
        return;
      }
      await submitEncryptedVault(offer.sessionId, keypair.publicKeyHex, encrypted);
      setOffer(null);
      setOfferPassword("");
      setPasteStatus("sent");
    } catch {
      setPasteError(t("pairPasteError"));
      setPasteStatus("idle");
    } finally {
      setBusy(false);
    }
  }, [busy, offer, offerPassword, t]);

  const retry = useCallback(() => {
    resetPaste();
    setStatus("waiting");
    setSecondsLeft(0);
    setUri(null);
    keypairRef.current = null;
    sessionIdRef.current = null;
    setSessionNonce((n) => n + 1);
  }, [resetPaste]);

  const pasteFlowRunning = pasteStatus === "accepting" || pasteStatus === "polling";

  return (
    <main
      data-testid="vault-pair"
      className="relative flex min-h-screen flex-col items-center justify-center gap-6 bg-vk-bg p-6 text-vk-text"
    >
      <div className="absolute top-4 right-4">
        <VaultLocaleToggle />
      </div>
      <div className="text-center">
        <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-vk-sm bg-vk-accent-soft text-vk-accent">
          <Smartphone size={20} strokeWidth={2} />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">{t("pairTitle")}</h1>
        <p className="mt-2 max-w-md text-sm text-vk-muted">{t("pairInstructions")}</p>
        {status === "waiting" && (
          <ol data-testid="pair-steps" className="mx-auto mt-3 flex max-w-md flex-col gap-1 text-left text-sm text-vk-muted">
            <li className="font-medium text-vk-text">{t("pairStepsTitle")}</li>
            <li>{t("pairStepFromExtension")}</li>
            <li>{t("pairStepPaste")}</li>
            <li>{t("pairStepSend")}</li>
          </ol>
        )}
      </div>
      {status === "received" && (
        <p data-testid="pair-success" className="text-sm text-vk-success">
          {t("pairSuccess")}
        </p>
      )}
      {status === "received" && mergeNotice === "adopted" && (
        <p data-testid="pair-merge-adopted" role="status" className="text-sm text-vk-warning">
          {t("pairMergeAdoptedNotice")}
        </p>
      )}
      {status === "received" && mergeNotice === "legacy" && (
        <p data-testid="pair-merge-legacy" role="alert" className="text-sm text-vk-warning">
          {t("pairMergeLegacyNotice")}
        </p>
      )}
      {status === "received" && mergeNotice === "legacy" && passkeyStaysActive && (
        <p data-testid="pair-merge-passkey-active" role="status" className="text-sm text-vk-success">
          {t("postImportReenrollStaysActivePasskey")}
        </p>
      )}
      {status === "expired" && (
        <>
          <p data-testid="pair-expired" className="text-sm text-vk-warning">
            {t("pairExpired")}
          </p>
          <Button variant="accent-ink" type="button" data-testid="pair-retry" onClick={retry}>
            {t("pairRetry")}
          </Button>
        </>
      )}
      {status === "error" && (
        <p data-testid="pair-error" role="alert" className="text-sm text-vk-destructive">
          {t("pairError")}
        </p>
      )}
      <div
        data-testid="pair-paste-section"
        className="flex w-full max-w-md flex-col gap-2 border-t border-vk-border pt-4"
      >
        <span className="text-sm font-medium text-vk-text">{t("pairPasteLabel")}</span>
        <div className="flex gap-2">
          <Input
            type="text"
            data-testid="pair-paste-input"
            value={pastedCode}
            onChange={(e) => setPastedCode(e.target.value)}
            placeholder={t("pairPastePlaceholder")}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 px-3 py-1.5 font-mono text-xs"
          />
          <Button variant="accent-ink"
            type="button"
            data-testid="pair-paste-submit"
            disabled={pastedCode.trim().length === 0 || busy || pasteFlowRunning}
            onClick={() => void submitPaste()}
            className="shrink-0"
          >
            {t("pairPasteSubmit")}
          </Button>
        </div>
        {pasteFlowRunning && (
          <p data-testid="pair-paste-flow" className="text-sm text-vk-muted">
            {pasteStatus === "accepting" ? t("pairPasteAccepting") : t("pairPasteWaiting")}
          </p>
        )}
        {pasteError && (
          <p data-testid="pair-paste-error" role="alert" className="text-sm text-vk-destructive">
            {pasteError}
          </p>
        )}
        {pasteStatus === "password" && offer && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-vk-muted">{t("pairPasteSendDescription")}</p>
            <label className="flex flex-col gap-1 text-sm text-vk-text">
              {t("masterPassword")}
              <Input
                type="password"
                data-testid="pair-paste-password"
                value={offerPassword}
                onChange={(e) => setOfferPassword(e.target.value)}
                autoComplete="current-password"
                className="px-3 py-1.5"
              />
            </label>
            <div className="flex gap-2">
              <Button variant="accent-ink"
                type="button"
                data-testid="pair-paste-send"
                disabled={offerPassword.length === 0 || busy}
                onClick={() => void sendToOffer()}
              >
                {t("pairPasteSendAction")}
              </Button>
              <Button type="button" data-testid="pair-paste-offer-cancel" onClick={resetPaste} variant="secondary">
                {t("cancel")}
              </Button>
            </div>
          </div>
        )}
        {pasteStatus === "sending" && (
          <p data-testid="pair-paste-sending" className="text-sm text-vk-muted">
            {t("pairPasteSending")}
          </p>
        )}
        {pasteStatus === "sent" && (
          <p data-testid="pair-paste-sent" className="text-sm text-vk-success">
            {t("pairPasteSent")}
          </p>
        )}
        {pasteStatus === "choosing" && pending && (
          <div
            data-testid="pair-merge-option"
            className="flex flex-col gap-3 rounded-vk-sm border border-vk-border bg-vk-surface p-4"
          >
            <span className="text-sm font-semibold text-vk-text">{t("pairMergeOptionTitle")}</span>
            <p className="text-sm text-vk-muted">{t("pairMergeOptionBody")}</p>
            <div className="flex gap-2">
              <Button variant="accent-ink"
                type="button"
                data-testid="pair-merge-apply"
                disabled={busy}
                onClick={() => void applyMerge()}
              >
                {t("pairMergeApply")}
              </Button>
              <Button
                type="button"
                data-testid="pair-replace-request"
                disabled={busy}
                onClick={() => setConfirmReplace(true)}
                variant="secondary"
              >
                {t("pairReplaceAction")}
              </Button>
            </div>
            {confirmReplace && (
              <div className="flex flex-col gap-2 rounded-vk-sm border border-vk-destructive bg-vk-destructive-soft p-3">
                <p className="text-sm text-vk-destructive">{t("pairReplaceConfirmBody")}</p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    data-testid="pair-merge-confirm"
                    disabled={busy}
                    onClick={() => void applyReplace()}
                    variant="destructive"
                  >
                    {t("pairReplaceConfirm")}
                  </Button>
                  <Button type="button" data-testid="pair-replace-cancel" onClick={() => setConfirmReplace(false)} variant="secondary">
                    {t("cancel")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {uri && status === "waiting" && (
        <div data-testid="pair-phone-section" className="flex w-full max-w-md flex-col items-center gap-2 border-t border-vk-border pt-4">
          <p className="text-center text-sm text-vk-muted">{t("pairQrHint")}</p>
          <div className="rounded-vk-sm bg-white p-3">
            <QRCodeSVG value={uri} size={180} level="M" />
          </div>
          <p data-testid="pair-waiting" className="text-sm text-vk-muted">
            {t("pairWaiting")} ({secondsLeft}s)
          </p>
        </div>
      )}
      <button
        type="button"
        data-testid="pair-cancel"
        onClick={onCancel}
        className="rounded-vk-sm border border-vk-border px-4 py-2 text-sm font-medium text-vk-muted transition duration-200 ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
      >
        {t("pairCancel")}
      </button>
      {postImportModal ? (
        <PostImportNoticeModal
          variant={postImportModal.variant}
          bodyKey={postImportModal.bodyKey}
          onClose={() => setPostImportModal(null)}
        />
      ) : null}
    </main>
  );
}
