import { useState, useEffect, useRef, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  generatePairKeypair,
  buildPairSendUri,
  buildPairPayload,
  type PairKeypair } from
"@vaultkeepr/core";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { usePremium } from "../hooks/usePremium";
import { getPremiumSyncPayload } from "../lib/premium";
import { getCachedPassword } from "../lib/getCachedPassword";
import {
  buildPairSendVault,
  resolvePairSendPassword,
  pairAuthType } from
"../lib/pairSendPayload";
import { decryptPasswordFromPrf } from "../../../lib/prf-password-crypto.js";
import { toast } from "sonner";
import { Check, Copy, Loader2, X, Send } from "lucide-react";

import { logger } from "@vaultkeepr/logger";

let cachedPairApiBase: string | null = null;

async function getPairApiBase(): Promise<string> {
  if (cachedPairApiBase) return cachedPairApiBase;
  try {
    const res = await fetch(chrome.runtime.getURL("config.json"));
    const cfg = (await res.json()) as { vaultAppUrl?: string };
    if (typeof cfg.vaultAppUrl === "string" && cfg.vaultAppUrl) {
      cachedPairApiBase = cfg.vaultAppUrl.replace(/\/$/, "");
    }
  } catch {}
  if (!cachedPairApiBase) cachedPairApiBase = "https://app.vaultkeepr.xyz";
  return cachedPairApiBase;
}

async function reEvaluatePrfKey(): Promise<string | null> {
  const prfData = await new Promise<Array<{credentialId: string;}>>(
    (resolve) => {
      chrome.storage.local.get("vaultKeeperPrfCredentials", (data) => {
        resolve(
          Array.isArray(data?.vaultKeeperPrfCredentials) ?
          data.vaultKeeperPrfCredentials :
          []
        );
      });
    }
  );
  if (!prfData.length) return null;

  const allowCredentials = prfData.map((cred) => {
    const b64 = cred.credentialId.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - b64.length % 4) % 4);
    const binary = atob(padded);
    const rawId = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) rawId[i] = binary.charCodeAt(i);
    return {
      id: rawId.buffer,
      type: "public-key" as const,
      transports: ["internal" as const]
    };
  });

  const prfSalt = new Uint8Array(32);
  prfSalt.set(new TextEncoder().encode("VaultKeepR-PRF-Bootstrap").slice(0, 32));

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials,
      userVerification: "required",
      timeout: 60000,
      extensions: { prf: { eval: { first: prfSalt } } }
    }
  })) as PublicKeyCredential | null;
  if (!assertion) return null;

  const prfResults = assertion.getClientExtensionResults()?.prf;
  if (!prfResults?.results?.first) return null;
  return Array.from(new Uint8Array(prfResults.results.first as ArrayBuffer)).
  map((b) => b.toString(16).padStart(2, "0")).
  join("");
}

async function createSendSession(publicKeyHex: string, deviceName: string) {
  const base = await getPairApiBase();
  const res = await fetch(`${base}/api/pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ publicKeyHex, deviceName, mode: "send" })
  });
  if (!res.ok) throw new Error("Failed to create send session");
  return res.json() as Promise<{sessionId: string;expiresAt: number;}>;
}

async function pollSendStatus(sessionId: string) {
  const base = await getPairApiBase();
  const res = await fetch(`${base}/api/pair/${sessionId}/status`);
  if (res.status === 404 || res.status === 410) return null;
  if (!res.ok) throw new Error("Poll failed");
  return res.json() as Promise<{
    completed: boolean;
    expiresAt?: number;
    receiverPublicKeyHex?: string | null;
  }>;
}

interface PairSendQrCodeProps {
  onClose: () => void;
}

type Status = "idle" | "waiting" | "encrypting" | "sent" | "error" | "expired";

export function PairSendQrCode({ onClose }: PairSendQrCodeProps) {
  const { t, locale } = useLocale();
  const { entries, address, customFolders } = useVault();
  const { licenseKey } = usePremium(address ?? undefined);

  const [status, setStatus] = useState<Status>("idle");
  const [qrUri, setQrUri] = useState<string | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [error, setError] = useState<string | null>(null);

  const keypairRef = useRef<PairKeypair | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const expiresAtRef = useRef<number>(0);
  const sentRef = useRef(false);

  const cleanup = useCallback(() => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
    if (statusListenerRef.current) {
      chrome.runtime.onMessage.removeListener(statusListenerRef.current);
      statusListenerRef.current = null;
    }
    pollIntervalRef.current = null;
    countdownRef.current = null;
  }, []);

  const statusListenerRef = useRef<((message: unknown) => void) | null>(null);

  const masterPasswordRef = useRef<string>("");

  const startSendMode = useCallback(async () => {
    cleanup();
    sentRef.current = false;
    setStatus("waiting");
    setError(null);
    setSecondsLeft(300);

    if (!entries || entries.length === 0) {
      setStatus("error");
      setError("No vault entries to send");
      return;
    }


    try {

      const pwd = await getCachedPassword();
      if (pwd) {
        masterPasswordRef.current = pwd;
      }
    } catch {}
    if (!masterPasswordRef.current) {
      let storedPrfValue: string | undefined;
      try {

        const local = (await chrome.storage.local.get(
          "vaultKeeperPrfCachedPassword"
        )) as {vaultKeeperPrfCachedPassword?: string;};
        storedPrfValue = local?.vaultKeeperPrfCachedPassword;
      } catch {}
      let resolvedPassword: string | null = null;
      const resolved = resolvePairSendPassword(
        masterPasswordRef.current,
        storedPrfValue
      );
      if (resolved.status === "ok") {
        resolvedPassword = resolved.password;
      } else {
        const prfKey = await reEvaluatePrfKey();
        if (!prfKey) {
          setStatus("error");
          setError(
            locale === "fr" ?
            "Coffre déverrouillé par passkey uniquement. Impossible de ré-évaluer la passkey pour l'envoyer vers un autre appareil." :
            "Vault unlocked with passkey only. Could not re-evaluate the passkey to send it to another device."
          );
          return;
        }
        let hybridPassword: string | null = null;
        if (storedPrfValue && storedPrfValue !== prfKey) {
          try {
            hybridPassword = await decryptPasswordFromPrf(
              prfKey,
              storedPrfValue
            );
          } catch {}
        }
        resolvedPassword = hybridPassword || prfKey;
      }
      masterPasswordRef.current = resolvedPassword;
    }

    try {
      const keypair = generatePairKeypair();
      keypairRef.current = keypair;

      let documents: unknown[] = [];
      let cloudFiles: unknown[] = [];
      let cloudFolders: unknown[] = [];
      try {
        const stored = (await chrome.storage.local.get([
          "vaultKeeperSecureDocuments",
          "vaultKeeperCloudFiles",
          "vaultKeeperCloudFolders"
        ])) as Record<string, unknown>;
        if (Array.isArray(stored.vaultKeeperSecureDocuments)) {
          documents = stored.vaultKeeperSecureDocuments;
        }
        if (Array.isArray(stored.vaultKeeperCloudFiles)) {
          cloudFiles = stored.vaultKeeperCloudFiles;
        }
        if (Array.isArray(stored.vaultKeeperCloudFolders)) {
          cloudFolders = stored.vaultKeeperCloudFolders;
        }
      } catch {}

      const vault = buildPairSendVault(entries, {
        folders: customFolders,
        documents,
        cloudFiles,
        cloudFolders
      });

      let syncLicenseKey = licenseKey;
      if (!syncLicenseKey) {
        try {
          const syncData = await getPremiumSyncPayload(address ?? undefined);
          syncLicenseKey = syncData.licenseKey;
        } catch {}
      }

      let syncSecretKey: string | undefined;
      try {
        const resp = (await chrome.runtime.sendMessage({
          type: "GET_DECRYPTED_SECRET_KEY"
        })) as {ok?: boolean;secretKey?: string | null;};
        if (resp?.ok && resp.secretKey) syncSecretKey = resp.secretKey;
      } catch {}

      const authType = pairAuthType(masterPasswordRef.current);
      const payload = buildPairPayload(
        vault,
        masterPasswordRef.current,
        authType,
        address,
        syncLicenseKey ?? undefined,
        syncSecretKey
      );
      const payloadJson = JSON.stringify(payload);

      const base = await getPairApiBase();
      const { sessionId, expiresAt } = await createSendSession(
        keypair.publicKeyHex,
        "Chrome Extension"
      );
      sessionIdRef.current = sessionId;
      expiresAtRef.current = expiresAt;

      const uri = buildPairSendUri(sessionId, keypair.publicKeyHex);
      setQrUri(uri);
      setSecondsLeft(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));

      const handoff = (await chrome.runtime.sendMessage({
        type: "VK_EXEC_PAIR_SEND",
        sessionId,
        expiresAt,
        apiBase: base,
        sourcePublicKeyHex: keypair.publicKeyHex,
        privateKeyHex: Array.from(keypair.privateKey).
        map((b) => b.toString(16).padStart(2, "0")).
        join(""),
        payloadJson
      })) as {ok?: boolean;error?: string;};
      if (!handoff?.ok) {
        setStatus("error");
        setError(
          locale === "fr" ?
          "Impossible de déléguer l'envoi au service d'arrière-plan." :
          "Could not hand off the send to the background worker."
        );
        return;
      }

      countdownRef.current = setInterval(() => {
        const remaining = Math.max(
          0,
          Math.floor((expiresAtRef.current - Date.now()) / 1000)
        );
        setSecondsLeft(remaining);
        if (remaining <= 0) {
          cleanup();
          setStatus("expired");
        }
      }, 1000);


      pollIntervalRef.current = setInterval(async () => {
        if (sentRef.current) return;
        try {
          const result = await pollSendStatus(sessionId);
          if (!result) {
            cleanup();
            setStatus("expired");
            return;
          }

          if (result.completed && !sentRef.current) {
            sentRef.current = true;
            setStatus("sent");
            return;
          }
        } catch (err: any) {
          if (sentRef.current) return;
          logger.error("[PairSend] poll error:", err);
        }
      }, 1500);

      statusListenerRef.current = ((msg: {type?: string;sessionId?: string;state?: string}) => {
        if (
          msg?.type === "VK_PAIR_SEND_STATUS" &&
          msg.sessionId === sessionId &&
          !sentRef.current
        ) {
          if (msg.state === "sent") {
            sentRef.current = true;
            setStatus("sent");
            toast.success(t("pair.sendSuccess") || "Vault envoyé avec succès !");
          } else if (msg.state === "expired") {
            setStatus("expired");
          }
        }
      }) as (message: unknown) => void;
      chrome.runtime.onMessage.addListener(statusListenerRef.current);
    } catch (err: any) {
      setStatus("error");
      setError(err?.message || "Unknown error");
    }
  }, [cleanup, entries, address, t, locale, customFolders]);

  useEffect(() => {
    startSendMode();
    return cleanup;
  }, [startSendMode, cleanup]);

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
          onClick={() => {
            cleanup();
            onClose();
          }}
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            background: "rgba(255,255,255,0.06)",
            border: "none",
            borderRadius: 8,
            padding: 6,
            cursor: "pointer",
            color: "var(--vk-text-muted, #999)"
          }}>
          
          <X size={16} />
        </button>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 16
          }}>
          
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Send size={18} style={{ color: "#34d399" }} />
            <h2
              style={{
                fontSize: 16,
                fontWeight: 700,
                color: "var(--vk-text, #fff)",
                margin: 0
              }}>
              
              {t("pair.sendTitle") || "Envoyer vers mobile"}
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

              <p
              style={{
                fontSize: 12,
                color: "var(--vk-text-muted, #999)",
                textAlign: "center",
                margin: 0,
                lineHeight: 1.5
              }}>
              
                {t("pair.sendScanInstructions") ||
              "Scannez ce QR depuis VaultKeepR sur votre téléphone pour recevoir le vault"}
              </p>

              <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                width: "100%",
                padding: "8px 12px",
                borderRadius: 10,
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)"
              }}>
              
                <code
                style={{
                  flex: 1,
                  fontFamily: "monospace",
                  fontSize: 10,
                  color: "var(--vk-text-muted, #999)",
                  wordBreak: "break-all",
                  lineHeight: 1.4
                }}>
                
                  {qrUri}
                </code>
                <button
                type="button"
                title={t("pair.copyCode") || "Copier le code"}
                onClick={() => {
                  if (!qrUri) return;
                  navigator.clipboard.writeText(qrUri).then(() => {
                    setCodeCopied(true);
                    setTimeout(() => setCodeCopied(false), 1500);
                  }).catch(() => {
                    toast(locale === "fr" ? "Copie impossible" : "Copy failed");
                  });
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "6px 10px",
                  borderRadius: 8,
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  cursor: "pointer",
                  color: "var(--vk-text, #fff)",
                  fontSize: 11,
                  whiteSpace: "nowrap"
                }}>
                
                  {codeCopied ?
                  <Check size={13} style={{ color: "#34d399" }} /> :
                  <Copy size={13} />}
                  {codeCopied ?
                  t("pair.codeCopied") || "Copié" :
                  t("pair.copyCode") || "Copier le code"}
                </button>
              </div>

              <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 14px",
                borderRadius: 8,
                background:
                secondsLeft < 60 ?
                "rgba(239,68,68,0.1)" :
                "rgba(255,255,255,0.04)",
                border: `1px solid ${secondsLeft < 60 ? "rgba(239,68,68,0.2)" : "rgba(255,255,255,0.06)"}`
              }}>
              
                <Loader2
                size={12}
                style={{
                  color: "#34d399",
                  animation: "spin 2s linear infinite"
                }} />
              
                <span
                style={{ fontSize: 11, color: "var(--vk-text-muted, #999)" }}>
                
                  {t("pair.waitingForDevice") || "En attente..."}
                </span>
                <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  fontFamily: "monospace",
                  color:
                  secondsLeft < 60 ? "#ef4444" : "var(--vk-text, #fff)"
                }}>
                
                  {formatTime(secondsLeft)}
                </span>
              </div>
            </>
          }

          {status === "encrypting" &&
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
              padding: "16px 0"
            }}>
            
              <Loader2
              size={32}
              style={{
                color: "#34d399",
                animation: "spin 1s linear infinite"
              }} />
            
              <p
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: "var(--vk-text-muted, #999)",
                margin: 0
              }}>
              
                {t("pair.encrypting") || "Chiffrement et envoi..."}
              </p>
            </div>
          }

          {status === "sent" &&
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
              padding: "16px 0"
            }}>
            
              <div
              style={{
                width: 52,
                height: 52,
                borderRadius: "50%",
                background: "rgba(16,185,129,0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}>
              
                <Check size={26} style={{ color: "#34d399" }} />
              </div>
              <p
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: "#34d399",
                margin: 0
              }}>
              
                {t("pair.sendSuccess") || "Vault envoyé !"}
              </p>
            </div>
          }

          {status === "expired" &&
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
              padding: "16px 0"
            }}>
            
              <p
              style={{
                fontSize: 13,
                color: "var(--vk-text-muted, #999)",
                textAlign: "center",
                margin: 0
              }}>
              
                {t("pair.expired") || "Session expirée."}
              </p>
              <button
              onClick={startSendMode}
              style={{
                padding: "8px 20px",
                borderRadius: 8,
                background: "rgba(59,130,246,0.15)",
                border: "1px solid rgba(59,130,246,0.3)",
                color: "#60a5fa",
                fontWeight: 600,
                fontSize: 12,
                cursor: "pointer"
              }}>
              
                {t("pair.retry") || "Nouveau QR"}
              </button>
            </div>
          }

          {status === "error" &&
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 8,
              padding: "12px 0"
            }}>
            
              <p
              style={{
                fontSize: 12,
                color: "#ef4444",
                textAlign: "center",
                margin: 0
              }}>
              
                {error || "Error"}
              </p>
              <button
              onClick={startSendMode}
              style={{
                padding: "6px 16px",
                borderRadius: 8,
                background: "rgba(239,68,68,0.1)",
                border: "1px solid rgba(239,68,68,0.2)",
                color: "#ef4444",
                fontWeight: 600,
                fontSize: 12,
                cursor: "pointer"
              }}>
              
                {t("common.retry") || "Réessayer"}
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