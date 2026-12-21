"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Input, Modal } from "@vaultkeepr/ui";
import { useVaultLocale } from "../i18n";

interface AddGroupModalProps {
  open: boolean;
  onClose(): void;
  onSubmit(name: string): void;
  title?: string;
  initialName?: string;
}

export function AddGroupModal({ open, onClose, onSubmit, title, initialName = "" }: AddGroupModalProps) {
  const { t } = useVaultLocale();
  const [name, setName] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setError(false);
    }
  }, [open, initialName]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(true);
      return;
    }
    onSubmit(trimmed);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={title ?? t("addGroupTitle")}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <Input
          data-testid="add-group-name"
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(false);
          }}
          autoComplete="off"
        />
        {error ? <p className="text-sm text-vk-destructive">{t("folderNameRequired")}</p> : null}
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" onClick={onClose} variant="secondary">
            {t("cancel")}
          </Button>
          <Button variant="accent-ink" type="submit" data-testid="add-group-submit">
            {t("save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
