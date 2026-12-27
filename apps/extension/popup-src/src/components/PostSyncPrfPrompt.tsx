



































import { useState, useEffect, useCallback } from "react";
import { Fingerprint, ShieldCheck, AlertTriangle, Loader2 } from "lucide-react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { enrollPrfPasskey } from "../lib/enrollPrf";
import { useLocale } from "../context/LocaleContext";

const STORAGE_REMIND_KEY = "vaultKeeperPrfEnrollmentRemind";
const STORAGE_SKIP_COUNT_KEY = "vaultKeeperPrfEnrollmentSkipCount";
export type PostSyncPrfPromptKind = "create" | "reenroll";

export interface PostSyncPrfPromptProps {





  open: boolean;
  kind?: PostSyncPrfPromptKind;

  onClose: () => void;
}

export function PostSyncPrfPrompt({ open, kind = "create", onClose }: PostSyncPrfPromptProps) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  const [confirmSkip, setConfirmSkip] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (
    typeof window === "undefined" ||
    !window.PublicKeyCredential ||
    !navigator?.credentials?.create)
    {
      setSupported(false);
    } else {
      setSupported(true);
    }
    setError(null);
    setConfirmSkip(false);
  }, [open]);

  const handleEnroll = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await enrollPrfPasskey({ allowExistingCredentials: true });
      if (res.ok) {
        try {
          await chrome.storage.local.remove(STORAGE_REMIND_KEY);
          await chrome.storage.local.remove(STORAGE_SKIP_COUNT_KEY);
        } catch {}
        onClose();
      } else {
        setError(res.error || "Enrollment failed");
      }
    } catch (e) {
      setError((e as Error)?.message || "Unexpected error");
    } finally {
      setBusy(false);
    }
  }, [busy, kind, onClose]);

  const handleSkip = useCallback(async () => {

    try {
      const cur = Number(
        (await chrome.storage.local.get(STORAGE_SKIP_COUNT_KEY))?.[
        STORAGE_SKIP_COUNT_KEY] ??
        0
      );
      await chrome.storage.local.set({
        [STORAGE_SKIP_COUNT_KEY]: cur + 1,
        [STORAGE_REMIND_KEY]: { remind: true, ts: Date.now() }
      });
    } catch {}
    onClose();
  }, [onClose]);











  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  if (!open) return null;

  return createPortal(
    <AnimatePresence>
      {
      }
      <motion.div
        className="vk-prf-prompt-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        role="dialog"
        aria-modal="true"
        aria-busy={busy}
        aria-labelledby="vk-prf-prompt-title"
        data-testid="post-sync-prf-prompt">
        
        <motion.div
          className="vk-prf-prompt-card"
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 10 }}
          transition={{ duration: 0.25, ease: "easeOut" }}>
          
          <div className="vk-prf-prompt-inner">
            <div className="vk-prf-prompt-icon" data-testid="post-sync-prf-icon">
              <ShieldCheck size={32} strokeWidth={1.6} />
            </div>

            <h2
              id="vk-prf-prompt-title"
              className="vk-prf-prompt-title">
              
              {t(kind === "reenroll" ? "postImportReenroll.titlePasskey" : "postSyncPrf.title")}
            </h2>

            <p className="vk-prf-prompt-body">
              {t(kind === "reenroll" ? "postImportReenroll.bodyPasskey" : "postSyncPrf.body")}
            </p>

            {!supported &&
            <div className="vk-prf-prompt-warning" data-testid="post-sync-prf-warning">
                <AlertTriangle
                size={16}
                strokeWidth={1.8}
                style={{ flexShrink: 0, marginTop: 2 }} />
              
                <span>{t("postSyncPrf.unsupported")}</span>
              </div>
            }

            {error &&
            <div className="vk-prf-prompt-error" role="alert" data-testid="post-sync-prf-error">{error}</div>
            }

            <button
              type="button"
              className="vk-prf-prompt-btn-primary"
              data-testid="post-sync-prf-primary"
              onClick={handleEnroll}
              disabled={busy || !supported}
              autoFocus>
              
              {busy ?
              <Loader2 size={18} className="spin" /> :

              <Fingerprint size={18} strokeWidth={1.8} />
              }
              {busy ?
              t("sync.inProgress") || t("common.loading") :
              t(kind === "reenroll" ? "postImportReenroll.action" : "postSyncPrf.enable")}
            </button>

            {

            }
            {!confirmSkip ?
            <button
              type="button"
              className="vk-prf-prompt-btn-skip-first"
              data-testid="post-sync-prf-skip"
              onClick={() => setConfirmSkip(true)}
              disabled={busy}>
              
                {t(kind === "reenroll" ? "postImportReenroll.later" : "postSyncPrf.skipFirst")}
              </button> :

            <div className="vk-prf-prompt-confirm-panel" data-testid="post-sync-prf-confirm-panel">
                <div className="vk-prf-prompt-confirm-text">
                  <strong>{t("postSyncPrf.skipWarningTitle")}</strong>
                  {t("postSyncPrf.skipWarningBody")}
                </div>
                <div className="vk-prf-prompt-confirm-actions">
                  <button
                  type="button"
                  className="vk-prf-prompt-btn-back"
                  data-testid="post-sync-prf-confirm-back"
                  onClick={() => setConfirmSkip(false)}
                  disabled={busy}>
                  
                    {t("common.back")}
                  </button>
                  <button
                  type="button"
                  className="vk-prf-prompt-btn-confirm-skip"
                  data-testid="post-sync-prf-confirm-skip"
                  onClick={handleSkip}
                  disabled={busy}>
                  
                    {t("postSyncPrf.skipConfirm")}
                  </button>
                </div>
              </div>
            }
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}














const LEGACY_PENDING_KEY = "vaultKeeperPostSyncPending";
const LEGACY_KIND_KEY = "vaultKeeperPostSyncKind";
const PENDING_OFFER_KEY = "vaultKeeperPasskeyOfferPending";
const PENDING_KIND_KEY = "vaultKeeperPasskeyOfferKind";
const OFFER_EVENT = "vk-passkey-offer-pending";

export function isPrfOfferSupported(): boolean {
  return typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator !== "undefined" && !!navigator.credentials?.create;
}

function notifyOfferChanged(): void {
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new Event(OFFER_EVENT));
  } catch {}
}

export async function getPostSyncPrfPromptKind(): Promise<PostSyncPrfPromptKind> {
  try {
    const local = await chrome.storage.local.get(PENDING_KIND_KEY);
    if (local?.[PENDING_KIND_KEY] === "reenroll") return "reenroll";
    if (local?.[PENDING_KIND_KEY] === "create") return "create";
    const session = await chrome.storage.session.get(LEGACY_KIND_KEY);
    return session?.[LEGACY_KIND_KEY] === "reenroll" ? "reenroll" : "create";
  } catch {
    return "create";
  }
}

export async function shouldShowPostSyncPrfPrompt(): Promise<boolean> {
  try {
    if (!isPrfOfferSupported()) return false;
    const local = await chrome.storage.local.get(PENDING_OFFER_KEY);
    let pending = local?.[PENDING_OFFER_KEY] === true;
    if (!pending) {
      const session = await chrome.storage.session.get(LEGACY_PENDING_KEY);
      pending = session?.[LEGACY_PENDING_KEY] === true;
    }
    return pending;
  } catch {
    return false;
  }
}

export async function markPostSyncPending(kind: PostSyncPrfPromptKind = "create"): Promise<void> {
  if (!isPrfOfferSupported()) return;
  try {
    await chrome.storage.local.set({
      [PENDING_OFFER_KEY]: true,
      [PENDING_KIND_KEY]: kind
    });
    try {
      await chrome.storage.session.remove(LEGACY_PENDING_KEY);
      await chrome.storage.session.remove(LEGACY_KIND_KEY);
    } catch {}
    notifyOfferChanged();
  } catch {}
}

export async function clearPostSyncPending(): Promise<void> {
  try {
    await chrome.storage.local.remove(PENDING_OFFER_KEY);
    await chrome.storage.local.remove(PENDING_KIND_KEY);
  } catch {}
  try {
    await chrome.storage.session.remove(LEGACY_PENDING_KEY);
    await chrome.storage.session.remove(LEGACY_KIND_KEY);
  } catch {}
  notifyOfferChanged();
}

export async function markUnlockPending(): Promise<void> {
  await markPostSyncPending();
}

export async function getPrfEnrollmentSkipCount(): Promise<number> {
  try {
    const r = await chrome.storage.local.get(STORAGE_SKIP_COUNT_KEY);
    return r[STORAGE_SKIP_COUNT_KEY] as number | undefined || 0;
  } catch {
    return 0;
  }
}
