"use client";

import { useState, type ChangeEvent } from "react";
import { Button, ConfirmDialog, Input, SectionHeader, useToasts } from "@vaultkeepr/ui";
import {
  createEmptyVault,
  createExportPayload,
  deduplicateEntries,
  exportEncryptedVault,
  importEncryptedVault,
  mergeFolderTrees,
  mergeImportedEntries,
  type FolderNode,
  type SkippedItem,
  type Vault,
  type VaultEntry
} from "@vaultkeepr/core";
import { useVault } from "@/lib/vault-web/useVault";
import { useVaultLocale } from "../i18n";
import { requestPostImportOffer } from "@/lib/vault-web/postImportNotice";
import {
  detectFormat,
  importVault,
  previewImport,
  ImportParseError,
  type ImportFailureReason,
  type ImportFormat
} from "./importHelpers";

const GATE_WORD = "EXPORT";

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function downloadContent(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

interface ImportPreviewState {
  format: ImportFormat;
  entries: VaultEntry[];
  folders: string[];
  newCount: number;
  dupCount: number;
  skipped: SkippedItem[];
}

const IMPORT_FAILURE_KEYS: Record<ImportFailureReason, string> = {
  "pif-zip": "settingsImportPifZip",
  "1pux-missing-data": "settingsImport1PuxMissingData",
  "1pux-corrupt": "settingsImportCorruptArchive",
  "1pux-bad-json": "settingsImportCorruptArchive",
  "unknown-format": "settingsImportUnknownFormat",
  "parse-error": "settingsImportParseError"
};

function importFailureKey(error: unknown): string {
  if (error instanceof ImportParseError) return IMPORT_FAILURE_KEYS[error.reason] ?? "settingsImportParseError";
  return "settingsImportParseError";
}

function importedFolderNodes(vault: Vault, names: string[]): FolderNode[] {
  const existingNames = new Set((vault.folders ?? []).map((f) => f.toLowerCase()));
  const baseSize = (vault.folderTree ?? []).length;
  const now = Date.now();
  return names
    .filter((name) => name.length > 0 && !existingNames.has(name.toLowerCase()))
    .map((name, index) => ({
      id: `folder-${now}-${index}`,
      name,
      parentId: null,
      sortOrder: baseSize + index,
      createdAt: now
    }));
}

export function DataSection() {
  const { t } = useVaultLocale();
  const { state, masterKey, saveVault, passkeyUnlock } = useVault();
  const { push } = useToasts();
  const vault = state.vault;
  const [plainDialogOpen, setPlainDialogOpen] = useState(false);
  const [plainGateOpen, setPlainGateOpen] = useState(false);
  const [gateValue, setGateValue] = useState("");
  const [exportBusy, setExportBusy] = useState(false);
  const [preview, setPreview] = useState<ImportPreviewState | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [encPwdOpen, setEncPwdOpen] = useState(false);
  const [encPwd, setEncPwd] = useState("");
  const [encPwd2, setEncPwd2] = useState("");
  const [encPwdError, setEncPwdError] = useState("");
  const [pendingEncText, setPendingEncText] = useState<string | null>(null);
  const [importPwd, setImportPwd] = useState("");
  const [importPwdError, setImportPwdError] = useState("");

  if (state.status !== "unlocked" || !vault || !masterKey) return null;

  const gateReady = gateValue === GATE_WORD;

  const handleEncryptedExport = async (): Promise<void> => {
    setExportBusy(true);
    try {
      const payload = await exportEncryptedVault(vault, encPwd, vault.secretKey);
      downloadContent(payload, `vaultkeepr-export-${todayStamp()}.vkenc`, "application/json");
      push(t("settingsExportDownloaded"), "success");
      setEncPwdOpen(false);
      setEncPwd("");
      setEncPwd2("");
      setEncPwdError("");
    } catch {
      push(t("settingsExportFailed"), "danger");
    } finally {
      setExportBusy(false);
    }
  };

  const openEncPwdDialog = (): void => {
    setEncPwd("");
    setEncPwd2("");
    setEncPwdError("");
    setEncPwdOpen(true);
  };

  const submitEncPwd = (): void => {
    if (encPwd.length < 8) {
      setEncPwdError(t("settingsExportEncryptedPasswordTooShort"));
      return;
    }
    if (encPwd !== encPwd2) {
      setEncPwdError(t("settingsExportEncryptedPasswordMismatch"));
      return;
    }
    void handleEncryptedExport();
  };

  const openPlainDialog = (): void => {
    setPlainGateOpen(false);
    setGateValue("");
    setPlainDialogOpen(true);
  };

  const continuePlainDialog = (): void => {
    setPlainDialogOpen(false);
    setPlainGateOpen(true);
  };

  const handlePlainDownload = (): void => {
    if (!gateReady) return;
    downloadContent(createExportPayload(vault), `vaultkeepr-export-plain-${todayStamp()}.json`, "application/json");
    push(t("settingsExportDownloaded"), "success");
    setPlainGateOpen(false);
    setGateValue("");
  };

  const handleImportFile = async (file: File): Promise<void> => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const format = detectFormat(file.name, bytes);
    if (!format) {
      push(t("settingsImportUnknownFormat"), "danger");
      return;
    }
    if (format === "1password-pif-zip") {
      push(t("settingsImportPifZip"), "danger");
      return;
    }
    try {
      if (format === "vk-encrypted") {
        setPendingEncText(new TextDecoder().decode(bytes));
        setImportPwd("");
        setImportPwdError("");
        return;
      }
      const parsed = await importVault(format, bytes);
      if (parsed.entries.length === 0) {
        push(t("settingsImportEmpty"), "danger");
        return;
      }
      showPreview(format, parsed.entries, parsed.folders, parsed.skipped);
    } catch (error) {
      push(t(importFailureKey(error) as Parameters<typeof t>[0]), "danger");
    }
  };

  const showPreview = (
    format: ImportFormat,
    entries: VaultEntry[],
    folders: string[],
    skipped: SkippedItem[] = []
  ): void => {
    if (entries.length === 0) {
      push(t("settingsImportEmpty"), "danger");
      return;
    }
    const imported: Vault = { ...createEmptyVault(), entries, folders };
    const counts = previewImport(vault, imported);
    setPreview({ format, entries, folders, skipped, ...counts });
  };

  const foldersFromEntries = (entries: VaultEntry[]): string[] => [
    ...new Set(
      entries
        .map((e: VaultEntry) => (e.folder ?? "").trim())
        .filter((f: string) => f.length > 0)
    )
  ];

  const submitImportPassword = async (): Promise<void> => {
    if (!pendingEncText) return;
    setImportBusy(true);
    try {
      let result;
      try {
        result = await importEncryptedVault(pendingEncText, importPwd);
      } catch {
        // Legacy exports were keyed on the master key instead of a password.
        if (!masterKey) throw new Error("bad-password");
        result = await importEncryptedVault(pendingEncText, "", undefined, {
          key: new Uint8Array(masterKey)
        });
      }
      setPendingEncText(null);
      setImportPwd("");
      setImportPwdError("");
      showPreview(
        "vk-encrypted",
        result.vault.entries,
        foldersFromEntries(result.vault.entries)
      );
    } catch {
      setImportPwdError(t("settingsImportEncryptedWrongPassword"));
    } finally {
      setImportBusy(false);
    }
  };

  const onImportInputChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void handleImportFile(file);
  };

  const confirmImport = async (): Promise<void> => {
    if (!preview) return;
    setImportBusy(true);
    try {
      const merged = mergeImportedEntries(vault.entries, preview.entries);
      const deduped = deduplicateEntries(merged.entries);
      const importedNodes = importedFolderNodes(vault, preview.folders);
      const folderTree = mergeFolderTrees(vault.folderTree ?? [], importedNodes);
      const folders = [...(vault.folders ?? []), ...importedNodes.map((n) => n.name)];
      await saveVault({ ...vault, entries: deduped.entries, folders, folderTree });
      push(
        t("settingsImportSuccess")
          .replace("{added}", String(merged.stats.added))
          .replace("{skipped}", String(merged.stats.skipped))
          .replace("{enriched}", String(merged.stats.enriched))
          .replace("{collapsed}", String(deduped.removed)),
        "success"
      );
      if (passkeyUnlock) {
        push(t("postImportReenrollStaysActivePasskey"), "success");
      }
      setPreview(null);
      requestPostImportOffer("postImportNoticeImported");
    } catch {
      push(t("saveFailedToast"), "danger");
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <SectionHeader title={t("settingsExportEncryptedTitle")} />
        <p className="text-sm text-vk-muted">{t("settingsExportEncryptedDescription")}</p>
        <Button variant="accent-ink"
          type="button"
          data-testid="settings-export-encrypted"
          disabled={exportBusy}
          onClick={openEncPwdDialog}
          className="self-start"
        >
          {t("settingsExportEncryptedAction")}
        </Button>
        {encPwdOpen ? (
          <div className="flex flex-col gap-2 rounded-vk-sm border border-vk-border bg-vk-surface p-3">
            <p className="text-xs text-vk-muted">{t("settingsExportEncryptedPasswordHint")}</p>
            <Input
              type="password"
              data-testid="settings-export-enc-pwd"
              value={encPwd}
              onChange={(e) => setEncPwd(e.target.value)}
              placeholder={t("settingsExportEncryptedPasswordLabel")}
              aria-label={t("settingsExportEncryptedPasswordLabel")}
              className="max-w-64 px-3 py-1.5"
              autoComplete="new-password"
            />
            <Input
              type="password"
              data-testid="settings-export-enc-pwd2"
              value={encPwd2}
              onChange={(e) => setEncPwd2(e.target.value)}
              placeholder={t("settingsExportEncryptedPasswordConfirm")}
              aria-label={t("settingsExportEncryptedPasswordConfirm")}
              className="max-w-64 px-3 py-1.5"
              autoComplete="new-password"
            />
            {encPwdError ? <p className="text-xs text-vk-destructive">{encPwdError}</p> : null}
            <div className="flex gap-2">
              <Button variant="accent-ink"
                type="button"
                data-testid="settings-export-enc-download"
                disabled={exportBusy || encPwd.length < 8 || encPwd !== encPwd2}
                onClick={submitEncPwd}
                className="self-start"
              >
                {t("settingsExportEncryptedAction")}
              </Button>
              <Button
                type="button"
                onClick={() => setEncPwdOpen(false)}
                variant="secondary"
                className="self-start"
              >
                {t("cancel")}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <SectionHeader title={t("settingsExportPlainTitle")} />
        <p className="text-sm text-vk-destructive">{t("settingsExportPlainWarning")}</p>
        <Button
          type="button"
          data-testid="settings-export-plain"
          onClick={openPlainDialog}
          variant="danger-outline"
          className="self-start"
        >
          {t("settingsExportPlainAction")}
        </Button>
        {plainGateOpen ? (
          <div className="flex flex-col gap-2 rounded-vk-sm border border-vk-destructive bg-vk-destructive-soft p-3">
            <p className="text-xs text-vk-destructive">{t("settingsExportPlainGateHint")}</p>
            <Input
              type="text"
              data-testid="settings-export-plain-confirm"
              value={gateValue}
              onChange={(e) => setGateValue(e.target.value)}
              aria-label={t("settingsExportPlainGateHint")}
              className="max-w-56 px-3 py-1.5 font-mono"
            />
            <Button
              type="button"
              data-testid="settings-export-plain-download"
              disabled={!gateReady}
              onClick={handlePlainDownload}
              variant="destructive"
              className="self-start"
            >
              {t("settingsExportPlainAction")}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <SectionHeader title={t("settingsImportTitle")} />
        <p className="text-sm text-vk-muted">{t("settingsImportDescription")}</p>
        <input
          type="file"
          data-testid="settings-import-input"
          accept=".1pux,.1pif,.xml,.csv,.json,.vkenc,.asc,.gpg,.pgp"
          onChange={onImportInputChange}
          className="max-w-md cursor-pointer rounded-vk-sm border border-vk-border bg-vk-surface text-sm text-vk-text file:mr-3 file:rounded-vk-sm file:border-0 file:bg-vk-surface-hover file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-vk-text"
        />
        {pendingEncText ? (
          <div data-testid="settings-import-enc-prompt" className="flex flex-col gap-2 rounded-vk-sm border border-vk-border bg-vk-surface p-3">
            <p className="text-sm text-vk-text">{t("settingsImportEncryptedPrompt")}</p>
            <Input
              type="password"
              data-testid="settings-import-enc-pwd"
              value={importPwd}
              onChange={(e) => setImportPwd(e.target.value)}
              aria-label={t("settingsImportEncryptedPrompt")}
              className="max-w-64 px-3 py-1.5"
              autoComplete="off"
            />
            {importPwdError ? <p className="text-xs text-vk-destructive">{importPwdError}</p> : null}
            <div className="flex gap-2">
              <Button variant="accent-ink"
                type="button"
                data-testid="settings-import-enc-submit"
                disabled={importBusy || importPwd.length === 0}
                onClick={() => void submitImportPassword()}
                className="self-start"
              >
                {t("settingsImportConfirm")}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setPendingEncText(null);
                  setImportPwd("");
                  setImportPwdError("");
                }}
                variant="secondary"
                className="self-start"
              >
                {t("cancel")}
              </Button>
            </div>
          </div>
        ) : null}
        {preview ? (
          <div data-testid="settings-import-preview" className="flex flex-col gap-2 rounded-vk-sm border border-vk-border bg-vk-surface p-3">
            <p className="text-sm text-vk-text">
              {t("settingsImportPreviewSummary")
                .replace("{new}", String(preview.newCount))
                .replace("{dup}", String(preview.dupCount))}
            </p>
            <p className="font-mono text-xs text-vk-muted">{preview.format}</p>
            {preview.skipped.length > 0 ? (
              <div data-testid="settings-import-skipped" className="text-xs text-vk-muted">
                <p>
                  {t("settingsImportSkippedSummary").replace("{count}", String(preview.skipped.length))}
                </p>
                <ul className="mt-1 list-disc pl-4">
                  {[...new Set(preview.skipped.map((item) => `${item.name || item.type}: ${item.reason}`))].map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex gap-2">
              <Button variant="accent-ink"
                type="button"
                data-testid="settings-import-confirm"
                disabled={importBusy}
                onClick={() => void confirmImport()}
              >
                {t("settingsImportConfirm")}
              </Button>
              <Button type="button" onClick={() => setPreview(null)} variant="secondary">
                {t("cancel")}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={plainDialogOpen}
        title={t("settingsExportPlainTitle")}
        body={t("settingsExportPlainWarning")}
        confirmLabel={t("settingsExportPlainContinue")}
        cancelLabel={t("cancel")}
        destructive
        confirmTestId="settings-export-plain-continue"
        onConfirm={continuePlainDialog}
        onCancel={() => setPlainDialogOpen(false)}
      />
    </div>
  );
}