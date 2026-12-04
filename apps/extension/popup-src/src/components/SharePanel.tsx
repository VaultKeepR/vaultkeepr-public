import { useState } from "react";
import {
  Copy,
  Check,
  ArrowLeft,
  Share2,
  Clock,
  Eye,
  Shield,
  AlertTriangle,
  Lock,
  Sparkles,
  MessageSquare,
  KeyRound } from
"lucide-react";
import { VaultEntry, createSecureShare } from "@vaultkeepr/core";
import { useLocale } from "../context/LocaleContext";

type SharePanelProps = {
  entry: VaultEntry;
  onBack: () => void;
};

const API_BASE = "https://app.vaultkeepr.xyz";
const SHARE_BASE = "https://secret.vaultkeepr.xyz";

type TTL = "1h" | "24h" | "7d";
type MaxViews = 0 | 1 | 5 | 10;
type ShareType = "vault" | "link" | "note";


const S = {
  panel: {
    flex: 1,
    display: "flex",
    flexDirection: "column" as const,
    minHeight: 0,
    overflow: "hidden"
  } as React.CSSProperties,
  header: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "14px 16px",
    borderBottom: "1px solid var(--vk-border)",
    background: "var(--vk-surface)",
    backdropFilter: "blur(20px)",
    flexShrink: 0
  } as React.CSSProperties,
  headerTitle: {
    flex: 1,
    fontWeight: 700,
    fontSize: 15,
    color: "var(--vk-text)",
    letterSpacing: "-0.01em",
    display: "flex",
    alignItems: "center",
    gap: 8
  } as React.CSSProperties,
  content: {
    flex: 1,
    overflowY: "auto" as const,
    padding: "20px 16px 0",
    display: "flex",
    flexDirection: "column" as const,
    gap: 18
  } as React.CSSProperties,
  sectionLabel: {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase" as const,
    color: "var(--vk-text-muted)",
    marginBottom: 8,
    display: "flex",
    alignItems: "center",
    gap: 6
  } as React.CSSProperties,
  segmented: {
    display: "flex",
    background: "var(--vk-input-bg)",
    borderRadius: 12,
    padding: 3,
    border: "1px solid var(--vk-border)",
    boxShadow: "none"
  } as React.CSSProperties,
  footer: {
    padding: "14px 16px 16px",
    borderTop: "1px solid var(--vk-border)",
    background: "var(--vk-surface)",
    backdropFilter: "blur(12px)",
    flexShrink: 0
  } as React.CSSProperties
};


function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange




}: {options: {value: T;label: string;sublabel?: string;}[];value: T;onChange: (v: T) => void;}) {
  return (
    <div style={S.segmented}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            style={{
              flex: 1,
              padding: opt.sublabel ? "7px 4px 5px" : "9px 4px",
              border: "none",
              borderRadius: 9,
              background: active ?
              "var(--vk-accent-soft)" :
              "transparent",
              color: active ? "var(--vk-accent)" : "var(--vk-text-muted)",
              fontWeight: active ? 700 : 500,
              fontSize: 13,
              cursor: "pointer",
              transition: "all 0.2s cubic-bezier(0.34,1.56,0.64,1)",
              boxShadow: active ?
              "0 2px 8px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" :
              "none",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 1,
              lineHeight: 1.2,
              outline: "none"
            }}>
            
            <span style={{ fontSize: 13 }}>{opt.label}</span>
            {opt.sublabel &&
            <span
              style={{
                fontSize: 9,
                opacity: active ? 0.75 : 0.4,
                letterSpacing: "0.04em",
                fontWeight: 500
              }}>
              
                {opt.sublabel}
              </span>
            }
          </button>);

      })}
    </div>);

}


function Toggle({
  checked,
  onChange,
  label




}: {checked: boolean;onChange: (v: boolean) => void;label: string;}) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        cursor: "pointer",
        padding: "12px 14px",
        background: "rgba(255,255,255,0.02)",
        border: "1px solid rgba(255,255,255,0.06)",
        borderRadius: 12
      }}>
      
      <span style={{ fontSize: 13, color: "var(--vk-text)", fontWeight: 500 }}>
        {label}
      </span>
      <div
        style={{
          width: 38,
          height: 22,
          borderRadius: 11,
          background: checked ?
          "var(--vk-accent)" :
          "rgba(255,255,255,0.1)",
          border: checked ?
          "1px solid rgba(229,87,87,0.5)" :
          "1px solid rgba(255,255,255,0.08)",
          position: "relative",
          transition: "all 0.22s var(--vk-ease)",
          flexShrink: 0,
          boxShadow: checked ? "0 0 12px rgba(229,87,87,0.3)" : "none"
        }}>
        
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          style={{ position: "absolute", opacity: 0, width: 0, height: 0 }} />
        
        <div
          style={{
            position: "absolute",
            top: 2,
            left: checked ? 18 : 2,
            width: 16,
            height: 16,
            borderRadius: "50%",
            background: "#fff",
            boxShadow: "0 1px 4px rgba(0,0,0,0.4)",
            transition: "left 0.22s cubic-bezier(0.34,1.56,0.64,1)"
          }} />
        
      </div>
    </label>);

}


function PinDisplay({
  pin,
  onCopy,
  copied,
  channelHint,
  pinLabelText






}: {pin: string;onCopy: () => void;copied: boolean;channelHint: string;pinLabelText: string;}) {
  return (
    <div
      style={{
        background:
        "rgba(245,158,11,0.06)",
        border: "1px solid rgba(245,158,11,0.25)",
        borderRadius: 14,
        padding: "16px 14px",
        textAlign: "center"
      }}>
      
      <div
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: "rgba(245,158,11,0.7)",
          marginBottom: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 4
        }}>
        
        <KeyRound size={12} /> {pinLabelText}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10
        }}>
        
        <div style={{ display: "flex", gap: 6 }}>
          {pin.split("").map((digit, i) =>
          <div
            key={i}
            style={{
              width: 32,
              height: 40,
              borderRadius: 8,
              background: "rgba(245,158,11,0.12)",
              border: "1px solid rgba(245,158,11,0.3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
              fontWeight: 800,
              fontFamily: "monospace",
              color: "#f59e0b",
              boxShadow:
              "0 4px 12px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.05)"
            }}>
            
              {digit}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onCopy}
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            border: "1px solid rgba(245,158,11,0.3)",
            background: "rgba(245,158,11,0.1)",
            color: copied ? "#10b981" : "#f59e0b",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "all 0.2s",
            flexShrink: 0
          }}>
          
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>
      <div
        style={{
          fontSize: 11,
          color: "rgba(245,158,11,0.5)",
          marginTop: 10,
          lineHeight: 1.5
        }}>
        
        {channelHint}
      </div>
    </div>);

}


function UrlResult({
  url,
  onCopy,
  copied,
  linkLabel





}: {url: string;onCopy: () => void;copied: boolean;linkLabel: string;}) {
  return (
    <div
      style={{
        background: "rgba(255,255,255,0.03)",
        border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: 14,
        padding: "12px 12px 12px 14px",
        display: "flex",
        alignItems: "center",
        gap: 8
      }}>
      
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--vk-text-muted)",
            marginBottom: 4
          }}>
          
          {linkLabel}
        </div>
        <div
          style={{
            fontSize: 11,
            color: "var(--vk-text-muted)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontFamily: "monospace"
          }}>
          
          {url}
        </div>
      </div>
      <button
        type="button"
        onClick={onCopy}
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          border: copiedBorder(copied),
          background: copiedBg(copied),
          color: copied ? "#10b981" : "var(--vk-text-muted)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "all 0.2s",
          flexShrink: 0
        }}>
        
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>);

}

function copiedBorder(copied: boolean) {
  return copied ?
  "1px solid rgba(16,185,129,0.4)" :
  "1px solid rgba(255,255,255,0.1)";
}
function copiedBg(copied: boolean) {
  return copied ? "rgba(16,185,129,0.1)" : "rgba(255,255,255,0.05)";
}


export function SharePanel({ entry, onBack }: SharePanelProps) {
  const { t } = useLocale();

  const TTL_OPTIONS: {value: TTL;label: string;sublabel: string;}[] = [
  { value: "1h", label: t("share.ttl1h"), sublabel: t("share.ttlEphemeral") },
  {
    value: "24h",
    label: t("share.ttl24h"),
    sublabel: t("share.ttlStandard")
  },
  { value: "7d", label: t("share.ttl7d"), sublabel: t("share.ttlLongTerm") }];

  const VIEWS_OPTIONS: {value: MaxViews;label: string;}[] = [
  { value: 0, label: t("share.unlimited") },
  { value: 1, label: "1" },
  { value: 5, label: "5" },
  { value: 10, label: "10" }];


  const [ttl, setTtl] = useState<TTL>("24h");
  const [maxViews, setMaxViews] = useState<MaxViews>(0);
  const [includeTotp, setIncludeTotp] = useState(false);
  const [message, setMessage] = useState("");


  const [standaloneType] = useState<ShareType>("vault");
  const [standaloneLink] = useState("");
  const [standaloneNote] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareResult, setShareResult] = useState<{
    url: string;
    pin: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);

  const canShare =
  entry.folder === "identifiants" ||
  entry.folder === "notes" ||
  entry.folder === "cartes";
  const hasTotp = !!entry.totpSecret;

  const handleCreateShare = async () => {
    try {
      setLoading(true);
      setError(null);

      let payload: Parameters<typeof createSecureShare>[0];

      if (standaloneType === "link") {
        if (!standaloneLink) {
          setError("URL requise.");
          setLoading(false);
          return;
        }
        payload = {
          type: "link",
          linkUrl: standaloneLink,
          message: message || undefined
        };
      } else if (standaloneType === "note") {
        if (!standaloneNote) {
          setError("Note vide.");
          setLoading(false);
          return;
        }
        payload = {
          type: "note",
          noteContent: standaloneNote,
          message: message || undefined
        };
      } else {
        const type = entry.folder === "notes" ? "note" : "credentials";
        payload = {
          type,
          ...(type === "credentials" ?
          {
            username: entry.username,
            password: entry.password,
            url: entry.url,
            totpSecret: includeTotp ? entry.totpSecret : undefined
          } :
          { noteTitle: entry.url, noteContent: entry.notes }),
          message: message || undefined
        };
      }

      const result = createSecureShare(payload);
      const expiresAt =
      Date.now() + (
      ttl === "1h" ?
      3_600_000 :
      ttl === "24h" ?
      86_400_000 :
      7 * 86_400_000);

      const res = await fetch(`${API_BASE}/api/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: result.shareId,
          blob: result.encryptedBlob,
          expiresAt,
          maxViews,
          pinHash: result.apiPinHash
        })
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t("common.error"));
      }

      const shareUrl = `${SHARE_BASE}/share/${result.shareId}#${result.privateKeyHex}`;
      setShareResult({ url: shareUrl, pin: result.pin });
    } catch (err: any) {
      setError(err.message || t("common.error"));
    } finally {
      setLoading(false);
    }
  };

  const copyUrl = () => {
    if (!shareResult) return;
    navigator.clipboard.writeText(shareResult.url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const copyPin = () => {
    if (!shareResult) return;
    navigator.clipboard.writeText(shareResult.pin);
    setCopiedPin(true);
    setTimeout(() => setCopiedPin(false), 2000);
  };

  return (
    <div style={S.panel}>
      <div style={S.header}>
        <button
          type="button"
          className="btn-icon"
          onClick={onBack}
          title={t("common.back")}
          style={{ width: 32, height: 32, flexShrink: 0 }}>
          
          <ArrowLeft size={16} />
        </button>
        <div style={S.headerTitle}>
          <Share2
            size={15}
            color="var(--vk-accent)"
            style={{ flexShrink: 0 }} />
          
          {t("share.createTitle")}
        </div>
      </div>

      <div style={S.content}>
        {!canShare ?
        <div
          style={{
            padding: "18px 16px",
            background: "rgba(239,68,68,0.08)",
            border: "1px solid rgba(239,68,68,0.25)",
            borderRadius: 14,
            color: "#ef4444",
            fontSize: 13,
            display: "flex",
            gap: 10,
            alignItems: "flex-start"
          }}>
          
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            {t("share.unsupportedType")}
          </div> :
        shareResult ?
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {}
            <div
            style={{
              background:
              "rgba(16,185,129,0.07)",
              border: "1px solid rgba(16,185,129,0.25)",
              borderRadius: 14,
              padding: "12px 14px",
              display: "flex",
              alignItems: "center",
              gap: 10
            }}>
            
              <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: "rgba(16,185,129,0.15)",
                border: "1px solid rgba(16,185,129,0.3)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0
              }}>
              
                <Sparkles size={14} color="#10b981" />
              </div>
              <div>
                <div
                style={{ fontSize: 13, fontWeight: 600, color: "#10b981" }}>
                
                  {t("share.successTitle")}
                </div>
                <div
                style={{
                  fontSize: 11,
                  color: "rgba(16,185,129,0.6)",
                  marginTop: 1
                }}>
                
                  {t("share.successSub")}
                </div>
              </div>
            </div>

            <UrlResult
            url={shareResult.url}
            onCopy={copyUrl}
            copied={copiedLink}
            linkLabel={t("share.linkReady")} />
          
            <PinDisplay
            pin={shareResult.pin}
            onCopy={copyPin}
            copied={copiedPin}
            channelHint={t("share.pinChannelHint")}
            pinLabelText={t("share.pinLabel")} />
          

            <div
            style={{
              padding: "10px 12px",
              background: "rgba(255,255,255,0.02)",
              border: "1px solid rgba(255,255,255,0.05)",
              borderRadius: 10,
              fontSize: 11,
              color: "var(--vk-text-muted)",
              display: "flex",
              gap: 8,
              alignItems: "flex-start"
            }}>
            
              <Lock
              size={12}
              style={{
                flexShrink: 0,
                marginTop: 1,
                color: "var(--vk-accent)"
              }} />
            
              {t("share.zkHint")}
            </div>
          </div> :

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div
            style={{
              padding: "10px 12px",
              background: "rgba(229,87,87,0.06)",
              border: "1px solid rgba(229,87,87,0.15)",
              borderRadius: 12,
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 12,
              color: "var(--vk-text-muted)"
            }}>
            
              <Shield
              size={13}
              color="var(--vk-accent)"
              style={{ flexShrink: 0 }} />
            
              {t("share.zkBadge")}
            </div>

            <div>
              <div style={S.sectionLabel}>
                <Clock size={11} />
                {t("share.expiration")}
              </div>
              <SegmentedControl
              options={TTL_OPTIONS}
              value={ttl}
              onChange={setTtl} />
            
            </div>

            <div>
              <div style={S.sectionLabel}>
                <Eye size={11} />
                {t("share.maxViewsLabel")}
              </div>
              <SegmentedControl
              options={VIEWS_OPTIONS}
              value={maxViews}
              onChange={setMaxViews} />
            
            </div>

            {hasTotp &&
          <Toggle
            checked={includeTotp}
            onChange={setIncludeTotp}
            label={t("share.includeTotp")} />

          }

            {}
            <div>
              <div style={S.sectionLabel}>
                <MessageSquare size={11} />
                {t("share.messageLabel")}
              </div>
              <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, 300))}
              placeholder={t("share.messagePlaceholder")}
              rows={2}
              style={{
                width: "100%",
                background: "rgba(0,0,0,0.3)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 12,
                color: "var(--vk-text)",
                fontSize: 13,
                padding: "10px 12px",
                resize: "none",
                fontFamily: "inherit",
                outline: "none",
                boxSizing: "border-box" as const,
                lineHeight: 1.5
              }} />
            
              <div
              style={{
                fontSize: 10,
                color: "var(--vk-text-muted)",
                textAlign: "right" as const,
                marginTop: 4
              }}>
              
                {message.length}/300
              </div>
            </div>

            {error &&
          <div
            style={{
              padding: "10px 12px",
              background: "rgba(239,68,68,0.08)",
              border: "1px solid rgba(239,68,68,0.25)",
              borderRadius: 10,
              color: "#ef4444",
              fontSize: 12,
              display: "flex",
              gap: 8,
              alignItems: "flex-start"
            }}>
            
                <AlertTriangle
              size={14}
              style={{ flexShrink: 0, marginTop: 1 }} />
            
                {error}
              </div>
          }
          </div>
        }
      </div>

      {!shareResult && canShare &&
      <div style={S.footer}>
          <button
          type="button"
          className="btn-fill"
          onClick={handleCreateShare}
          disabled={loading}
          style={{ width: "100%", opacity: loading ? 0.7 : 1 }}>
          
            {loading ?
          <>
                <span
              style={{
                display: "inline-block",
                width: 14,
                height: 14,
                border: "2px solid rgba(255,255,255,0.3)",
                borderTopColor: "#fff",
                borderRadius: "50%",
                animation: "spin 0.7s linear infinite"
              }} />
            
                {t("share.generating")}
              </> :

          <>
                <Share2 size={15} />
                {t("share.createTitle")}
              </>
          }
          </button>
        </div>
      }

      {shareResult &&
      <div style={S.footer}>
          <button
          type="button"
          onClick={onBack}
          style={{
            width: "100%",
            padding: "12px",
            borderRadius: 14,
            border: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.05)",
            color: "var(--vk-text-muted)",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer"
          }}>
          
            {t("common.close")}
          </button>
        </div>
      }

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>);

}