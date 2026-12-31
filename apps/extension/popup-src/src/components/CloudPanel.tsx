





import { useState, useMemo, useRef, useCallback, useEffect } from "react";
import {
  Cloud,
  Search,
  Upload,
  FolderPlus,
  Folder,
  FileText,
  Image as ImageIcon,
  Download,
  Trash2,
  Star,
  ArrowLeft,
  ChevronRight,
  Lock,
  X,
  FileSpreadsheet,
  FileType,
  FileArchive,
  File } from
"lucide-react";


function getFileIcon(mimeType?: string): typeof FileText {
  if (!mimeType) return File;
  if (mimeType.startsWith("image/")) return ImageIcon;
  if (mimeType === "application/pdf") return FileType;
  if (mimeType.includes("word") || mimeType.includes("document")) return FileText;
  if (mimeType.includes("sheet") || mimeType.includes("excel")) return FileSpreadsheet;
  if (mimeType.includes("zip") || mimeType.includes("rar") || mimeType.includes("archive")) return FileArchive;
  if (mimeType.startsWith("text/")) return FileText;
  return File;
}

function getFileIconColor(mimeType?: string): string {
  if (!mimeType) return "#94a3b8";
  if (mimeType.startsWith("image/")) return "#3b82f6";
  if (mimeType === "application/pdf") return "#ef4444";
  if (mimeType.includes("word") || mimeType.includes("document")) return "#2563eb";
  if (mimeType.includes("sheet") || mimeType.includes("excel")) return "#22c55e";
  if (mimeType.startsWith("text/")) return "#a855f7";
  return "#94a3b8";
}
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { toast } from "sonner";
import { PromptDialog } from "./PromptDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { useConfirmDialog } from "../hooks/useConfirmDialog";
import {
  type CloudFile,
  type CloudFileCategory,
  validateCloudFile,
  checkCloudQuota,
  encryptCloudFile,
  decryptCloudFile,
  autoDetectFolder,
  CLOUD_MAX_FILE_SIZE_FREE,
  CLOUD_MAX_FILE_SIZE_PRO,
  CLOUD_MAX_FILES } from
"@vaultkeepr/cloud";
import { getCloudQuotaForTier } from "@vaultkeepr/premium";
import { generateCloudThumbnail, shouldHaveThumbnail } from "@vaultkeepr/cloud";
import { sha256 } from "@noble/hashes/sha2.js";
import { uploadCloudFragments, downloadCloudFragments, deleteCloudFragments } from "../lib/cloudStorage";
import { getCachedPassword } from "../lib/getCachedPassword";

import { logger } from "@vaultkeepr/logger";
type PanelView = "folders" | "files" | "detail" | "upload";

export function CloudPanel({ onExit }: {onExit?: () => void;}) {
  const { t } = useLocale();
  const { address, isPremium, tier } = useVault();


  const [cloudFiles, setCloudFiles] = useState<CloudFile[]>([]);
  const [cloudFolders, setCloudFolders] = useState<string[]>([]);
  const [quotaUsed, setQuotaUsed] = useState(0);
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [view, setView] = useState<PanelView>("folders");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const maxQuota = getCloudQuotaForTier(tier);
  const folders = useMemo(() => {
    const foldersSet = new Set<string>(["Documents", "Images"]);
    cloudFolders.forEach((f) => foldersSet.add(f));
    cloudFiles.forEach((f) => {if (f.folder) foldersSet.add(f.folder);});
    return Array.from(foldersSet).sort();
  }, [cloudFiles, cloudFolders]);


  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.local) return;

    const KEYS = ["vaultKeeperCloudFiles", "vaultKeeperCloudFolders", "vaultKeeperCloudQuotaUsed"];

    chrome.storage.local.get(KEYS, (r) => {
      if (Array.isArray(r.vaultKeeperCloudFiles)) setCloudFiles(r.vaultKeeperCloudFiles);
      if (Array.isArray(r.vaultKeeperCloudFolders)) setCloudFolders(r.vaultKeeperCloudFolders);
      if (typeof r.vaultKeeperCloudQuotaUsed === "number") setQuotaUsed(r.vaultKeeperCloudQuotaUsed);
    });

    const listener = (changes: {[key: string]: chrome.storage.StorageChange;}, area: string) => {
      if (area !== "local") return;
      if (changes.vaultKeeperCloudFiles) {
        const v = changes.vaultKeeperCloudFiles.newValue;
        if (Array.isArray(v)) setCloudFiles(v);
      }
      if (changes.vaultKeeperCloudFolders) {
        const v = changes.vaultKeeperCloudFolders.newValue;
        if (Array.isArray(v)) setCloudFolders(v);
      }
      if (changes.vaultKeeperCloudQuotaUsed) {
        const v = changes.vaultKeeperCloudQuotaUsed.newValue;
        if (typeof v === "number") setQuotaUsed(v);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);


  const persistCloud = useCallback(async (updates: {
    cloudFiles?: CloudFile[];
    cloudFolders?: string[];
    cloudQuotaUsed?: number;
  }) => {
    if (typeof chrome === "undefined" || !chrome.storage?.local) return;

    const storageUpdates: Record<string, unknown> = {};
    if (updates.cloudFiles !== undefined) {
      storageUpdates.vaultKeeperCloudFiles = updates.cloudFiles;
      setCloudFiles(updates.cloudFiles);
    }
    if (updates.cloudFolders !== undefined) {
      storageUpdates.vaultKeeperCloudFolders = updates.cloudFolders;
      setCloudFolders(updates.cloudFolders);
    }
    if (updates.cloudQuotaUsed !== undefined) {
      storageUpdates.vaultKeeperCloudQuotaUsed = updates.cloudQuotaUsed;
      setQuotaUsed(updates.cloudQuotaUsed);
    }

    await chrome.storage.local.set(storageUpdates);


    chrome.runtime.sendMessage({ type: "UPLOAD_TO_IPFS", useCachedPassword: true }).then((res) => {
      logger.debug("[CloudPanel] UPLOAD_TO_IPFS result:", JSON.stringify(res));
    }).catch((e) => {
      logger.warn("[CloudPanel] UPLOAD_TO_IPFS failed:", e);
    });
  }, []);


  const filteredFiles = useMemo(() => {
    return cloudFiles.filter((f) => {
      const matchesSearch = !searchQuery || f.fileName.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesFolder = currentFolder ? f.folder === currentFolder : true;
      return matchesSearch && matchesFolder;
    });
  }, [cloudFiles, searchQuery, currentFolder]);

  const selectedFile = useMemo(() =>
  cloudFiles.find((f) => f.id === selectedFileId),
  [cloudFiles, selectedFileId]
  );

  const folderFileCounts = useMemo(() => {
    return folders.reduce((acc, folder) => {
      acc[folder] = cloudFiles.filter((f) => f.folder === folder).length;
      return acc;
    }, {} as Record<string, number>);
  }, [folders, cloudFiles]);


  const getMasterKey = async (): Promise<Uint8Array> => {
    const pwd = await getCachedPassword();
    if (pwd) return sha256(new TextEncoder().encode(pwd));
    try {
      const res = await chrome.runtime.sendMessage({ type: "GET_SECRET_KEY" });
      const sk = typeof res?.secretKey === "string" ? res.secretKey : null;
      if (sk) return sha256(new TextEncoder().encode(`sk:${sk}`));
    } catch {}
    throw new Error(t("cloud.unlockRequired"));
  };

  const getMasterKeys = async (): Promise<Uint8Array[]> => {
    const keys: Uint8Array[] = [];
    const primary = await getMasterKey();
    keys.push(primary);
    try {
      const res = await chrome.runtime.sendMessage({ type: "GET_SECRET_KEY" });
      const sk = typeof res?.secretKey === "string" ? res.secretKey : null;
      const alt = sk ? sha256(new TextEncoder().encode(`sk:${sk}`)) : null;
      if (alt && alt !== primary) keys.push(alt);
      const pwd = await getCachedPassword();
      const pwdKey = pwd ? sha256(new TextEncoder().encode(pwd)) : null;
      if (pwdKey && !keys.some((k) => k.every((b, i) => b === pwdKey[i]))) keys.push(pwdKey);
    } catch {}
    return keys;
  };


  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (fileInputRef.current) fileInputRef.current.value = "";

    if (!address) {
      toast.error(t("settings.syncIpfsErrWallet"));
      return;
    }

    setUploading(true);
    setUploadProgress(t("cloud.sending"));

    try {

      const validation = await validateCloudFile(file);
      if (!validation.valid) {
        const errMap: Record<string, string> = {
          too_large: t("cloud.errorTooLarge"),
          video_forbidden: "Video files are not supported",
          invalid_type: "File type not supported",
          invalid_header: "Invalid file header"
        };
        throw new Error(errMap[validation.error || ""] || validation.error);
      }


      const maxFileSize = isPremium ? CLOUD_MAX_FILE_SIZE_PRO : CLOUD_MAX_FILE_SIZE_FREE;
      if (file.size > maxFileSize) {
        const limitMB = (maxFileSize / (1024 * 1024)).toFixed(0);
        throw new Error(t("cloud.errorTooLarge") + ` (max ${limitMB} MB)`);
      }


      if (!checkCloudQuota(quotaUsed, file.size, maxQuota)) {
        throw new Error(t("cloud.errorTooLarge"));
      }


      if (cloudFiles.length >= CLOUD_MAX_FILES) {
        throw new Error("Maximum file limit reached");
      }

      const masterKey = await getMasterKey();


      const arrayBuf = await file.arrayBuffer();
      const fileBytes = new Uint8Array(arrayBuf);


      let thumbnail: string | undefined;
      if (shouldHaveThumbnail(file.type)) {
        try {
          let binary = "";
          const chunkSize = 8192;
          for (let i = 0; i < fileBytes.length; i += chunkSize) {
            const chunk = fileBytes.subarray(i, Math.min(i + chunkSize, fileBytes.length));
            binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
          }
          const base64 = btoa(binary);
          const dataUrl = `data:${file.type};base64,${base64}`;
          thumbnail = await generateCloudThumbnail(dataUrl, 64);
        } catch (e) {
          logger.warn("[CloudPanel] thumbnail generation failed:", e);
        }
      }


      setUploadProgress(t("secureDocuments.encrypting"));
      const { fragments, nonce, contentHash, fragmentCount, wrappedKey } = await encryptCloudFile(fileBytes, masterKey);


      const cids = await uploadCloudFragments(fragments, address, (completed, total) => {
        setUploadProgress(t("cloud.uploadingProgress").replace("{current}", String(completed)).replace("{total}", String(total)));
      });


      const folder = currentFolder || autoDetectFolder(file.type);
      const newFile: CloudFile = {
        id: crypto.randomUUID(),
        category: validation.category as CloudFileCategory || (file.type.startsWith("image/") ? "photo" : "document"),
        fileName: file.name,
        folder,
        fragments: cids,
        nonce,
        thumbnail,
        originalSize: file.size,
        mimeType: file.type,
        fragmentCount,
        contentHash,
        wrappedKey,
        addedAt: new Date().toISOString(),
        modifiedAt: Date.now()
      };


      const newCloudFiles = [...cloudFiles, newFile];
      const newQuota = quotaUsed + file.size;
      await persistCloud({
        cloudFiles: newCloudFiles,
        cloudQuotaUsed: newQuota
      });

      toast.success(t("common.success"));
      setView(currentFolder ? "files" : "folders");
    } catch (e) {
      logger.error("[CloudPanel] Upload error:", e);
      toast.error(e instanceof Error ? e.message : t("cloud.uploadError"));
    } finally {
      setUploading(false);
      setUploadProgress("");
    }
  };


  const handleDownload = async (file: CloudFile) => {
    setDownloading(true);
    try {
      const keys = await getMasterKeys();
      const fragments = await downloadCloudFragments(file.fragments, undefined, address || undefined);
      let decrypted: Uint8Array | null = null;
      let lastErr: unknown = null;
      for (const key of keys) {
        try {
          decrypted = await decryptCloudFile(fragments, file.nonce, key, file.wrappedKey);
          break;
        } catch (e) {
          lastErr = e;
        }
      }
      if (!decrypted) throw lastErr ?? new Error(t("common.error"));

      const blob = new Blob([decrypted as unknown as BlobPart], { type: file.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.fileName;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(t("common.success"));
    } catch (e) {
      logger.error("[CloudPanel] Download error:", e);
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setDownloading(false);
    }
  };



  const handleDelete = (fileId: string) => {
    const fileToDelete = cloudFiles.find((f) => f.id === fileId);
    if (!fileToDelete) return;

    confirmDialog.ask({
      title: t("common.delete"),
      message: t("common.deleteConfirm"),
      variant: "danger",
      confirmLabel: t("common.delete"),
      onConfirm: async () => {

        if (address) {
          try {
            await deleteCloudFragments(fileToDelete.fragments, address);
          } catch (e) {
            logger.warn("[CloudPanel] Unpin error:", e);
          }
        }

        const newCloudFiles = cloudFiles.filter((f) => f.id !== fileId);
        const newQuota = Math.max(0, quotaUsed - fileToDelete.originalSize);
        await persistCloud({
          cloudFiles: newCloudFiles,
          cloudQuotaUsed: newQuota
        });

        setSelectedFileId(null);
        setView(currentFolder ? "files" : "folders");
        toast.success(t("common.success"));
      }
    });
  };


  const handleToggleFavorite = async (file: CloudFile) => {
    const newCloudFiles = cloudFiles.map((f) =>
    f.id === file.id ? { ...f, favorite: !f.favorite, modifiedAt: Date.now() } : f
    );
    await persistCloud({ cloudFiles: newCloudFiles });
  };



  const [folderPromptOpen, setFolderPromptOpen] = useState(false);
  const confirmDialog = useConfirmDialog();
  const handleCreateFolder = () => {
    setFolderPromptOpen(true);
  };
  const handleFolderConfirm = (name: string) => {
    setFolderPromptOpen(false);
    if (!name?.trim()) return;
    const newFolders = [...cloudFolders, name.trim()];
    persistCloud({ cloudFolders: newFolders });
  };
  const handleFolderCancel = () => setFolderPromptOpen(false);


  const goBack = () => {
    if (view === "detail") {
      setSelectedFileId(null);
      setPreviewUrl(null);
      setPreviewText(null);
      setView(currentFolder ? "files" : "folders");
    } else if (view === "files") {
      setCurrentFolder(null);
      setView("folders");
    } else if (onExit) {
      onExit();
    }
  };


  useEffect(() => {
    if (view !== "detail" || !selectedFile) {
      setPreviewUrl(null);
      setPreviewText(null);
      return;
    }
    const isSupportedPreview =
    selectedFile.mimeType?.startsWith("image/") ||
    selectedFile.mimeType === "application/pdf" ||
    selectedFile.mimeType?.startsWith("text/");

    if (!isSupportedPreview) return;
    if (!selectedFile.fragments?.length) return;

    let cancelled = false;
    const loadPreview = async () => {
      setPreviewLoading(true);
      try {
        const keys = await getMasterKeys();
        const fragments = await downloadCloudFragments(selectedFile.fragments, undefined, address || undefined);
        let decrypted: Uint8Array | null = null;
        for (const key of keys) {
          try {
            decrypted = await decryptCloudFile(fragments, selectedFile.nonce, key, selectedFile.wrappedKey);
            break;
          } catch {}
        }
        if (!decrypted) throw new Error("decrypt-failed");
        if (cancelled) return;

        if (selectedFile.mimeType?.startsWith("text/")) {
          const text = new TextDecoder().decode(decrypted);
          setPreviewText(text);
        } else {
          const blob = new Blob([decrypted as unknown as BlobPart], { type: selectedFile.mimeType });
          const url = URL.createObjectURL(blob);
          setPreviewUrl(url);
        }
      } catch (e) {
        logger.warn("[CloudPanel] Preview load failed:", e);
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    };
    loadPreview();

    return () => {
      cancelled = true;
      setPreviewText(null);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [view, selectedFileId]);


  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const quotaPercent = Math.min(100, quotaUsed / maxQuota * 100);

  return (
    <div className="cloud-panel">
      {}
      <div className="cloud-header">
        {(view === "files" || view === "detail") &&
        <button className="cloud-back" onClick={goBack}>
            <ArrowLeft size={16} />
          </button>
        }
        <div className="cloud-header-info">
          <h2 className="cloud-title">
            <Cloud size={16} />
            {view === "files" && currentFolder ? currentFolder : t("cloud.title")}
          </h2>
          <div className="cloud-quota">
            <div className="cloud-quota-bar">
              <div className="cloud-quota-fill" style={{ width: `${quotaPercent}%` }} />
            </div>
            <span className="cloud-quota-text">
              {formatSize(quotaUsed)} / {formatSize(maxQuota)}
            </span>
          </div>
        </div>
        <div className="cloud-header-actions">
          <button
            className="cloud-action-btn"
            title={t("cloud.createFolder")}
            onClick={handleCreateFolder}>
            
            <FolderPlus size={16} />
          </button>
          <button
            className="cloud-action-btn cloud-action-btn--accent"
            title={t("cloud.upload") || "Upload"}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}>
            
            <Upload size={16} />
          </button>
        </div>
      </div>

      {}
      {uploading &&
      <div className="cloud-upload-bar">
          <div className="cloud-upload-spinner" />
          <span>{uploadProgress}</span>
        </div>
      }

      {}
      {(view === "folders" || view === "files") && cloudFiles.length > 0 &&
      <div className="cloud-search">
          <Search size={14} className="cloud-search-icon" />
          <input
          type="text"
          placeholder={t("common.search")}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="cloud-search-input" />
        
          {searchQuery &&
        <button className="cloud-search-clear" onClick={() => setSearchQuery("")}>
              <X size={12} />
            </button>
        }
        </div>
      }

      {}
      <div className="cloud-content">
        {}
        {view === "folders" && !searchQuery &&
        <>
            {}
            <div className="cloud-badge">
              <Lock size={10} />
              <span>AES-256 / XChaCha20 / IPFS</span>
            </div>

            {cloudFiles.length === 0 &&
          <div className="cloud-empty">
                <div className="cloud-empty-icon">
                  <Cloud size={32} />
                </div>
                <p className="cloud-empty-title">{t("cloud.emptyTitle")}</p>
                <p className="cloud-empty-sub">{t("cloud.emptySub")}</p>
                <button
              className="cloud-upload-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}>
              
                  <Upload size={16} />
                  {t("cloud.upload") || "Upload"}
                </button>
              </div>
          }

            {cloudFiles.length > 0 &&
          <div className="cloud-folder-list">
                {folders.map((folder) =>
            <button
              key={folder}
              className="cloud-folder-card"
              onClick={() => {setCurrentFolder(folder);setView("files");}}>
              
                    <span className="cloud-folder-icon">
                      <Folder size={20} />
                    </span>
                    <span className="cloud-folder-name">{folder}</span>
                    <span className="cloud-folder-count">
                      {folderFileCounts[folder] || 0}
                    </span>
                    <ChevronRight size={14} className="cloud-folder-arrow" />
                  </button>
            )}
              </div>
          }
          </>
        }

        {}
        {(view === "files" || view === "folders" && searchQuery) &&
        <>
            {filteredFiles.length === 0 ?
          <div className="cloud-empty">
                <div className="cloud-empty-icon">
                  <FileText size={28} />
                </div>
                <p className="cloud-empty-sub">
                  {searchQuery ? t("commandPalette.noResults") : t("cloud.emptyTitle")}
                </p>
              </div> :

          <div className="cloud-file-list">
                {filteredFiles.map((file) => {
              const Icon = getFileIcon(file.mimeType);
              const iconColor = getFileIconColor(file.mimeType);
              return (
                <button
                  key={file.id}
                  className={`cloud-file-card${selectedFileId === file.id ? " selected" : ""}`}
                  onClick={() => {setSelectedFileId(file.id);setView("detail");}}>
                  
                      <span className="cloud-file-icon">
                        {file.thumbnail ?
                    <img src={file.thumbnail} alt="" className="cloud-file-thumb" /> :

                    <Icon size={18} color={iconColor} />
                    }
                      </span>
                      <span className="cloud-file-info">
                        <span className="cloud-file-name">{file.fileName}</span>
                        <span className="cloud-file-meta">
                          {formatSize(file.originalSize)}
                          {file.folder && !currentFolder &&
                      <> / {file.folder}</>
                      }
                        </span>
                      </span>
                      <button
                    className={`cloud-fav-btn${file.favorite ? " active" : ""}`}
                    onClick={(e) => {e.stopPropagation();handleToggleFavorite(file);}}>
                    
                        <Star size={14} fill={file.favorite ? "currentColor" : "none"} />
                      </button>
                    </button>);

            })}
              </div>
          }
          </>
        }

        {}
        {view === "detail" && selectedFile &&
        <div className="cloud-detail">
            <div className="cloud-detail-preview">
              {previewLoading ?
            <div className="cloud-detail-loading">
                  <div className="cloud-upload-spinner" />
                  <span>{t("secureDocuments.downloading") || "Loading..."}</span>
                </div> :
            previewUrl && selectedFile.mimeType?.startsWith("image/") ?
            <img src={previewUrl} alt="" className="cloud-detail-thumb cloud-detail-thumb--hq" /> :
            previewUrl && selectedFile.mimeType === "application/pdf" ?
            <iframe src={previewUrl} className="cloud-detail-pdf-preview" title="PDF Preview" /> :
            previewText !== null && selectedFile.mimeType?.startsWith("text/") ?
            <pre className="cloud-detail-text-preview">{previewText}</pre> :
            selectedFile.thumbnail ?
            <img src={selectedFile.thumbnail} alt="" className="cloud-detail-thumb" /> :

            <span className="cloud-detail-icon">
                  {(() => {const Icon = getFileIcon(selectedFile.mimeType);return <Icon size={48} color={getFileIconColor(selectedFile.mimeType)} />;})()}
                </span>
            }
            </div>

            <div className="cloud-detail-name">{selectedFile.fileName}</div>

            <div className="cloud-detail-meta-card">
              <div className="cloud-detail-row">
                <span>Type</span>
                <span>{selectedFile.mimeType}</span>
              </div>
              <div className="cloud-detail-row">
                <span>{t("secureDocuments.size") || "Size"}</span>
                <span>{formatSize(selectedFile.originalSize)}</span>
              </div>
              <div className="cloud-detail-row">
                <span>Fragments</span>
                <span>{selectedFile.fragmentCount} chunks</span>
              </div>
              <div className="cloud-detail-row">
                <span>{t("secureDocuments.added") || "Added"}</span>
                <span>{new Date(selectedFile.addedAt).toLocaleDateString()}</span>
              </div>
              {selectedFile.folder &&
            <div className="cloud-detail-row">
                  <span>{t("cloud.folders")}</span>
                  <span>{selectedFile.folder}</span>
                </div>
            }
              <div className="cloud-detail-row">
                <span>Hash</span>
                <span className="cloud-hash-mono">{selectedFile.contentHash?.slice(0, 16)}...</span>
              </div>
            </div>

            <div className="cloud-detail-actions">
              <button
              className="cloud-download-btn"
              onClick={() => handleDownload(selectedFile)}
              disabled={downloading}>
              
                <Download size={16} />
                {downloading ? t("secureDocuments.downloading") || "Downloading..." : t("cloud.download") || "Download"}
              </button>

              <button
              className="cloud-delete-btn"
              onClick={() => handleDelete(selectedFile.id)}>
              
                <Trash2 size={14} />
                {t("common.delete")}
              </button>
            </div>
          </div>
        }
      </div>

      {}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/avif,application/pdf,text/plain,application/rtf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        style={{ display: "none" }}
        onChange={handleFileSelect} />
      
      <PromptDialog
        open={folderPromptOpen}
        title={t("cloud.createFolderTitle") || "New folder"}
        message={t("cloud.createFolderHint") || "Folder name"}
        inputType="text"
        confirmLabel={t("common.create") || "Create"}
        cancelLabel={t("common.cancel") || "Cancel"}
        onConfirm={handleFolderConfirm}
        onCancel={handleFolderCancel} />
      
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.req?.title || ""}
        message={confirmDialog.req?.message || ""}
        variant={confirmDialog.req?.variant || "danger"}
        confirmLabel={confirmDialog.req?.confirmLabel}
        cancelLabel={confirmDialog.req?.cancelLabel}
        onConfirm={() => {
          confirmDialog.req?.onConfirm();
          confirmDialog.close();
        }}
        onCancel={confirmDialog.close} />
      
    </div>);

}