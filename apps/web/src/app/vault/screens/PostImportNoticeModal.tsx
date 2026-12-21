"use client";

import { useCallback } from "react";
import { Button, Modal, useToasts } from "@vaultkeepr/ui";
import { useVaultLocale, type VaultMessageKey } from "../i18n";
import { usePasskeyEnroll } from "./usePasskeyEnroll";

interface PostImportNoticeModalProps {
  bodyKey: VaultMessageKey;
  onClose(): void;
}

export function PostImportNoticeModal({ bodyKey, onClose }: PostImportNoticeModalProps) {
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const { enroll, busy, errorKey } = usePasskeyEnroll();
  const handleEnroll = useCallback(async () => {
    const enrolled = await enroll();
    if (enrolled) {
      push(t("postImportNoticeEnrolled"), "success");
      onClose();
    }
  }, [enroll, push, t, onClose]);
  return (
    <Modal open onClose={onClose} title={t("postImportNoticeTitle")}>
      <div className="flex flex-col gap-3">
        <p data-testid="post-import-notice" className="text-sm text-vk-text">
          {t(bodyKey)}
        </p>
        <p className="text-sm text-vk-muted">{t("postImportNoticeBody")}</p>
        {errorKey ? (
          <p data-testid="post-import-enroll-error" role="alert" className="text-xs text-vk-destructive">
            {t(errorKey)}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button variant="accent-ink"
            type="button"
            data-testid="post-import-enroll"
            disabled={busy}
            onClick={() => void handleEnroll()}
          >
            {t("postImportNoticeEnroll")}
          </Button>
          <Button
            type="button"
            data-testid="post-import-later"
            disabled={busy}
            onClick={onClose}
            variant="secondary"
          >
            {t("postImportNoticeLater")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
