import { useState, useRef } from "react";
import { Link2, FileText, Paperclip, Shield, Clock, Eye, Copy, Check, Lock, AlertTriangle, Sparkles, Upload, MessageSquare, ArrowLeft, KeyRound } from "lucide-react";
import { createSecureShare } from "@vaultkeepr/core";
import { useLocale } from "../context/LocaleContext";
import { copyWithAutoClear } from "../lib/secureClipboard";

const API_BASE = "https://app.vaultkeepr.xyz";
const SHARE_BASE = "https://secret.vaultkeepr.xyz";
const MAX_FILE_BYTES = 50 * 1024 * 1024;

type Tab = "link" | "note" | "file";
type TTL = "1h" | "24h" | "7d";
type MaxViews = 0 | 1 | 5 | 10;

const S = {
  panel: { flex: 1, display: "flex", flexDirection: "column" as const, minHeight: 0, overflow: "hidden" } as React.CSSProperties,
  header: {
    display: "flex", alignItems: "center", gap: 10,
    padding: "14px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)",
    background: "var(--vk-surface)", backdropFilter: "blur(20px)", flexShrink: 0
  } as React.CSSProperties,
  content: { flex: 1, overflowY: "auto" as const, padding: "16px", display: "flex", flexDirection: "column" as const, gap: 14 } as React.CSSProperties,
  label: { fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" as const, color: "var(--vk-text-muted)", marginBottom: 6, display: "flex", alignItems: "center", gap: 5 } as React.CSSProperties,
  input: { width: "100%", background: "var(--vk-input-bg)", border: "1px solid var(--vk-border)", borderRadius: 10, color: "var(--vk-text)", fontSize: 13, padding: "10px 12px", fontFamily: "inherit", outline: "none", boxSizing: "border-box" as const } as React.CSSProperties,
  footer: { padding: "12px 16px", borderTop: "1px solid var(--vk-border)", background: "var(--vk-surface)", backdropFilter: "blur(12px)", flexShrink: 0 } as React.CSSProperties
};

function SegCtrl<T extends string | number>({ options, value, onChange }: {options: {value: T;label: string;}[];value: T;onChange: (v: T) => void;}) {
  return (
    <div style={{ display: "flex", background: "var(--vk-input-bg)", borderRadius: 10, padding: 3, border: "1px solid var(--vk-border)" }}>
      {options.map((o) => {
        const a = o.value === value;
        return (
          <button key={String(o.value)} type="button" onClick={() => onChange(o.value)} style={{ flex: 1, padding: "7px 4px", border: "none", borderRadius: 7, cursor: "pointer", background: a ? "var(--vk-accent-soft)" : "transparent", color: a ? "var(--vk-accent)" : "var(--vk-text-muted)", fontWeight: a ? 700 : 500, fontSize: 12, transition: "all 0.15s" }}>
            {o.label}
          </button>);

      })}
    </div>);

}

interface Props {onBack: () => void;}

export function QuickSharePanel({ onBack }: Props) {
  const { t } = useLocale();
  const [tab, setTab] = useState<Tab>("link");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileTooLarge, setFileTooLarge] = useState(false);
  const [ttl, setTtl] = useState<TTL>("24h");
  const [maxViews, setMaxViews] = useState<MaxViews>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{url: string;pin: string;} | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pickFile = (f: File) => {
    if (f.size > MAX_FILE_BYTES) {setFileTooLarge(true);return;}
    setFileTooLarge(false);setFile(f);
  };

  const handleCreate = async () => {
    try {
      setLoading(true);setError(null);
      let payload: Parameters<typeof createSecureShare>[0];
      if (tab === "link") {
        if (!linkUrl.trim()) {setError(t("share.linkRequired") || "URL requise.");return;}
        payload = { type: "link", linkUrl: linkUrl.trim(), linkTitle: linkTitle.trim() || undefined, message: message.trim() || undefined };
      } else if (tab === "note") {
        if (!noteContent.trim()) {setError(t("share.noteRequired") || "Note vide.");return;}
        payload = { type: "note", noteTitle: noteTitle.trim() || undefined, noteContent: noteContent.trim(), message: message.trim() || undefined };
      } else {
        if (!file) {setError(t("share.fileRequired") || "Sélectionnez un fichier.");return;}
        const buf = await file.arrayBuffer();
        const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
        payload = { type: "file", fileName: file.name, fileMimeType: file.type, fileData: b64, fileSize: file.size, message: message.trim() || undefined };
      }
      const res = createSecureShare(payload);
      const expiresAt = Date.now() + (ttl === "1h" ? 3_600_000 : ttl === "24h" ? 86_400_000 : 7 * 86_400_000);
      const resp = await fetch(`${API_BASE}/api/share`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: res.shareId, blob: res.encryptedBlob, expiresAt, maxViews, pinHash: res.apiPinHash })
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || t("common.error"));
      setResult({ url: `${SHARE_BASE}/share/${res.shareId}#${res.privateKeyHex}`, pin: res.pin });
    } catch (e: any) {setError(e.message || t("common.error"));} finally
    {setLoading(false);}
  };

  const copyUrl = () => {if (!result) return;copyWithAutoClear(result.url);setCopiedLink(true);setTimeout(() => setCopiedLink(false), 2000);};
  const copyPin = () => {if (!result) return;copyWithAutoClear(result.pin);setCopiedPin(true);setTimeout(() => setCopiedPin(false), 2000);};

  const TAB_OPTS: {value: Tab;label: string;icon: React.ReactNode;}[] = [
  { value: "link", label: t("share.typeLink") || "Lien", icon: <Link2 size={12} /> },
  { value: "note", label: t("share.typeNote") || "Note", icon: <FileText size={12} /> },
  { value: "file", label: t("share.typeFile") || "Fichier", icon: <Paperclip size={12} /> }];


  return (
    <div style={S.panel}>
      {}
      <div style={S.header}>
        <button type="button" onClick={onBack} style={{ width: 30, height: 30, borderRadius: 8, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.04)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,0.5)", flexShrink: 0 }}>
          <ArrowLeft size={14} />
        </button>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: "var(--vk-text)", display: "flex", alignItems: "center", gap: 6 }}>
            <Lock size={13} color="var(--vk-accent)" /> {t("share.quickShareTitle") || "Partage Sécurisé"}
          </div>
          <div style={{ fontSize: 9, color: "rgba(229,87,87,0.6)", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
            Zero-Knowledge · Premium
          </div>
        </div>
      </div>

      {result ? (

      <div style={{ ...S.content }}>
          <div style={{ background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.22)", borderRadius: 12, padding: "12px 14px", display: "flex", alignItems: "center", gap: 10 }}>
            <Sparkles size={16} color="#10b981" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#10b981" }}>{t("share.successTitle") || "Partage créé !"}</div>
              <div style={{ fontSize: 11, color: "rgba(16,185,129,0.55)" }}>{t("share.decryptedZkSub") || "Chiffré · Zero-Knowledge"}</div>
            </div>
          </div>
          {}
          <div>
            <div style={S.label}><Link2 size={10} /> {t("share.linkReady") || "Lien de partage"}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--vk-input-bg)", border: "1px solid var(--vk-border)", borderRadius: 10, padding: "8px 10px" }}>
              <span style={{ flex: 1, fontSize: 10, fontFamily: "monospace", color: "var(--vk-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{result.url}</span>
              <button type="button" onClick={copyUrl} style={{ width: 28, height: 28, borderRadius: 7, border: "1px solid var(--vk-border)", background: copiedLink ? "rgba(16,185,129,0.1)" : "var(--vk-input-bg)", color: copiedLink ? "#10b981" : "var(--vk-text-muted)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {copiedLink ? <Check size={12} /> : <Copy size={12} />}
              </button>
            </div>
          </div>
          <div style={{ background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: 12, padding: "14px", textAlign: "center" }}>
            <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase" as const, color: "rgba(245,158,11,0.6)", marginBottom: 10, display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}><KeyRound size={11} /> {t("share.pinLabel") || "PIN"}</div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <div style={{ display: "flex", gap: 5 }}>
                {result.pin.split("").map((d, i) =>
              <div key={i} style={{ width: 30, height: 38, borderRadius: 8, background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.28)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, fontWeight: 800, fontFamily: "monospace", color: "#f59e0b" }}>{d}</div>
              )}
              </div>
              <button type="button" onClick={copyPin} style={{ width: 28, height: 28, borderRadius: 7, border: "1px solid rgba(245,158,11,0.25)", background: "rgba(245,158,11,0.08)", color: copiedPin ? "#10b981" : "#f59e0b", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {copiedPin ? <Check size={12} /> : <Copy size={12} />}
              </button>
            </div>
            <div style={{ fontSize: 10, color: "rgba(245,158,11,0.4)", marginTop: 8 }}>{t("share.pinChannelHint") || "Envoie PIN et lien séparément"}</div>
          </div>
          <div style={{ fontSize: 10, color: "rgba(255,255,255,0.25)", display: "flex", alignItems: "center", gap: 5 }}>
            <Shield size={10} color="#e55757" />{t("share.zkHint") || "Le serveur ne voit qu'un blob chiffré"}
          </div>
        </div>) : (


      <div style={S.content}>
          {}
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 10px", background: "rgba(229,87,87,0.05)", border: "1px solid rgba(229,87,87,0.13)", borderRadius: 10, fontSize: 11, color: "var(--vk-text-muted)" }}>
            <Shield size={11} color="var(--vk-accent)" />{t("share.zkBadge") || "Chiffré · PIN · Zero-Knowledge"}
          </div>

          {}
          <div>
            <div style={S.label}>Type</div>
            <div style={{ display: "flex", gap: 6 }}>
              {TAB_OPTS.map((o) =>
            <button key={o.value} onClick={() => setTab(o.value)} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 5, padding: "8px 4px", border: "none", borderRadius: 10, cursor: "pointer", background: tab === o.value ? "rgba(229,87,87,0.15)" : "rgba(255,255,255,0.03)", outline: tab === o.value ? "1.5px solid rgba(229,87,87,0.4)" : "1px solid rgba(255,255,255,0.07)", color: tab === o.value ? "#e55757" : "rgba(255,255,255,0.4)", fontSize: 12, fontWeight: tab === o.value ? 700 : 500, transition: "all 0.15s" }}>
                  {o.icon}{o.label}
                </button>
            )}
            </div>
          </div>

          {}
          {tab === "link" &&
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://" style={S.input} type="url" autoFocus />
              <input value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} placeholder={t("share.linkTitlePlaceholder") || "Titre (optionnel)"} style={S.input} />
            </div>
        }
          {tab === "note" &&
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder={t("share.noteTitlePlaceholder") || "Titre (optionnel)"} style={S.input} />
              <textarea value={noteContent} onChange={(e) => setNoteContent(e.target.value)} placeholder={t("share.noteContentPlaceholder") || "Contenu…"} rows={4} style={{ ...S.input, resize: "none" as const }} />
            </div>
        }
          {tab === "file" &&
        <div>
              <input ref={fileRef} type="file" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && pickFile(e.target.files[0])} />
              <div onClick={() => fileRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => {e.preventDefault();e.dataTransfer.files[0] && pickFile(e.dataTransfer.files[0]);}}
          style={{ border: `2px dashed ${file ? "rgba(229,87,87,0.4)" : "rgba(255,255,255,0.1)"}`, borderRadius: 12, padding: "20px 12px", textAlign: "center", cursor: "pointer", background: file ? "rgba(229,87,87,0.04)" : "rgba(255,255,255,0.02)" }}>
                <Upload size={20} color={file ? "#e55757" : "rgba(255,255,255,0.25)"} style={{ margin: "0 auto 8px" }} />
                {file ?
            <div style={{ fontSize: 12, color: "#e55757", fontWeight: 600 }}>{file.name} <span style={{ color: "rgba(255,255,255,0.35)", fontWeight: 400 }}>({(file.size / 1024 / 1024).toFixed(1)} Mo)</span></div> :
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{t("share.fileDropHint") || "Glisser ou cliquer — 50 Mo max"}</div>
            }
              </div>
              {fileTooLarge && <div style={{ fontSize: 11, color: "#ef4444", marginTop: 4 }}>Fichier trop volumineux (max 50 Mo)</div>}
            </div>
        }

          {}
          <div>
            <div style={S.label}><MessageSquare size={10} />{t("share.messageLabel") || "Message (optionnel)"}</div>
            <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, 300))} placeholder={t("share.messagePlaceholder") || "Visible après déchiffrement…"} rows={2} style={{ ...S.input, resize: "none" as const }} />
            <div style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", textAlign: "right" as const, marginTop: 2 }}>{message.length}/300</div>
          </div>

          {}
          <div>
            <div style={S.label}><Clock size={10} />{t("share.expiration") || "Expiration"}</div>
            <SegCtrl options={[{ value: "1h" as TTL, label: "1h" }, { value: "24h" as TTL, label: "24h" }, { value: "7d" as TTL, label: "7j" }]} value={ttl} onChange={setTtl} />
          </div>

          {}
          <div>
            <div style={S.label}><Eye size={10} />{t("share.maxViewsLabel") || "Vues max"}</div>
            <SegCtrl options={[{ value: 0 as MaxViews, label: "∞" }, { value: 1 as MaxViews, label: "1" }, { value: 5 as MaxViews, label: "5" }, { value: 10 as MaxViews, label: "10" }]} value={maxViews} onChange={setMaxViews} />
          </div>

          {error &&
        <div style={{ padding: "9px 11px", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.22)", borderRadius: 9, color: "#ef4444", fontSize: 12, display: "flex", gap: 7, alignItems: "flex-start" }}>
              <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />{error}
            </div>
        }
        </div>)
      }

      {}
      {!result &&
      <div style={S.footer}>
          <button type="button" onClick={handleCreate} disabled={loading || fileTooLarge} style={{ width: "100%", padding: "12px", borderRadius: 12, border: "none", cursor: loading ? "not-allowed" : "pointer", background: "var(--vk-accent)", color: "#fff", fontSize: 14, fontWeight: 700, opacity: loading ? 0.7 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 7,  }}>
            {loading ? <><span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />{t("share.receiveDecrypting") || "Génération…"}</> : <><Lock size={14} />{t("share.generate") || "Générer le lien"}</>}
          </button>
        </div>
      }
      {result &&
      <div style={S.footer}>
          <button type="button" onClick={() => {setResult(null);setLinkUrl("");setNoteContent("");setFile(null);setMessage("");}} style={{ width: "100%", padding: "12px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.5)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
            {t("share.createAnother") || "Nouveau partage"}
          </button>
        </div>
      }
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>);

}