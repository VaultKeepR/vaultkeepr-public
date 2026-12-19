import { useState, useEffect, useRef, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  generatePairKeypair,
  derivePairSecret,
  decryptFromPair,
  parsePairPayload,
  buildPairUri,
  type PairKeypair,
  type PairPayload } from
"@vaultkeepr/core";
import { useLocale } from "../context/LocaleContext";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { toast } from "sonner";
import { Smartphone, Check, Loader2, X } from "lucide-react";


const API_BASE = "https://app.vaultkeepr.xyz";

async function createPairSession(publicKeyHex: string, deviceName: string) {
  const res = await fetch(`${API_BASE}/api/pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ publicKeyHex, deviceName })
  });
  if (!res.ok) throw new Error("Failed to create pair session");
  return res.json() as Promise<{sessionId: string;expiresAt: number;}>;
}

async function pollPairStatus(sessionId: string) {
  const res = await fetch(`${API_BASE}/api/pair/${sessionId}/status`);
  if (res.status === 404 || res.status === 410) return null;
  if (!res.ok) throw new Error("Poll failed");
  return res.json() as Promise<{
    completed: boolean;
    expiresAt?: number;
    sourcePublicKeyHex?: string;
    encryptedPayload?: string;
  }>;
}

interface PairQrCodeProps {
  onClose: () => void;
  onVaultReceived?: (payload: PairPayload) => void;
}

type Status = "idle" | "waiting" | "received" | "error" | "expired";

export function PairQrCode({ onClose, onVaultReceived }: PairQrCodeProps) {
  const { t } = useLocale();

  const [status, setStatus] = useState<Status>("idle");
  const [qrUri, setQrUri] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const keypairRef = useRef<PairKeypair | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const expiresAtRef = useRef<number>(0);

  const cleanup = useCallback(() => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
    pollIntervalRef.current = null;
    countdownRef.current = null;
  }, []);

  const startReceiveMode = useCallback(async () => {
    cleanup();
    setStatus("waiting");
    setError(null);
    setSecondsLeft(300);

    try {
      const keypair = generatePairKeypair();
      keypairRef.current = keypair;

      const { sessionId, expiresAt } = await createPairSession(
        keypair.publicKeyHex,
        "Chrome Extension"
      );
      expiresAtRef.current = expiresAt;

      const uri = buildPairUri(sessionId, keypair.publicKeyHex);
      setQrUri(uri);
      setSecondsLeft(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));


      countdownRef.current = setInterval(() => {
        const remaining = Math.max(0, Math.floor((expiresAtRef.current - Date.now()) / 1000));
        setSecondsLeft(remaining);
        if (remaining <= 0) {
          cleanup();
          setStatus("expired");
        }
      }, 1000);


      pollIntervalRef.current = setInterval(async () => {
        try {
          const result = await pollPairStatus(sessionId);
          if (!result) {
            cleanup();
            setStatus("expired");
            return;
          }
          if (result.completed && result.sourcePublicKeyHex && result.encryptedPayload) {
            cleanup();
            setStatus("received");

            const sharedSecret = derivePairSecret(keypair.privateKey, result.sourcePublicKeyHex);
            const json = decryptFromPair(result.encryptedPayload, sharedSecret);
            const payload = parsePairPayload(json);

            toast.success(t("pair.success"));
            if (onVaultReceived) onVaultReceived(payload);
          }
        } catch {

        }
      }, 1500);
    } catch (err: unknown) {
      console.error("[PairQrCode] start receive failed:", err);
      setStatus("error");
      setError(t("common.error"));
    }
  }, [cleanup, onVaultReceived, t]);

  useEffect(() => {
    startReceiveMode();
    return cleanup;
  }, [startReceiveMode, cleanup]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0,0,0,0.9)",
        backdropFilter: "blur(8px)"
      }}>
      
      <div
        style={{
          width: "100%",
          maxWidth: 360,
          margin: "0 12px",
          background: "var(--vk-surface, #1a1a1a)",
          borderRadius: 20,
          border: "1px solid rgba(255,255,255,0.08)",
          padding: 24,
          position: "relative"
        }}>
        
        {}
        <button
          onClick={() => {cleanup();onClose();}}
          style={{
            position: "absolute", top: 12, right: 12,
            background: "rgba(255,255,255,0.06)", border: "none",
            borderRadius: 8, padding: 6, cursor: "pointer",
            color: "var(--vk-text-muted, #999)"
          }}>
          
          <X size={16} />
        </button>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Smartphone size={18} style={{ color: "#60a5fa" }} />
            <h2 style={{ fontSize: 16, fontWeight: 700, color: "var(--vk-text, #fff)", margin: 0 }}>
              {t("pair.title") || "Device Sync"}
            </h2>
          </div>

            {status === "waiting" && qrUri &&
          <>
              <div
              style={{
                background: "#fff",
                borderRadius: 14,
                padding: 12,
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}>
              
                <QRCodeSVG value={qrUri} size={200} level="M" />
              </div>

              <p style={{
              fontSize: 12, color: "var(--vk-text-muted, #999)",
              textAlign: "center", margin: 0, lineHeight: 1.5
            }}>
                {t("pair.scanInstructions")}
              </p>

              <button
                type="button"
                data-testid="pair-copy-uri"
                onClick={async () => {
                  if (!qrUri) return;
                  try {
                    await copyWithAutoClear(qrUri);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch (e) {
                    console.error("[PairQrCode] copy failed:", e);
                    setCopied(false);
                    toast.error(t("pair.copyFailed"));
                  }
                }}
                style={{
                  padding: "8px 16px", borderRadius: 8,
                  background: "rgba(59,130,246,0.15)", border: "1px solid rgba(59,130,246,0.3)",
                  color: "#60a5fa", fontWeight: 600, fontSize: 12, cursor: "pointer"
                }}>
                {copied ? t("pair.codeCopied") : t("locked.copyUri")}
              </button>

              <div style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "6px 14px", borderRadius: 8,
              background: secondsLeft < 60 ? "rgba(239,68,68,0.1)" : "rgba(255,255,255,0.04)",
              border: `1px solid ${secondsLeft < 60 ? "rgba(239,68,68,0.2)" : "rgba(255,255,255,0.06)"}`
            }}>
                <Loader2 size={12} style={{ color: "#60a5fa", animation: "spin 2s linear infinite" }} />
                <span style={{ fontSize: 11, color: "var(--vk-text-muted, #999)" }}>
                  {t("pair.waitingForDevice") || "En attente..."}
                </span>
                <span style={{
                fontSize: 12, fontWeight: 700, fontFamily: "monospace",
                color: secondsLeft < 60 ? "#ef4444" : "var(--vk-text, #fff)"
              }}>
                  {formatTime(secondsLeft)}
                </span>
              </div>
            </>
          }

          {status === "received" &&
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "16px 0" }}>
              <div style={{
              width: 52, height: 52, borderRadius: "50%",
              background: "rgba(16,185,129,0.15)",
              display: "flex", alignItems: "center", justifyContent: "center"
            }}>
                <Check size={26} style={{ color: "#34d399" }} />
              </div>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#34d399", margin: 0 }}>
                {t("pair.success")}
              </p>
            </div>
          }

          {status === "expired" &&
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "16px 0" }}>
              <p style={{ fontSize: 13, color: "var(--vk-text-muted, #999)", textAlign: "center", margin: 0 }}>
                {t("pair.expired")}
              </p>
              <button
              onClick={startReceiveMode}
              style={{
                padding: "8px 20px", borderRadius: 8,
                background: "rgba(59,130,246,0.15)", border: "1px solid rgba(59,130,246,0.3)",
                color: "#60a5fa", fontWeight: 600, fontSize: 12, cursor: "pointer"
              }}>
              
                {t("pair.retry") || "Nouveau QR"}
              </button>
            </div>
          }

          {status === "error" &&
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "12px 0" }}>
              <p style={{ fontSize: 12, color: "#ef4444", textAlign: "center", margin: 0 }}>
                {error || t("common.error")}
              </p>
              <button
              onClick={startReceiveMode}
              style={{
                padding: "6px 16px", borderRadius: 8,
                background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)",
                color: "#ef4444", fontWeight: 600, fontSize: 12, cursor: "pointer"
              }}>
              
                {t("common.retry")}
              </button>
            </div>
          }
        </div>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>);

}