"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Badge, Banner, Button, ConfirmDialog, EmptyState, Input } from "@vaultkeepr/ui";
import {
  addCloudFolder,
  checkCloudQuota,
  CLOUD_MAX_TOTAL_QUOTA_FREE,
  CLOUD_MAX_TOTAL_QUOTA_PRO,
  generateCloudThumbnail,
  getCloudFilesByFolder,
  getCloudFolders,
  shouldHaveThumbnail
} from "@vaultkeepr/cloud/dist/index.mjs";
import type { CloudFile, Vault } from "@vaultkeepr/core";
import {
  deleteCloudFileAndDetach,
  downloadAndDecryptCloudFile,
  encryptAndUploadCloudFile,
  signCloudAuth
} from "@/lib/vault-web/cloudFilesOps";
import { createIndexedDbVaultStore } from "@/lib/vault-web/storeIndexedDb";
import type { VaultStore } from "@/lib/vault-web/store";
import { useVault } from "@/lib/vault-web/useVault";
import { SharePanel } from "./SharePanel";
import { useVaultLocale } from "../i18n";

const THUMBNAIL_WIDTH = 64;

export function computeCloudQuotaUsed(vault: Vault): number {
  if (typeof vault.cloudQuotaUsed === "number") return vault.cloudQuotaUsed;
  return (vault.cloudFiles ?? []).reduce((total, file) => total + file.originalSize, 0);
}

export function resolveCloudMaxQuotaBytes(hasPremium: boolean): number {
  return hasPremium ? CLOUD_MAX_TOTAL_QUOTA_PRO : CLOUD_MAX_TOTAL_QUOTA_FREE;
}

export function canAcceptCloudFile(usedBytes: number, incomingBytes: number, maxQuotaBytes: number): boolean {
  return checkCloudQuota(usedBytes, incomingBytes, maxQuotaBytes);
}

export function formatCloudBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function isCloudPreviewable(mimeType: string): boolean {
  return mimeType.startsWith("image/") || mimeType === "application/pdf";
}

function toBase64DataUrl(data: Uint8Array, mimeType: string): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < data.length; offset += chunkSize) {
    binary += String.fromCharCode(...data.subarray(offset, offset + chunkSize));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

export interface CloudPanelProps {
  vault: Vault;
  masterKey: Uint8Array;
  commit: (next: Vault) => Promise<boolean>;
}

interface CloudPreviewState {
  fileId: string;
  url: string;
  mimeType: string;
  fileName: string;
}

type CloudErrorKey = "cloudError" | "cloudFileTooLarge" | "cloudQuotaFull";

export function CloudPanel({ vault, masterKey, commit }: CloudPanelProps) {
  const { t } = useVaultLocale();
  const { getSyncIdentityAccount } = useVault();
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [newFolder, setNewFolder] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<CloudErrorKey | null>(null);
  const [preview, setPreview] = useState<CloudPreviewState | null>(null);
  const [shareFile, setShareFile] = useState<CloudFile | null>(null);
  const [fileToDelete, setFileToDelete] = useState<CloudFile | null>(null);
  const storeRef = useRef<VaultStore | null>(null);
  const addressRef = useRef<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const folders = useMemo(() => getCloudFolders(vault), [vault]);
  const files = useMemo(
    () => (selectedFolder ? getCloudFilesByFolder(vault, selectedFolder) : vault.cloudFiles ?? []),
    [vault, selectedFolder]
  );
  const quotaUsed = computeCloudQuotaUsed(vault);
  const quotaMax = resolveCloudMaxQuotaBytes(false);
  const quotaFull = !canAcceptCloudFile(quotaUsed, 1, quotaMax);

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => revokePreviewUrl, [revokePreviewUrl]);

  const closePreview = useCallback(() => {
    revokePreviewUrl();
    setPreview(null);
  }, [revokePreviewUrl]);

  const ensureAddress = useCallback(async (): Promise<string> => {
    if (addressRef.current) return addressRef.current;
    if (!storeRef.current) storeRef.current = createIndexedDbVaultStore();
    const blob = await storeRef.current.get();
    addressRef.current = blob?.syncWalletAddress ?? null;
    if (!addressRef.current) throw new Error("cloud-address-unavailable");
    return addressRef.current;
  }, []);

  const signUploadAuth = useCallback(async (address: string) => {
    const account = getSyncIdentityAccount();
    if (!account) throw new Error("cloud-auth-unavailable");
    return signCloudAuth(account, address, "upload");
  }, [getSyncIdentityAccount]);

  const signDeleteAuth = useCallback(async (cids: string[], address: string) => {
    const account = getSyncIdentityAccount();
    if (!account) throw new Error("cloud-auth-unavailable");
    return signCloudAuth(account, address, "delete", cids);
  }, [getSyncIdentityAccount]);

  const mapError = useCallback((e: unknown): CloudErrorKey => {
    const message = e instanceof Error ? e.message : "";
    if (message === "cloud-quota-exceeded") return "cloudQuotaFull";
    if (message.includes("too_large")) return "cloudFileTooLarge";
    return "cloudError";
  }, []);

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const address = await ensureAddress();
      const auth = await signUploadAuth(address);
      const data = new Uint8Array(await file.arrayBuffer());
      const result = await encryptAndUploadCloudFile(data, file.name, file.type, masterKey, address, {
        folder: selectedFolder ?? undefined,
        vault,
        quotaUsedBytes: quotaUsed,
        maxQuotaBytes: quotaMax,
        auth
      });
      let nextVault = result.vault;
      if (nextVault && shouldHaveThumbnail(result.file.mimeType)) {
        try {
          const thumbnail = await generateCloudThumbnail(
            toBase64DataUrl(data, result.file.mimeType),
            THUMBNAIL_WIDTH
          );
          nextVault = {
            ...nextVault,
            cloudFiles: (nextVault.cloudFiles ?? []).map((f) =>
              f.id === result.file.id ? { ...f, thumbnail } : f
            )
          };
        } catch {}
      }
      await commit(nextVault ?? vault);
    } catch (e) {
      setError(mapError(e));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (file: CloudFile) => {
    setBusyId(file.id);
    setError(null);
    try {
      const address = await ensureAddress();
      const next = await deleteCloudFileAndDetach(vault, file, address, (cids) => signDeleteAuth(cids, address));
      if (preview?.fileId === file.id) closePreview();
      await commit(next);
    } catch (e) {
      setError(mapError(e));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!fileToDelete) return;
    const file = fileToDelete;
    setFileToDelete(null);
    await handleDelete(file);
  };

  const handlePreview = async (file: CloudFile) => {
    if (busyId !== null) return;
    setBusyId(file.id);
    setError(null);
    try {
      const address = await ensureAddress();
      const data = await downloadAndDecryptCloudFile(file, masterKey, address);
      const blob = new Blob([data.slice().buffer as ArrayBuffer], { type: file.mimeType });
      const url = URL.createObjectURL(blob);
      revokePreviewUrl();
      previewUrlRef.current = url;
      setPreview({ fileId: file.id, url, mimeType: file.mimeType, fileName: file.fileName });
    } catch (e) {
      setError(mapError(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleAddFolder = async () => {
    const name = newFolder.trim();
    if (!name) return;
    setNewFolder("");
    await commit(addCloudFolder(vault, name));
  };

  if (shareFile) {
    return (
      <SharePanel masterKey={masterKey} file={shareFile} onBack={() => setShareFile(null)} />
    );
  }

  return (
    <div data-testid="cloud-panel" className="flex flex-col gap-4">
      <h2 className="text-base font-semibold text-vk-text">{t("cloudTitle")}</h2>
      {error ? <Banner tone="danger">{t(error)}</Banner> : null}
      <div className="flex flex-col items-start gap-1">
        <p
          data-testid="cloud-quota"
          className={`vk-chip ${
            quotaFull
              ? "border-vk-destructive bg-vk-destructive-soft text-vk-destructive"
              : "text-vk-muted"
          }`}
        >
          {`${t("cloudQuota")}: ${formatCloudBytes(quotaUsed)} / ${formatCloudBytes(quotaMax)}`}
        </p>
        {quotaFull ? <Badge tone="danger">{t("cloudQuotaFull")}</Badge> : null}
      </div>
      <input
        type="file"
        data-testid="cloud-file-input"
        onChange={handleUpload}
        disabled={uploading}
        className="w-full cursor-pointer rounded-vk-sm border border-vk-border bg-vk-surface p-2 text-xs text-vk-muted transition ease-vk file:mr-2 file:cursor-pointer file:rounded-vk-sm file:border-0 file:bg-vk-accent file:px-2 file:py-1 file:text-xs file:font-semibold file:text-vk-accent-fg hover:file:bg-vk-accent-hover"
      />
      {uploading ? <p className="text-xs text-vk-muted">{t("cloudUploading")}</p> : null}
      <div className="flex flex-wrap gap-1">
        <Button
          type="button"
          data-testid="cloud-folder-tab"
          onClick={() => setSelectedFolder(null)}
          variant={selectedFolder === null ? "accent-ink" : "outline"}
          size="xs"
          className={selectedFolder === null ? "py-1.5" : "py-1.5 text-vk-muted hover:text-vk-text"}
        >
          {t("cloudAll")}
        </Button>
        {folders.map((folder) => (
          <Button
            key={folder}
            type="button"
            data-testid="cloud-folder-tab"
            onClick={() => setSelectedFolder(folder)}
            variant={selectedFolder === folder ? "accent-ink" : "outline"}
            size="xs"
            className={selectedFolder === folder ? "py-1.5" : "py-1.5 text-vk-muted hover:text-vk-text"}
          >
            {folder}
          </Button>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          type="text"
          value={newFolder}
          onChange={(e) => setNewFolder(e.target.value)}
          data-testid="cloud-folder-input"
          placeholder={t("cloudFolderPlaceholder")}
          className="min-w-0 flex-1 px-2 py-1.5 text-xs"
        />
        <Button
          type="button"
          data-testid="cloud-folder-add"
          onClick={() => {
            void handleAddFolder();
          }}
          variant="secondary"
          size="xs"
          className="py-1.5"
        >
          {t("cloudAddFolder")}
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        {files.length === 0 ? <EmptyState title={t("cloudEmpty")} /> : null}
        {files.map((file) => (
          <div
            key={file.id}
            data-testid="cloud-file-row"
            className="flex items-center gap-2 rounded-vk-sm border border-vk-border bg-vk-surface p-2"
          >
            {file.thumbnail ? (
              <img src={file.thumbnail} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-vk-surface-hover text-xs text-vk-muted">
                {file.mimeType.startsWith("image/") ? "IMG" : "DOC"}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-vk-text">{file.fileName}</p>
              <p className="text-xs text-vk-muted">{formatCloudBytes(file.originalSize)}</p>
            </div>
            {isCloudPreviewable(file.mimeType) ? (
              <Button
                type="button"
                data-testid="cloud-file-preview"
                onClick={() => {
                  void handlePreview(file);
                }}
                disabled={busyId !== null}
                variant="outline"
                size="xs"
                className="shrink-0 text-xs text-vk-muted hover:text-vk-text"
              >
                {t("cloudPreview")}
              </Button>
            ) : null}
            <Button
              type="button"
              data-testid="cloud-file-share"
              onClick={() => setShareFile(file)}
              disabled={busyId !== null}
              variant="outline"
              size="xs"
              className="shrink-0 text-xs text-vk-muted hover:text-vk-text"
            >
              {t("cloudShare")}
            </Button>
            <Button
              type="button"
              data-testid="cloud-file-delete"
              onClick={() => setFileToDelete(file)}
              disabled={busyId !== null}
              variant="outline"
              size="xs"
              className="shrink-0 text-xs text-vk-muted hover:text-vk-text"
            >
              {t("deleteEntry")}
            </Button>
          </div>
        ))}
      </div>
      <div
        data-testid="cloud-preview"
        className="vk-panel flex min-h-24 items-center justify-center p-2"
      >
        {preview ? (
          preview.mimeType === "application/pdf" ? (
            <iframe
              src={preview.url}
              title={preview.fileName}
              className="h-64 w-full rounded border-0"
            />
          ) : (
            <img
              src={preview.url}
              alt={preview.fileName}
              className="max-h-64 w-auto rounded object-contain"
            />
          )
        ) : (
          <p className="text-xs text-vk-muted">{t("cloudPreviewEmpty")}</p>
        )}
      </div>
      {preview ? (
        <Button
          type="button"
          data-testid="cloud-preview-close"
          onClick={closePreview}
          variant="secondary"
          size="sm"
          className="self-start"
        >
          {t("cloudPreviewClose")}
        </Button>
      ) : null}
      <ConfirmDialog
        open={fileToDelete !== null}
        title={t("cloudDeleteTitle")}
        body={t("cloudDeleteConfirm")}
        confirmLabel={t("deleteEntry")}
        cancelLabel={t("cancel")}
        destructive
        confirmTestId="cloud-delete-confirm"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setFileToDelete(null)}
      />
    </div>
  );
}
