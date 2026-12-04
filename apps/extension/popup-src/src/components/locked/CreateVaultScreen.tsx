import { useState, useRef } from "react";
import {
  ChevronLeft,
  Fingerprint,
  KeyRound,
  Shield,
  ChevronDown,
  ChevronUp,
  Download } from
"lucide-react";
import { useLocale } from "../../context/LocaleContext";
import { PwnedPasswordHint } from "../PwnedPasswordHint";
import { PromptDialog } from "../PromptDialog";
import { sendMessage } from "../../lib/chromeMessaging";
import { calculatePasswordStrength } from "../../lib/password";
import {
  importBitwardenJson,
  importCsv,
  import1PasswordPif,
  isOnePasswordPif,
  isProtonPassExport,
  importProtonPassJson,
  isEncryptedExport,
  importEncryptedVault,
  importFromPgp } from
"@vaultkeepr/core";
import { parseOurExportToEntries } from "../../lib/importExport";
import { migrateEntries } from "../../lib/entries";
import { isPasskeyPrfAvailable } from "../../lib/uiHelpers";
import type { VaultEntry } from "../../types";
import { toast } from "sonner";

import { logger } from "@vaultkeepr/logger";
interface CreateVaultScreenProps {
  onBack: () => void;
  hasLocalBackup?: boolean;
  setLocked?: (locked: boolean) => Promise<void>;
  setEntries?: (entries: VaultEntry[]) => Promise<void>;
}

export function CreateVaultScreen({
  onBack,
  hasLocalBackup,
  setLocked,
  setEntries
}: CreateVaultScreenProps) {
  const { t } = useLocale();
  const [createPassword, setCreatePassword] = useState("");
  const [createConfirm, setCreateConfirm] = useState("");
  const [createStatus, setCreateStatus] = useState("");
  const [createError, setCreateError] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [showOverwriteConfirm, setShowOverwriteConfirm] = useState(false);

  const [pendingPasskeyPrf, setPendingPasskeyPrf] = useState<string | null>(
    null
  );

  const MIN_NEW_VAULT_PASSWORD = 8;
  const importFileRef = useRef<HTMLInputElement>(null);
  const [importBusy, setImportBusy] = useState(false);




  const [importPwPrompt, setImportPwPrompt] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const importPwResolverRef = useRef<((v: string | null) => void) | null>(null);

  const askPassword = (title: string, message: string): Promise<string | null> =>
  new Promise<string | null>((resolve) => {
    importPwResolverRef.current = resolve;
    setImportPwPrompt({ title, message });
  });

  const handleImportPwConfirm = (v: string) => {
    importPwResolverRef.current?.(v || null);
    importPwResolverRef.current = null;
    setImportPwPrompt(null);
  };
  const handleImportPwCancel = () => {
    importPwResolverRef.current?.(null);
    importPwResolverRef.current = null;
    setImportPwPrompt(null);
  };

  const handleImportFile = async (file: File) => {
    if (!setEntries || !setLocked) return;
    setImportBusy(true);
    setCreateStatus("");
    setCreateError(false);
    try {
      const isPgp = /\.(asc|gpg|pgp)$/i.test(file.name);
      if (isPgp) {
        const passphrase = await askPassword(
          t("vaultContext.importPgpPrompt") || "PGP passphrase:",
          "Enter the passphrase for this PGP-encrypted export."
        );
        if (!passphrase) {
          setImportBusy(false);
          return;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const isArmored =
        bytes.length >= 15 &&
        new TextDecoder().decode(bytes.slice(0, 15)) === "-----BEGIN PGP ";
        const content = isArmored ? new TextDecoder().decode(bytes) : bytes;
        let pgpResult;
        try {
          pgpResult = await importFromPgp(content, passphrase);
        } catch (e) {
          if (
          e instanceof Error &&
          e.message.includes("Export chiffré Vault Keeper détecté"))
          {
            const vkPass = await askPassword(
              t("vaultContext.importEncryptedPrompt") || "VaultKeepR password:",
              "This export was protected by VaultKeepR. Enter your VaultKeepR password."
            );
            if (!vkPass) {
              setImportBusy(false);
              return;
            }
            pgpResult = await importFromPgp(content, passphrase, vkPass);
          } else throw e;
        }

        if (pgpResult.secretKey) {
          try {
            await sendMessage({ type: "STORE_SECRET_KEY", secretKey: pgpResult.secretKey });
          } catch {}
        }

        const pwd = crypto.getRandomValues(new Uint8Array(32));
        const hexPwd = Array.from(pwd).
        map((b) => b.toString(16).padStart(2, "0")).
        join("");
        const res = await sendMessage<{ok?: boolean;}>({
          type: "CREATE_LOCAL_VAULT",
          password: hexPwd
        });
        if (res?.ok) {
          await setEntries(migrateEntries(pgpResult.vault.entries));
          await setLocked(false);
          toast.success(
            `${pgpResult.vault.entries.length} ${t("vaultContext.importAdded")}`
          );
          window.location.reload();
        }
        return;
      }
      const text = await file.text();
      const trimmed = text.trim();
      if (isEncryptedExport(trimmed)) {
        const password = await askPassword(
          t("vaultContext.importEncryptedPrompt") || "Password:",
          "Enter the password that protects this encrypted export."
        );
        if (!password) {
          setImportBusy(false);
          return;
        }
        const result = await importEncryptedVault(trimmed, password);

        const decision = await sendMessage<{ ok?: boolean; decision?: { action: string; reason?: string } }>({
          type: "CHECK_IMPORT_KEY",
          fileKey: result.secretKey ?? null
        });
        if (decision?.decision?.action === "refuse") {
          toast.error(t(decision.decision.reason === "keyless_file_on_keyed_device" ? "keyImport.refusedKeyless" : "keyImport.refusedOtherAccount"));
          return;
        }
        if (result.secretKey) {
          // Sealed by the background (never written in clear), then kept in session.
          await sendMessage({ type: "STORE_SECRET_KEY", secretKey: result.secretKey });
        }

        const pwd = crypto.getRandomValues(new Uint8Array(32));
        const hexPwd = Array.from(pwd).
        map((b) => b.toString(16).padStart(2, "0")).
        join("");
        const res = await sendMessage<{ok?: boolean;}>({
          type: "CREATE_LOCAL_VAULT",
          password: hexPwd
        });
        if (res?.ok) {
          await setEntries(migrateEntries(result.vault.entries));
          await setLocked(false);
          toast.success(
            `${result.vault.entries.length} ${t("vaultContext.importAdded")}`
          );
          window.location.reload();
        }
        return;
      }
      let list: VaultEntry[] = [];
      if (isOnePasswordPif(text)) {
        list = import1PasswordPif(text).entries;
      } else if (trimmed.startsWith("{")) {
        const data = JSON.parse(trimmed);
        if (isProtonPassExport(text)) list = importProtonPassJson(text).entries;else
        if (data.items?.[0]?.login)
        list = importBitwardenJson(text).entries;else
        if (Array.isArray(data.entries)) {
          list = parseOurExportToEntries(text);

          if (data.secretKey && typeof data.secretKey === "string") {
            try {
              await sendMessage({ type: "STORE_SECRET_KEY", secretKey: data.secretKey });
            } catch {}
          }
        } else {
          toast.error(t("vaultContext.unknownFormat"));
          return;
        }
      } else {
        list = importCsv(text).entries;
      }
      if (list.length === 0) {
        toast.error(t("vaultContext.noEntriesFound"));
        return;
      }

      const pwd = crypto.getRandomValues(new Uint8Array(32));
      const hexPwd = Array.from(pwd).
      map((b) => b.toString(16).padStart(2, "0")).
      join("");
      const res = await sendMessage<{ok?: boolean;}>({
        type: "CREATE_LOCAL_VAULT",
        password: hexPwd
      });
      if (res?.ok) {
        await setEntries(migrateEntries(list));
        await setLocked(false);
        toast.success(`${list.length} ${t("vaultContext.importAdded")}`);
        window.location.reload();
      }
    } catch (e) {
      setCreateStatus(e instanceof Error ? e.message : String(e));
      setCreateError(true);
    } finally {
      setImportBusy(false);
    }
  };

  const createPwdStrength =
  createPassword.length > 0 ?
  calculatePasswordStrength(createPassword) :
  null;
  const createStrengthSegments = createPwdStrength ?
  createPwdStrength.strength === "weak" ?
  1 :
  createPwdStrength.strength === "medium" ?
  2 :
  3 :
  0;






  function getPrfSalt(): Uint8Array {
    const prfSaltBase = new TextEncoder().encode("VaultKeepR-PRF-Bootstrap");
    const prfSalt = new Uint8Array(32);
    prfSalt.set(prfSaltBase.slice(0, 32));
    return prfSalt;
  }





  function readPrfKey(cred: PublicKeyCredential | null): string | undefined {
    if (!cred) return undefined;

    const prf = cred.getClientExtensionResults()?.prf;
    const first = prf?.results?.first as ArrayBuffer | undefined;
    if (!first) return undefined;
    return Array.from(new Uint8Array(first)).
    map((b) => b.toString(16).padStart(2, "0")).
    join("");
  }

  const handlePasskeyCreate = async () => {
    if (createBusy) return;
    setCreateBusy(true);
    setCreateStatus("");
    setCreateError(false);
    try {
      if (!window.PublicKeyCredential) {
        setCreateStatus(t("unlock.passkeyNotSupported"));
        setCreateError(true);
        return;
      }
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);

      const stored = await chrome.storage.local.get("vk-device-id");
      let deviceId: string =
      (stored as Record<string, string>)["vk-device-id"] || "";
      if (!deviceId) {
        deviceId =
        "vk-" +
        Array.from(crypto.getRandomValues(new Uint8Array(4))).
        map((b: number) => b.toString(16).padStart(2, "0")).
        join("");
        await chrome.storage.local.set({ "vk-device-id": deviceId });
      }
      const userIdBytes = new TextEncoder().encode(
        deviceId.padEnd(16, "0").slice(0, 16)
      );

      const prfSalt = getPrfSalt();

      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "VaultKeepR" },
          user: { id: userIdBytes, name: deviceId, displayName: "VaultKeepR" },
          pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 }],

          authenticatorSelection: {
            residentKey: "preferred",
            userVerification: "preferred"
          },
          extensions: {
            prf: { eval: { first: prfSalt as unknown as BufferSource } }
          }
        }
      })) as PublicKeyCredential | null;

      if (!credential) {

        setCreateStatus("");
        return;
      }

      const rawIdBytes = new Uint8Array(credential.rawId);
      const credentialId = btoa(String.fromCharCode(...rawIdBytes)).
      replace(/\+/g, "-").
      replace(/\//g, "_").
      replace(/=/g, "");



      const prfExt = credential.getClientExtensionResults()?.prf;
      if (prfExt?.enabled === false) {
        setCreateStatus(t("unlock.passkeyNotSupported"));
        setCreateError(true);
        return;
      }

      await chrome.storage.local.set({
        vaultKeeperPrfCredentials: [
        {
          credentialId,
          createdAt: new Date().toISOString(),
          origin: window.location.origin
        }]

      });


      let prfKey = readPrfKey(credential);




      if (!prfKey) {
        const assertion = (await navigator.credentials.get({
          publicKey: {
            challenge: crypto.getRandomValues(new Uint8Array(32)),
            allowCredentials: [
            {
              id: rawIdBytes.buffer,
              type: "public-key",
              transports: ["internal"]
            }],

            userVerification: "required",
            timeout: 60000,
            extensions: {
              prf: { eval: { first: prfSalt as unknown as BufferSource } }
            }
          }
        })) as PublicKeyCredential | null;
        prfKey = readPrfKey(assertion);
      }



      if (!prfKey) {
        setCreateStatus(t("unlock.passkeyNotSupported"));
        setCreateError(true);
        return;
      }


      if (hasLocalBackup) {
        const unlockRes = await sendMessage<{
          ok?: boolean;
          error?: string;
          entries?: unknown[];
        }>({
          type: "UNLOCK_FROM_IPFS",
          password: prfKey
        });
        if (unlockRes?.ok) {

          await chrome.storage.local.set({
            vaultKeeperPrfCachedPassword: prfKey,
            vaultKeeperVaultMode: "prf-only"
          });
          window.location.reload();
          return;
        }

        setPendingPasskeyPrf(prfKey);

        await chrome.storage.local.set({
          vaultKeeperPrfCredentials: [
          {
            credentialId,
            createdAt: new Date().toISOString(),
            origin: window.location.origin
          }]

        });
        setShowOverwriteConfirm(true);
        return;
      }

      const res = await sendMessage<{ok?: boolean;error?: string;}>({
        type: "CREATE_LOCAL_VAULT",
        password: prfKey
      });
      if (res?.ok) {
        await chrome.storage.local.set({
          vaultKeeperPrfCachedPassword: prfKey,
          vaultKeeperVaultMode: "prf-only"
        });
        window.location.reload();
      } else {
        setCreateStatus(res?.error || t("common.error"));
        setCreateError(true);
      }
    } catch (err: any) {
      if (err.name !== "NotAllowedError") {
        setCreateStatus(err.message || t("common.error"));
        setCreateError(true);
      }
    } finally {
      setCreateBusy(false);
    }
  };


  const handleCreateLocalVault = async () => {
    setCreateStatus("");
    setCreateError(false);
    const pwd = createPassword.trim();
    const confirm = createConfirm.trim();
    if (pwd.length < MIN_NEW_VAULT_PASSWORD) {
      setCreateStatus(t("locked.passwordTooShort"));
      setCreateError(true);
      return;
    }
    if (pwd !== confirm) {
      setCreateStatus(t("locked.passwordMismatch"));
      setCreateError(true);
      return;
    }
    if (hasLocalBackup && !showOverwriteConfirm) {
      setShowOverwriteConfirm(true);
      return;
    }
    setCreateBusy(true);
    try {
      const res = await sendMessage<{ok?: boolean;error?: string;}>({
        type: "CREATE_LOCAL_VAULT",
        password: pwd
      });
      if (res?.ok) {
        window.location.reload();
      } else {
        setCreateStatus(res?.error || t("common.error"));
        setCreateError(true);
      }
    } catch (e) {
      setCreateStatus((e as Error)?.message || t("common.error"));
      setCreateError(true);
    } finally {
      setCreateBusy(false);
    }
  };

  const handleExportEncrypted = async () => {
    try {
      const data = (await chrome.storage.local.get(
        "vaultKeeperExtensionBackup"
      )) as {
        vaultKeeperExtensionBackup?: string;
      };
      const backup = data?.vaultKeeperExtensionBackup;
      if (!backup) return;
      const blob = new Blob([backup], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vault-backup-extension.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      logger.error("Export failed", e);
    }
  };

  return (
    <div className="lv-screen">
      <button type="button" className="lv-back-btn" onClick={onBack}>
        <ChevronLeft size={16} strokeWidth={2.5} />
        {t("common.back")}
      </button>

      <div className="lv-screen-header--unlock">
        <div className="lv-screen-header-icon" aria-hidden>
          <KeyRound size={22} strokeWidth={1.6} />
        </div>
        <div>
          <h2 className="lv-screen-title" style={{ margin: 0 }}>
            {t("locked.createVaultTitle")}
          </h2>
          <p className="lv-screen-subtitle" style={{ margin: "2px 0 0" }}>
            {t("onboarding.createVaultIntro")}
          </p>
        </div>
      </div>

      {}
      {isPasskeyPrfAvailable() &&
      <>
          <button
          id="tour-lock-passkey"
          type="button"
          className="lv-method-card lv-method-card--recommended"
          disabled={createBusy}
          onClick={handlePasskeyCreate}>
          
            <div className="lv-method-top">
              <div className="lv-method-icon lv-method-icon--green">
                <Fingerprint size={22} strokeWidth={1.6} />
              </div>
              <div className="lv-method-text">
                <span className="lv-method-title">
                  {createBusy ? t("common.loading") : t("unlock.passkeyCreate")}
                </span>
                <span className="lv-method-desc">
                  {t("locked.passkeyCreateSubtitle")}
                </span>
              </div>
              <span className="lv-method-badge-inline">
                {t("common.recommended")}
              </span>
            </div>

            <div className="lv-method-pills">
              <span className="lv-pill lv-pill--blue">
                {t("common.ipfsSync")}
              </span>
              <span className="lv-pill lv-pill--purple">
                Account Abstraction
              </span>
              <span className="lv-pill lv-pill--green">Passwordless</span>
            </div>
          </button>

          {}
          <div className="lv-separator">
            <div className="lv-separator-line" />
            <span className="lv-separator-text">
              {t("common.or").toUpperCase()}
            </span>
            <div className="lv-separator-line" />
          </div>
        </>
      }

<div className="lv-method-card lv-method-card--ghost">
        <button
          id="tour-lock-password"
          type="button"
          className="lv-method-toggle-header"
          onClick={() => setShowPasswordForm((v) => !v)}>
          
          <div className="lv-method-icon lv-method-icon--purple">
            <KeyRound size={20} strokeWidth={1.8} />
          </div>
          <div className="lv-method-text">
            <span className="lv-method-title">
              {t("common.masterPassword")}
            </span>
            <span className="lv-method-desc">
              {t("locked.masterPasswordLocal")}
            </span>
          </div>
          {showPasswordForm ?
          <ChevronUp
            size={16}
            className="lv-method-chevron"
            strokeWidth={2} /> :


          <ChevronDown
            size={16}
            className="lv-method-chevron"
            strokeWidth={2} />

          }
        </button>

        {showPasswordForm &&
        <>
            <div className="lv-method-pills">
              <span className="lv-pill lv-pill--purple">Argon2id</span>
              <span className="lv-pill lv-pill--blue">
                {t("common.ipfsSync")}
              </span>
            </div>
            <div className="lv-pwd-form">
              <input
              type="password"
              placeholder={t("common.masterPassword")}
              className="add-input"
              value={createPassword}
              onChange={(e) => setCreatePassword(e.target.value)}
              autoComplete="new-password" />
            
              <input
              type="password"
              placeholder={t("common.confirmPassword")}
              className="add-input"
              value={createConfirm}
              onChange={(e) => setCreateConfirm(e.target.value)}
              autoComplete="new-password"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateLocalVault();
              }} />
            

              {createPwdStrength &&
            <div
              className="locked-pwd-strength"
              role="status"
              aria-live="polite">
              
                  <div className="locked-pwd-strength-track" aria-hidden>
                    {[0, 1, 2].map((i) =>
                <div
                  key={i}
                  className={
                  "locked-pwd-strength-seg" + (
                  i < createStrengthSegments ?
                  ` locked-pwd-strength-seg--on locked-pwd-strength-seg--${createPwdStrength.strength}` :
                  "")
                  } />

                )}
                  </div>
                  <span className="locked-pwd-strength-caption">
                    {t("locked.passwordStrengthLabel")}
                    {" : "}
                    {createPwdStrength.strength === "weak" ?
                t("locked.passwordStrengthWeak") :
                createPwdStrength.strength === "medium" ?
                t("locked.passwordStrengthMedium") :
                t("locked.passwordStrengthStrong")}
                  </span>
                </div>
            }

              <PwnedPasswordHint password={createPassword} />

              <button
              type="button"
              className="btn-fill"
              onClick={handleCreateLocalVault}
              disabled={createBusy}
              style={{ marginTop: 4 }}>
              
                {createBusy ?
              t("common.loading") :
              t("locked.createVaultButton")}
              </button>
            </div>
          </>
        }
      </div>

      {}
      <div className="lv-separator">
        <div className="lv-separator-line" />
        <span className="lv-separator-text">
          {t("common.or").toUpperCase()}
        </span>
        <div className="lv-separator-line" />
      </div>

      {}
      <button
        type="button"
        className="lv-method-card lv-method-card--ghost"
        disabled={importBusy}
        onClick={() => importFileRef.current?.click()}
        style={{ cursor: "pointer", width: "100%", textAlign: "left" }}>
        
        <div className="lv-method-top">
          <div
            className="lv-method-icon"
            style={{ background: "rgba(255,255,255,0.05)" }}>
            
            <Download
              size={20}
              strokeWidth={1.8}
              stroke="var(--vk-text-muted)"
              style={{ transform: "rotate(180deg)" }} />
            
          </div>
          <div className="lv-method-text">
            <span className="lv-method-title">
              {importBusy ? t("common.loading") : t("header.import")}
            </span>
            <span className="lv-method-desc">
              Bitwarden, ProtonPass, 1Password, LastPass, Chrome, CSV, PGP
            </span>
          </div>
        </div>
        <div className="lv-method-pills">
          <span
            className="lv-pill"
            style={{ background: "rgba(255,255,255,0.05)", color: "var(--vk-text-muted)" }}>
            
            JSON
          </span>
          <span
            className="lv-pill"
            style={{ background: "var(--vk-accent-soft)", color: "var(--vk-accent)" }}>
            
            {t("header.exportEncrypted")}
          </span>
          <span
            className="lv-pill"
            style={{ background: "rgba(255,255,255,0.05)", color: "var(--vk-text-muted)" }}>
            
            PGP
          </span>
          <span
            className="lv-pill"
            style={{ background: "rgba(255,255,255,0.05)", color: "var(--vk-text-muted)" }}>
            
            CSV
          </span>
        </div>
      </button>
      <input
        ref={importFileRef}
        type="file"
        accept=".json,.csv,.1pif,.asc,.gpg,.pgp"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) handleImportFile(file);
        }} />
      

      {}
      {createStatus &&
      <p
        className={createError ? "locked-status-error" : "locked-status"}
        role="status"
        aria-live="polite"
        style={{ marginTop: 12, textAlign: "center" }}>
        
          {createStatus}
        </p>
      }

      {}
      {showOverwriteConfirm &&
      <div className="lv-overlay">
          <div className="lv-overlay-card">
            <div className="lv-overlay-icon lv-overlay-icon--warn">
              <Shield size={22} />
            </div>
            <h3 className="lv-overlay-title">
              {t("locked.overwriteWarningTitle")}
            </h3>
            <p className="lv-overlay-body">
              {t("locked.overwriteWarningBody")}
            </p>
            <div className="lv-overlay-actions">
              <button
              type="button"
              className="btn-fill"
              onClick={handleExportEncrypted}
              style={{ fontSize: 13, height: 44 }}>
              
                {t("locked.exportAndOverwrite")}
              </button>
              <button
              type="button"
              className="btn-fill"
              style={{
                background: "rgba(220,38,38,0.15)",
                border: "1px solid rgba(220,38,38,0.3)",
                color: "#f87171",
                fontSize: 13,
                height: 44
              }}
              onClick={() => {
                setShowOverwriteConfirm(false);

                const isPasskeyOverwrite = !!pendingPasskeyPrf;
                const pwdToUse = pendingPasskeyPrf || createPassword.trim();
                setPendingPasskeyPrf(null);
                if (!pwdToUse) return;
                sendMessage({
                  type: "CREATE_LOCAL_VAULT",
                  password: pwdToUse
                }).then(async (res: any) => {
                  if (res?.ok) {

                    if (isPasskeyOverwrite) {
                      await chrome.storage.local.set({
                        vaultKeeperPrfCachedPassword: pwdToUse
                      });
                    }
                    window.location.reload();
                  }
                });
              }}>
              
                {t("locked.overwriteOnly")}
              </button>
              <button
              type="button"
              className="lv-link-btn"
              onClick={() => {
                setShowOverwriteConfirm(false);
                setPendingPasskeyPrf(null);
              }}>
              
                {t("locked.cancel")}
              </button>
            </div>
          </div>
        </div>
      }

      <PromptDialog
        open={!!importPwPrompt}
        title={importPwPrompt?.title || ""}
        message={importPwPrompt?.message || ""}
        inputType="password"
        confirmLabel={t("common.confirm") || "Confirm"}
        cancelLabel={t("common.cancel") || "Cancel"}
        onConfirm={handleImportPwConfirm}
        onCancel={handleImportPwCancel} />
      
    </div>);

}