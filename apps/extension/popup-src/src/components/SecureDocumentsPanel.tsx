





import { useState, useRef, useEffect } from "react";
import { Shield, Lock, ArrowLeft, Trash2, Plus, FileText, Eye, ShieldCheck, IdCard, Globe, Car, Landmark, ShieldPlus } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import {
  generateDocumentId,
  encryptAndFragmentDocument,
  reassembleAndDecryptDocument,
  type SecureDocumentType,
  type SecureDocument,
  type DocumentOcrData } from
"@vaultkeepr/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { uploadDocumentFragments, downloadDocumentFragments } from "../lib/documentStorage";
import { getMaxSecureDocumentsForTier } from "@vaultkeepr/premium";
import { getCachedPassword } from "../lib/getCachedPassword";

import { logger } from "@vaultkeepr/logger";
import { toast } from "sonner";
import { ConfirmDialog } from "./ConfirmDialog";
import { useConfirmDialog } from "../hooks/useConfirmDialog";
const DOC_TYPES: {type: SecureDocumentType;labelKey: string;}[] = [
{ type: "cni", labelKey: "secureDocuments.typeCni" },
{ type: "permit", labelKey: "secureDocuments.typePermit" },
{ type: "rib", labelKey: "secureDocuments.typeRib" },
{ type: "other", labelKey: "secureDocuments.typeOther" }];


const DOC_TYPE_ICONS: Record<SecureDocumentType, any> = {
  cni: IdCard, passport: Globe, permit: Car, rib: Landmark, insurance: ShieldPlus, other: FileText
};

const compressImage = async (dataUrl: string): Promise<string> => {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let width = img.width;
      let height = img.height;
      if (width > 1600) {
        height = Math.round(height * 1600 / width);
        width = 1600;
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.5));
    };
    img.src = dataUrl;
  });
};


function IpfsThumbnail({ doc }: {doc: SecureDocument;}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchThumb = async () => {
      try {
        if (!doc.blurredThumbnail || !doc.blurredThumbnail.startsWith("cid:")) return;
        const parts = doc.blurredThumbnail.split("|");
        const cidPart = parts[0].replace("cid:", "").trim();
        const noncePart = parts[1]?.replace("nonce:", "").trim() || doc.nonce || "";
        if (!cidPart || !noncePart) return;


        const pwd = (await getCachedPassword()) || "";
        const masterKeyBytes = sha256(new TextEncoder().encode(pwd));


        const fragments = await downloadDocumentFragments([cidPart]);
        const decrypted = await reassembleAndDecryptDocument(fragments, noncePart, masterKeyBytes);

        if (active && decrypted.length > 0) {

          let binary = "";
          const bytes = new Uint8Array(decrypted);
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          const b64 = btoa(binary);
          setSrc(`data:${doc.mimeType || "image/jpeg"};base64,${b64}`);
        }
      } catch (e) {
        logger.warn("[IpfsThumbnail] error:", e);
      }
    };
    fetchThumb();
    return () => {active = false;};
  }, [doc.blurredThumbnail, doc.mimeType]);

  if (!src) {
    const Icon = DOC_TYPE_ICONS[doc.type] || FileText;
    return (
      <span className="secure-docs-card-emoji">
        <Icon size={40} className="text-white" />
      </span>);

  }

  return (
    <img
      src={src}
      alt=""
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        filter: 'blur(12px)',
        transform: 'scale(1.15)'
      }} />);


}

function getDocTypeLabel(type: SecureDocumentType, t: (k: string) => string) {
  const map: Record<SecureDocumentType, string> = {
    cni: t("secureDocuments.typeCni"),
    passport: t("secureDocuments.typePassport"),
    permit: t("secureDocuments.typePermit"),
    rib: t("secureDocuments.typeRib"),
    insurance: t("secureDocuments.typeInsurance"),
    other: t("secureDocuments.typeOther")
  };
  return map[type] || type;
}

type PanelView = "list" | "detail" | "add-type" | "add-preview";

export function SecureDocumentsPanel({ onBack: onBackProp }: {onBack?: () => void;} = {}) {
  const { t } = useLocale();
  const { setDocumentsOpen, isPremium } = useVault();


  const [documents, setDocuments] = useState<SecureDocument[]>([]);
  const [view, setView] = useState<PanelView>("list");
  const confirmDialog = useConfirmDialog();
  const [selectedDoc, setSelectedDoc] = useState<SecureDocument | null>(null);
  const [selectedType, setSelectedType] = useState<SecureDocumentType | null>(null);
  const [previewData, setPreviewData] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [ocrName, setOcrName] = useState("");
  const [ocrNumber, setOcrNumber] = useState("");
  const [ocrExpiry, setOcrExpiry] = useState("");
  const [revealing, setRevealing] = useState(false);
  const [revealedUrl, setRevealedUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);


  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (revealedUrl) {
      timer = setTimeout(() => {
        setRevealedUrl(null);
        setRevealing(false);
      }, 15000);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [revealedUrl]);

  useEffect(() => {
    setRevealedUrl(null);
    setRevealing(false);
  }, [selectedDoc?.id]);

  const handleReveal = async () => {
    if (!selectedDoc || revealing || revealedUrl) return;
    setRevealing(true);
    try {

      const pwd = (await getCachedPassword()) || "";
      const masterKeyBytes = sha256(new TextEncoder().encode(pwd));


      const fragments = await downloadDocumentFragments(selectedDoc.fragments);


      const selectedNonce = selectedDoc.nonce || "";
      const decrypted = await reassembleAndDecryptDocument(fragments, selectedNonce, masterKeyBytes);


      let binary = "";
      const bytes = new Uint8Array(decrypted);
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const b64 = btoa(binary);
      setRevealedUrl(`data:${selectedDoc.mimeType || "image/jpeg"};base64,${b64}`);
    } catch (e) {
      logger.error("[Reveal] error:", e);


      toast.error(t("secureDocs.opError") || "Unable to perform this operation.");
    } finally {
      setRevealing(false);
    }
  };


  useEffect(() => {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {

      chrome.storage.local.get("vaultKeeperSecureDocuments", (r) => {
        const docs = r.vaultKeeperSecureDocuments;
        logger.debug("[SecureDocs] mount: local cache has", Array.isArray(docs) ? docs.length : 0, "documents");
        if (Array.isArray(docs)) setDocuments(docs);
      });


      chrome.runtime.sendMessage({ type: "SYNC_FROM_IPFS" }).then(() => {

        chrome.storage.local.get("vaultKeeperSecureDocuments", (r) => {
          const docs = r.vaultKeeperSecureDocuments;
          logger.debug("[SecureDocs] post-sync: local cache has", Array.isArray(docs) ? docs.length : 0, "documents");
          if (Array.isArray(docs)) setDocuments(docs);
        });
      }).catch(() => {});


      const listener = (changes: {[key: string]: chrome.storage.StorageChange;}, area: string) => {
        if (area === "local" && changes.vaultKeeperSecureDocuments) {
          const docs = changes.vaultKeeperSecureDocuments.newValue;
          logger.debug("[SecureDocs] storage.onChanged:", Array.isArray(docs) ? docs.length : 0, "documents");
          setDocuments(Array.isArray(docs) ? docs : []);
        }
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }
  }, []);

  const saveDocuments = (docs: SecureDocument[]) => {
    setDocuments(docs);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultKeeperSecureDocuments: docs });
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const compressedDataUrl = await compressImage(reader.result as string);
      setPreviewData(compressedDataUrl);
      setView("add-preview");
    };
    reader.readAsDataURL(file);

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSave = async () => {
    if (!previewData || !selectedType) return;
    const maxDocs = getMaxSecureDocumentsForTier(isPremium ? "premium" : "free");
    if (documents.length >= maxDocs) return;

    setSaving(true);
    try {

      const base64 = previewData.split(",")[1] || "";
      const binaryStr = atob(base64);
      const imageBytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        imageBytes[i] = binaryStr.charCodeAt(i);
      }


      const cachedPwd = (await getCachedPassword()) || "";
      const keyBytes = sha256(new TextEncoder().encode(cachedPwd || "vault-keeper-extension-documents"));


      const { fragments, nonce } = await encryptAndFragmentDocument(
        imageBytes,
        keyBytes,
        4
      );


      const address = null;
      let fragmentHexes: string[] = [];
      if (address) {
        const cids = await uploadDocumentFragments(fragments, address);
        fragmentHexes = cids;
      } else {

        fragmentHexes = fragments.map((f) => bytesToHex(f));
      }


      const thumbnailBase64 = previewData.substring(0, 120) + "...";

      const ocrResult: DocumentOcrData | undefined =
      ocrName || ocrNumber || ocrExpiry ?
      {
        fullName: ocrName || undefined,
        documentNumber: ocrNumber || undefined,
        expiryDate: ocrExpiry || undefined
      } :
      undefined;

      const newDoc: SecureDocument = {
        id: generateDocumentId(),
        type: selectedType,
        label: label.trim() || "",
        fragments: fragmentHexes,
        nonce,
        blurredThumbnail: thumbnailBase64,
        ocr: ocrResult,
        originalSize: imageBytes.length,
        mimeType: "image/jpeg",
        addedAt: new Date().toISOString().split("T")[0],
        modifiedAt: Date.now()
      };

      saveDocuments([...documents, newDoc]);

      chrome.runtime.sendMessage({ type: "UPLOAD_TO_IPFS" }).catch(() => {});
      resetAddForm();
      setView("list");
    } catch (e) {
      logger.error("[SecureDocuments] Save error:", e);
      toast.error(t("secureDocs.opError") || "Unable to perform this operation.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (docId: string) => {
    confirmDialog.ask({
      title: t("common.delete"),
      message: t("secureDocuments.deleteConfirm"),
      variant: "danger",
      confirmLabel: t("common.delete"),
      onConfirm: () => {
        saveDocuments(documents.filter((d) => d.id !== docId));
        chrome.runtime.sendMessage({ type: "UPLOAD_TO_IPFS" }).catch(() => {});
        setView("list");
        setSelectedDoc(null);
      }
    });
  };

  const resetAddForm = () => {
    setSelectedType(null);
    setPreviewData(null);
    setLabel("");
    setOcrName("");
    setOcrNumber("");
    setOcrExpiry("");
  };

  const goBack = () => {
    if (view === "add-preview") {
      setPreviewData(null);
      setView("add-type");
    } else if (view === "add-type") {
      resetAddForm();
      setView("list");
    } else if (view === "detail") {
      setSelectedDoc(null);
      setView("list");
    } else if (onBackProp) {
      onBackProp();
    } else {
      setDocumentsOpen(false);
    }
  };

  return (
    <div className="secure-docs-panel">
      {}
      <div className="secure-docs-header">
        <button className="secure-docs-back" onClick={goBack}>
          <ArrowLeft size={16} />
          <span>{t("common.back")}</span>
        </button>
        <h2 className="secure-docs-title">
          <Shield size={16} />
          {t("secureDocuments.title")}
        </h2>
      </div>

      {}
      {view === "list" &&
      <div className="secure-docs-content">
          <div className="secure-docs-meta">
            <div className="secure-docs-badge">
              <Lock size={12} />
              <span>AES-256 · XChaCha20 · 4-Fragment</span>
            </div>
            <span className="secure-docs-count">
              {t("secureDocuments.documentCount").replace("{count}", String(documents.length))}
              {" / "}{getMaxSecureDocumentsForTier(isPremium ? "premium" : "free")}
            </span>
          </div>

          {documents.length === 0 ?
        <div className="secure-docs-empty">
              <span className="secure-docs-empty-icon"><ShieldCheck size={32} /></span>
              <p className="secure-docs-empty-title">{t("secureDocuments.emptyState")}</p>
              <p className="secure-docs-empty-hint">{t("secureDocuments.emptyStateHint")}</p>
            </div> :

        <div className="secure-docs-grid">
              {documents.map((doc) =>
          <button
            key={doc.id}
            className="secure-docs-card"
            onClick={() => {setSelectedDoc(doc);setView("detail");}}>
            
                  <div className="secure-docs-card-image">
                    {doc.blurredThumbnail && doc.blurredThumbnail.startsWith("cid:") ?
              <IpfsThumbnail doc={doc} /> :
              doc.blurredThumbnail && doc.blurredThumbnail.startsWith("data:image") ?
              <img
                src={doc.blurredThumbnail}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(12px)', transform: 'scale(1.1)' }} /> :


              <span className="secure-docs-card-emoji">
                        {(() => {
                  const Icon = DOC_TYPE_ICONS[doc.type] || FileText;
                  return <Icon size={40} className="text-white" />;
                })()}
                      </span>
              }
                    <div className="secure-docs-card-lock">
                      <Lock size={16} />
                    </div>
                  </div>
                  <div className="secure-docs-card-info">
                    <span className="secure-docs-card-label">
                      {doc.label || getDocTypeLabel(doc.type, t)}
                    </span>
                    <span className="secure-docs-card-type">
                      {getDocTypeLabel(doc.type, t)}
                    </span>
                  </div>
                </button>
          )}
            </div>
        }

          {documents.length < getMaxSecureDocumentsForTier(isPremium ? "premium" : "free") &&
        <button
          className="secure-docs-add-btn"
          onClick={() => setView("add-type")}>
          
              <Plus size={16} />
              {t("secureDocuments.addDocument")}
            </button>
        }
        </div>
      }

      {}
      {view === "detail" && selectedDoc &&
      <div className="secure-docs-content">
          <div className="secure-docs-detail-image">
            {revealedUrl ?
          <img
            src={revealedUrl}
            alt="Document"
            style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> :


          <>
                {selectedDoc.blurredThumbnail && selectedDoc.blurredThumbnail.startsWith("cid:") ?
            <IpfsThumbnail doc={selectedDoc} /> :

            <span className="secure-docs-detail-emoji">
                     {(() => {
                const Icon = DOC_TYPE_ICONS[selectedDoc.type] || FileText;
                return <Icon size={64} className="text-white" />;
              })()}
                  </span>
            }
                {!revealing &&
            <div className="secure-docs-detail-lock-overlay">
                    <Lock size={24} />
                    <p>{t("secureDocuments.revealHint")}</p>
                  </div>
            }
                {revealing &&
            <div className="secure-docs-detail-lock-overlay">
                    <div className="secure-docs-spinner" />
                    <p>{t("secureDocuments.decrypting") || "Decrypting..."}</p>
                  </div>
            }
              </>
          }
          </div>

          <button
          className="secure-docs-reveal-btn"
          onClick={handleReveal}
          disabled={revealing || !!revealedUrl}>
          
            <Eye size={16} />
            {revealing ? t("secureDocuments.decrypting") || "Decrypting..." : revealedUrl ? t("secureDocuments.revealed") || "Revealed" : t("secureDocuments.reveal")}
          </button>

          {selectedDoc.ocr &&
        <div className="secure-docs-ocr">
              <h3>OCR</h3>
              {selectedDoc.ocr.fullName &&
          <div className="secure-docs-ocr-row">
                  <span>{t("secureDocuments.ocrName")}</span>
                  <strong>{selectedDoc.ocr.fullName}</strong>
                </div>
          }
              {selectedDoc.ocr.documentNumber &&
          <div className="secure-docs-ocr-row">
                  <span>{t("secureDocuments.ocrNumber")}</span>
                  <strong>{selectedDoc.ocr.documentNumber}</strong>
                </div>
          }
              {selectedDoc.ocr.expiryDate &&
          <div className="secure-docs-ocr-row">
                  <span>{t("secureDocuments.ocrExpiry")}</span>
                  <strong>{selectedDoc.ocr.expiryDate}</strong>
                </div>
          }
            </div>
        }

          <div className="secure-docs-meta-card">
            <div className="secure-docs-meta-row">
              <span>Type</span><span>{selectedDoc.mimeType}</span>
            </div>
            <div className="secure-docs-meta-row">
              <span>Size</span><span>{(selectedDoc.originalSize / 1024).toFixed(1)} KB</span>
            </div>
            <div className="secure-docs-meta-row">
              <span>Fragments</span><span>{selectedDoc.fragments.length} chunks</span>
            </div>
            <div className="secure-docs-meta-row">
              <span>Added</span><span>{selectedDoc.addedAt}</span>
            </div>
          </div>

          <button
          className="secure-docs-delete-btn"
          onClick={() => handleDelete(selectedDoc.id)}>
          
            <Trash2 size={14} />
            {t("common.delete")}
          </button>
        </div>
      }

      {}
      {view === "add-type" &&
      <div className="secure-docs-content">
          <h3 className="secure-docs-step-title">{t("secureDocuments.chooseType")}</h3>
          <div className="secure-docs-type-grid">
            {DOC_TYPES.map((dt) => {
            const Icon = DOC_TYPE_ICONS[dt.type] || FileText;
            return (
              <button
                key={dt.type}
                className={`secure-docs-type-card ${selectedType === dt.type ? "selected" : ""}`}
                onClick={() => {
                  setSelectedType(dt.type);
                  fileInputRef.current?.click();
                }}>
                
                  <span className="secure-docs-type-emoji"><Icon size={32} /></span>
                  <span className="secure-docs-type-label">{t(dt.labelKey)}</span>
                </button>);

          })}
          </div>
          <p className="secure-docs-empty-hint" style={{ marginTop: 12, textAlign: "center" }}>{t("secureDocuments.maxSizeHint")}</p>
          <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={handleFileSelect} />
        
        </div>
      }

      {}
      {view === "add-preview" && previewData &&
      <div className="secure-docs-content">
          <div className="secure-docs-preview">
            <img src={previewData} alt="Preview" />
          </div>

          <input
          type="text"
          className="secure-docs-label-input"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={t("secureDocuments.labelPlaceholder")} />
        

          <div className="secure-docs-ocr-form">
            <h4>OCR</h4>
            {selectedType !== "rib" &&
          <>
                <div className="secure-docs-ocr-field">
                  <label>{t("secureDocuments.ocrName")}</label>
                  <input type="text" value={ocrName} onChange={(e) => setOcrName(e.target.value)} placeholder="—" />
                </div>
                <div className="secure-docs-ocr-field">
                  <label>{t("secureDocuments.ocrExpiry")}</label>
                  <input type="text" value={ocrExpiry} onChange={(e) => setOcrExpiry(e.target.value)} placeholder="DD/MM/YYYY" />
                </div>
              </>
          }
          </div>

          <div className="secure-docs-badge" style={{ marginTop: 8 }}>
            <Shield size={12} />
            <span>AES-256 · XChaCha20-Poly1305 · 4 fragments</span>
          </div>

          <button
          className="secure-docs-save-btn"
          onClick={handleSave}
          disabled={saving}>
          
            {saving ? t("secureDocuments.encrypting") : t("secureDocuments.addDocument")}
          </button>
        </div>
      }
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