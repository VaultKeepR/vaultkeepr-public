import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertCircle, Download, X } from "lucide-react";
import { useLocale } from "../context/LocaleContext";
import { useSyncConflict } from "../hooks/useSyncConflict";
import { useVault } from "../context/VaultContext";
import { sendMessage } from "../lib/chromeMessaging";
import { toast } from "sonner";















export function SyncConflictBanner() {
  const { t } = useLocale();
  const { address } = useVault();
  const { conflict, dismiss } = useSyncConflict();
  const [busy, setBusy] = useState(false);

  if (!address || !conflict) return null;

  const onPull = async () => {
    if (busy) return;
    setBusy(true);
    const toastId = toast.loading(t("common.loading"));
    try {
      await sendMessage<{ok: boolean;applied?: boolean;error?: string;}>({
        type: "SYNC_FROM_IPFS",
        manual: true
      });




      await dismiss();
    } catch (e) {
      toast.error(t("header.uploadFailed"));
    } finally {
      toast.dismiss(toastId);
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        className="sync-conflict-banner"
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: "auto", opacity: 1 }}
        exit={{ height: 0, opacity: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        role="alert"
        aria-live="polite">
        
        <div className="sync-conflict-banner__icon">
          <AlertCircle size={16} />
        </div>
        <div className="sync-conflict-banner__text">
          <div className="sync-conflict-banner__title">{t("syncAlerts.syncConflictTitle")}</div>
          <div className="sync-conflict-banner__body">{t("syncAlerts.syncConflictBody")}</div>
          <div className="sync-conflict-banner__actions">
          <button
            type="button"
            className="sync-conflict-banner__btn sync-conflict-banner__btn--primary"
            onClick={onPull}
            disabled={busy}>
          
            <Download size={12} />
            {t("syncAlerts.syncConflictPullRemote")}
          </button>
          <button
            type="button"
            className="sync-conflict-banner__btn sync-conflict-banner__btn--secondary"
            onClick={dismiss}
            disabled={busy}>
          
            {t("syncAlerts.syncConflictDismiss")}
          </button>
          </div>
        </div>
        <button
          type="button"
          className="sync-conflict-banner__dismiss"
          onClick={dismiss}
          aria-label={t("common.close")}
          disabled={busy}>
          
          <X size={12} />
        </button>
      </motion.div>
    </AnimatePresence>);

}