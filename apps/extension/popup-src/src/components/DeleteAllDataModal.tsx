import { useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Mail, Check, Loader2, Smartphone } from "lucide-react";
import QRCode from "qrcode";
import { useLocale } from "../context/LocaleContext";
import { sendMessage } from "../lib/chromeMessaging";

import { logger } from "@vaultkeepr/logger";
interface Props {
  open: boolean;
  onClose: () => void;
}

type Step = "phrase" | "email" | "qr" | "wallet-sign" | "done";

export function DeleteAllDataModal({ open, onClose }: Props) {
  const { t, locale } = useLocale();
  const [step, setStep] = useState<Step>("phrase");
  const [phrase, setPhrase] = useState("");
  const [email, setEmail] = useState("");
  const [emailFromAlias, setEmailFromAlias] = useState(false);
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [emailMasked, setEmailMasked] = useState("");
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [wcUri, setWcUri] = useState<string | null>(null);

  const qrCallbackRef = useCallback((canvas: HTMLCanvasElement | null) => {
    if (canvas && wcUri) {
      QRCode.toCanvas(canvas, wcUri, { width: 200, margin: 2 }).catch((e: unknown) => logger.error("[QR]", e));
    }
  }, [wcUri]);
  const deleteResolveRef = useRef<((sig: string) => void) | null>(null);
  const deleteRejectRef = useRef<((err: string) => void) | null>(null);

  const confirmPhrase = locale === "fr" ?
  t("settings.deleteAllDataConfirmPhraseFr") :
  t("settings.deleteAllDataConfirmPhraseEn");

  const phraseMatch = phrase.trim().toLowerCase() === confirmPhrase.toLowerCase();


  useEffect(() => {
    if (open && typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get("vaultKeeperAliasDestination", (r: Record<string, string | undefined>) => {
        const dest = r.vaultKeeperAliasDestination?.trim();
        if (dest && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dest)) {
          setEmail(dest);
          setEmailFromAlias(true);
        }
      });
    }

    if (open && typeof chrome !== "undefined" && chrome.storage?.session) {
      chrome.storage.session.get("vaultKeeperDeletePending", (r: Record<string, {emailMasked?: string;email?: string;} | undefined>) => {
        const pending = r.vaultKeeperDeletePending;
        if (pending?.emailMasked) {
          setStep("email");
          setCodeSent(true);
          setEmailMasked(pending.emailMasked);
          if (pending.email) setEmail(pending.email);
        }
      });
    }
  }, [open]);


  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome?.runtime?.onMessage) return;
    const handler = (msg: {type?: string;uri?: string;ok?: boolean;error?: string;signature?: string;}) => {
      if (msg?.type === "DELETE_PREPARING_QR") {
        setStep("qr");
      } else if (msg?.type === "DELETE_QR_URI" && msg?.uri) {
        setWcUri(msg.uri);
        setStep("qr");
      } else if (msg?.type === "DELETE_NEEDS_WALLET_SIGN") {
        setStep("wallet-sign");
      } else if (msg?.type === "DELETE_SIGN_DONE") {
        if (msg.ok && msg.signature && deleteResolveRef.current) {
          deleteResolveRef.current(msg.signature);
        } else if (!msg.ok && deleteRejectRef.current) {
          deleteRejectRef.current(msg.error || "Signature refused");
        }
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, []);



  const clearPendingState = useCallback(() => {
    if (typeof chrome !== "undefined" && chrome.storage?.session) {
      chrome.storage.session.remove("vaultKeeperDeletePending");
    }
  }, []);

  const resetState = useCallback(() => {
    setStep("phrase");
    setPhrase("");
    setCode("");
    setCodeSent(false);
    setEmailMasked("");
    setSending(false);
    setDeleting(false);
    setError("");
    setWcUri(null);
    deleteResolveRef.current = null;
    deleteRejectRef.current = null;
    clearPendingState();
  }, [clearPendingState]);

  const handleClose = useCallback(() => {
    resetState();
    onClose();
  }, [onClose, resetState]);

  const getApiOrigin = useCallback(() => {
    return (window as unknown as Record<string, string>).VAULT_APP_URL || "https://app.vaultkeepr.xyz";
  }, []);

  const getWalletAddress = useCallback(async (): Promise<string | null> => {
    try {
      const r = (await chrome.storage.local.get("vaultKeeperWcSession")) as Record<string, {address?: string;}>;
      return r.vaultKeeperWcSession?.address || null;
    } catch {}
    return null;
  }, []);


  const handleSendCode = useCallback(async () => {
    setError("");
    setSending(true);
    try {
      const address = await getWalletAddress();
      if (!address) {
        setError(t("settings.deleteAllDataNoWallet"));
        setSending(false);
        return;
      }

      const origin = getApiOrigin();
      const res = await fetch(`${origin}/api/vault-delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: address, email: email.trim(), locale })
      });
      const data = await res.json();
      if (data.ok) {
        setCodeSent(true);
        setEmailMasked(data.emailMasked || email);

        if (typeof chrome !== "undefined" && chrome.storage?.session) {
          chrome.storage.session.set({
            vaultKeeperDeletePending: { emailMasked: data.emailMasked || email, email: email.trim() }
          });
        }
      } else {
        setError(data.error || t("settings.deleteAllDataError"));
      }
    } catch {
      setError(t("settings.deleteAllDataError"));
    } finally {
      setSending(false);
    }
  }, [email, getApiOrigin, getWalletAddress, t]);


  const waitForQrSignature = useCallback((): Promise<string> => {
    return new Promise((resolve, reject) => {
      deleteResolveRef.current = resolve;
      deleteRejectRef.current = reject;

      setTimeout(() => {
        if (deleteRejectRef.current) {
          reject("Timeout — QR scan not completed.");
          deleteResolveRef.current = null;
          deleteRejectRef.current = null;
        }
      }, 60000);
    });
  }, []);


  const handleDeleteAll = useCallback(async () => {
    setError("");
    setDeleting(true);
    try {
      const address = await getWalletAddress();
      if (!address) {
        setError(t("settings.deleteAllDataNoWallet"));
        setDeleting(false);
        return;
      }
      const msg = `VaultKeepR confirm delete\n${Date.now()}`;


      const sigResult = await sendMessage<{signature?: string;error?: string;needsQr?: boolean;uri?: string;}>({
        type: "SIGN_FOR_DELETE",
        message: msg,
        address
      } as never);

      let signature: string;

      if (sigResult?.signature) {

        signature = sigResult.signature;
      } else if (sigResult?.needsQr) {

        try {
          signature = await waitForQrSignature();
        } catch (e) {
          setError(typeof e === "string" ? e : "Signature timeout");
          setDeleting(false);
          setStep("email");
          return;
        }
      } else {
        setError(sigResult?.error || "Signature refused");
        setDeleting(false);
        return;
      }


      setStep("wallet-sign");
      const origin = getApiOrigin();
      const res = await fetch(`${origin}/api/vault-delete`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletAddress: address,
          code: code.trim(),
          signature,
          message: msg
        })
      });
      const data = await res.json();
      if (data.ok) {

        if (typeof chrome !== "undefined" && chrome.storage) {
          await chrome.storage.session.clear();
          await chrome.storage.local.remove([
          "vaultKeeperExtensionBackup",
          "vaultKeeperStorachaSync",
          "vaultKeeperUnlockDelegation",
          "vaultKeeperAutosaveDelegation",
          "vaultKeeperCustomFolders",
          "vaultKeeperAliasDestination",
          "vaultKeeperWcSession"]
          );
        }
        setStep("done");
      } else {
        const errMsg = data.error === "invalid_code" ? "Invalid code" :
        data.error === "otp_expired" ? "Code expired" :
        data.error || t("settings.deleteAllDataError");
        setError(errMsg);
        setStep("email");
      }
    } catch {
      setError(t("settings.deleteAllDataError"));
      setStep("email");
    } finally {
      setDeleting(false);
    }
  }, [code, getApiOrigin, getWalletAddress, waitForQrSignature, t]);

  if (!open) return null;

  return (
    <div className="vk-dialog-overlay" onClick={(e) => e.target === e.currentTarget && step !== "done" && step !== "qr" && step !== "wallet-sign" && handleClose()}>
      <AnimatePresence mode="wait">
        {}
        {step === "phrase" &&
        <motion.div
          key="phrase"
          className="vk-dialog"
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}>
          
            <div className="vk-dialog-icon vk-dialog-icon--danger">
              <AlertTriangle size={22} />
            </div>
            <h3 className="vk-dialog-title">{t("settings.deleteAllDataStep1Title")}</h3>
            <p className="vk-dialog-message">{t("settings.deleteAllDataStep1Hint")}</p>
            <div style={{
            background: "rgba(239,68,68,0.08)",
            border: "1px solid rgba(239,68,68,0.2)",
            borderRadius: 8,
            padding: "10px 14px",
            fontFamily: "monospace",
            fontSize: 12,
            color: "#ef4444",
            textAlign: "center",
            letterSpacing: 0.3,
            wordBreak: "break-word"
          }}>
              {confirmPhrase}
            </div>
            <input
            className="vk-dialog-input"
            type="text"
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            placeholder={confirmPhrase}
            autoFocus
            style={{ fontSize: 12.5 }} />
          
            <div className="vk-dialog-actions">
              <button className="vk-dialog-btn vk-dialog-btn--ghost" onClick={handleClose}>
                {t("common.cancel")}
              </button>
              <button
              className="vk-dialog-btn vk-dialog-btn--danger"
              disabled={!phraseMatch}
              onClick={() => setStep("email")}
              style={{ opacity: phraseMatch ? 1 : 0.4 }}>
              
                {t("onboarding.next")}
              </button>
            </div>
          </motion.div>
        }

        {}
        {step === "email" &&
        <motion.div
          key="email"
          className="vk-dialog"
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}>
          
            <div className="vk-dialog-icon" style={{ background: "rgba(251,191,36,0.12)", color: "#fbbf24" }}>
              <Mail size={22} />
            </div>
            <h3 className="vk-dialog-title">{t("settings.deleteAllDataStep2Title")}</h3>
            
            {!codeSent ?
          <>
                <p className="vk-dialog-message">{t("settings.deleteAllDataDescription")}</p>
                <label style={{ fontSize: 12, color: "var(--vk-text-muted)", marginBottom: -4 }}>
                  {t("settings.deleteAllDataEmailLabel")}
                </label>
                <input
              className="vk-dialog-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("settings.deleteAllDataEmailPlaceholder")}
              readOnly={emailFromAlias}
              style={{ fontSize: 13 }} />
            
                {emailFromAlias &&
            <div style={{ flexDirection: "row", alignItems: "center", gap: 4, justifyContent: "center" }}>
                    <Check size={11} color="var(--vk-text-muted)" />
                    <span style={{ fontSize: 11, color: "var(--vk-text-muted)" }}>
                      Email alias
                    </span>
                  </div>
            }
                {error && <p style={{ fontSize: 12, color: "#ef4444", textAlign: "center", margin: 0 }}>{error}</p>}
                <div className="vk-dialog-actions">
                  <button className="vk-dialog-btn vk-dialog-btn--ghost" onClick={() => {setStep("phrase");setError("");}}>
                    ← {t("common.cancel")}
                  </button>
                  <button
                className="vk-dialog-btn vk-dialog-btn--primary"
                disabled={sending || !email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
                onClick={handleSendCode}
                style={{ background: "#f97316" }}>
                
                    {sending ? <Loader2 size={16} className="spin" /> : t("settings.deleteAllDataSendCode")}
                  </button>
                </div>
              </> :

          <>
                <p className="vk-dialog-message">
                  {t("settings.deleteAllDataCodeSent").replace("{email}", emailMasked)}
                </p>
                <input
              className="vk-dialog-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder={t("settings.deleteAllDataCodePlaceholder")}
              autoFocus
              style={{ fontSize: 20, textAlign: "center", letterSpacing: 8, fontFamily: "monospace", fontWeight: 700 }} />
            
                {error && <p style={{ fontSize: 12, color: "#ef4444", textAlign: "center", margin: 0 }}>{error}</p>}
                <div className="vk-dialog-actions">
                  <button className="vk-dialog-btn vk-dialog-btn--ghost" onClick={() => {setCodeSent(false);setCode("");setError("");}}>
                    ← {t("settings.deleteAllDataSendCode")}
                  </button>
                  <button
                className="vk-dialog-btn vk-dialog-btn--danger"
                disabled={deleting || code.length !== 6}
                onClick={handleDeleteAll}>
                
                    {deleting ? <Loader2 size={16} className="spin" /> : t("settings.deleteAllDataVerify")}
                  </button>
                </div>
              </>
          }
          </motion.div>
        }

        {}
        {step === "qr" &&
        <motion.div
          key="qr"
          className="vk-dialog"
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.2 }}
          style={{ alignItems: "center" }}>
          
            <div className="vk-dialog-icon vk-dialog-icon--danger">
              <Smartphone size={22} />
            </div>
            <h3 className="vk-dialog-title">{t("autosaveQr.title")}</h3>
            {wcUri ?
          <>
                <p className="vk-dialog-message" style={{ textAlign: "center" }}>
                  {t("autosaveQr.scanWithWallet")}
                </p>
                <canvas
              key={wcUri}
              ref={qrCallbackRef}
              style={{ background: "#fff", padding: 12, borderRadius: 12 }} />
            
              </> :

          <p className="vk-dialog-message">{t("autosaveQr.preparing")}</p>
          }
            <button className="vk-dialog-btn vk-dialog-btn--ghost" onClick={() => {setStep("email");setWcUri(null);}}>
              {t("common.cancel")}
            </button>
          </motion.div>
        }

        {}
        {step === "wallet-sign" &&
        <motion.div
          key="walletSign"
          className="vk-dialog"
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.2 }}
          style={{ alignItems: "center" }}>
          
            <div style={{ width: 56, height: 56, borderRadius: 16, background: "rgba(239,68,68,0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Smartphone size={28} stroke="#ef4444" />
            </div>
            <h3 className="vk-dialog-title">{t("autosaveQr.walletSign")}</h3>
            <p className="vk-dialog-message" style={{ textAlign: "center" }}>
              {t("autosaveQr.walletSignHint")}
            </p>
            <div style={{ width: 24, height: 24, border: "2px solid rgba(255,255,255,0.1)", borderTopColor: "#ef4444", borderRadius: "50%" }} className="spin" />
          </motion.div>
        }

        {}
        {step === "done" &&
        <motion.div
          key="done"
          className="vk-dialog"
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25 }}>
          
            <div className="vk-dialog-icon" style={{ background: "rgba(34,197,94,0.12)", color: "#22c55e" }}>
              <Check size={22} />
            </div>
            <h3 className="vk-dialog-title">{t("settings.deleteAllDataSuccess")}</h3>
            <div className="vk-dialog-actions" style={{ justifyContent: "center" }}>
              <button
              className="vk-dialog-btn vk-dialog-btn--primary"
              onClick={() => window.location.reload()}>
              
                OK
              </button>
            </div>
          </motion.div>
        }
      </AnimatePresence>
    </div>);

}