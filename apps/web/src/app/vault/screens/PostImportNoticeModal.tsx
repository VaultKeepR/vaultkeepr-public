"use client";

import { useCallback } from "react";
import { Button, Modal, useToasts } from "@vaultkeepr/ui";
import { useVaultLocale, type VaultMessageKey } from "../i18n";
import { usePasskeyEnroll } from "./usePasskeyEnroll";
import type { PostImportNoticeVariant } from "@/lib/vault-web/postImportNotice";

interface PostImportNoticeModalProps {
  variant?: PostImportNoticeVariant;
  bodyKey?: VaultMessageKey;
  onClose(): void;
}

export function PostImportNoticeModal({ variant = "create", bodyKey, onClose }: PostImportNoticeModalProps) {
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const { enroll, busy, errorKey } = usePasskeyEnroll();
  const isImport = variant === "import-passkey";
  const handleEnroll = useCallback(async () => {
    const enrolled = await enroll();
    if (enrolled) {
      push(t(isImport ? "postImportReenrollDonePasskey" : "postImportNoticeEnrolled"), "success");
      onClose();
    }
  }, [enroll, push, t, onClose, isImport]);
  return (
    <Modal
      open
      onClose={onClose}
      title={t(isImport ? "postImportReenrollTitlePasskey" : "postImportNoticeTitle")}
    >
      <div className="flex flex-col gap-3">
        <p
          data-testid="post-import-notice"
          data-variant={variant}
          className="text-sm text-vk-text"
        >
          {t(isImport ? "postImportReenrollBodyPasskey" : (bodyKey ?? "postImportNoticeCreated"))}
        </p>
        {!isImport ? (
          <p className="text-sm text-vk-muted">{t("postImportNoticeBody")}</p>
        ) : null}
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
            {t(isImport ? "postImportReenrollAction" : "postImportNoticeEnroll")}
          </Button>
          <Button
            type="button"
            data-testid="post-import-later"
            disabled={busy}
            onClick={onClose}
            variant="secondary"
          >
            {t(isImport ? "postImportReenrollLater" : "postImportNoticeLater")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
