










import "./argon2-provider.js";
import {
  sanitizeForChromeMessage,
  urlMatchesEntry,
  isIframeOriginAllowed,
  stableEntryId } from
"./utils.js";
import { redactAddress, redactSignature, redactCid } from "./redact.js";

// chrome.storage.session stays TRUSTED_CONTEXTS only: it holds the decrypted
// entries (C24). Content scripts hand pendingSave to the background by message.



import websiteRulesBundled from "../content-src/v3/detection/website-rules.json";

const WEBSITE_RULES_BUNDLED = websiteRulesBundled;








import { withVaultWriteLock } from "./vault-write-lock.js";
import { checkImportKey, keyJoinCreate, keyJoinReceive } from "./key-join.js";


let _pendingSaveMutex = Promise.resolve();
import {
  STORAGE_KEYS,
  getStoredSecretKey,
  generateAndStoreSecretKey,
  cacheSecretKeyInSession,
  getStoredUnlockDelegation,
  getUnlockDelegationHours,
  setStoredUnlockDelegation,
  getUnlockDelegationUiStatus,
  getPendingOps,
  appendPendingOp,
  clearPendingOps,
  getVaultEntries,
  getSyncConflict,
  clearSyncConflict,
  setCachedPassword,
  getCachedPasswordAsync,
  setPersistSession,
  isPersistSession,
  clearPersistedPassword,
  getLocalBackupBlob,
  setLocalBackupBlob } from
"./storage.js";
import {
  getApiOrigin,
  fetchCidFromApi,
  fetchVaultFromIpfs,
  decryptVaultPayload,
  decryptPasswordPayload,
  restoreIpfsMetadata,
  uploadToIpfsFromExtension,
  performExtensionIpfsAutosave,
  scheduleIpfsUpload,
  scheduleBackupFromSession,
  saveLocalBackup,
  tryAutoRestoreFromBackup,
  pollCidAndSyncFromTab,
  recordEntryTombstones } from
"./vault-sync.js";
import {
  generatePasskeyKeyPair,
  generateCredentialId,
  buildAuthDataForCreate,
  buildAuthDataForGet,
  buildAttestationObject,
  toBase64Url,
  signPasskeyAssertion,
  hexToBytes,
  bytesToHex,
  importEncryptedVault,
  exportEncryptedVault,
  readRecoverySlotEnvelope,
  getHiddenWalletFromPassword,
  getHiddenWalletFromSecretKey,
  getHiddenWalletLegacy,
  getChecksumAddress,
  getTOTPCode,
  getTOTPRemainingSeconds } from
"@vaultkeepr/core";
import { formatAutosaveDelegationMessage } from "@vaultkeepr/wallet-messages";
import { popupOwnerProof } from "./popup-proof.js";
import { fragmentedRecoveryAaAddress, fragmentedSetupAuth } from "./fragmented-auth.js";
import { fragmentedStoreOnChain } from "./fragmented-onchain.js";
import { ownerProofOrNull } from "./vault-sync.js";
import {
  initIdentityFromPassword,
  initIdentityFromSigner,
  getIdentitySmartAccount,
  computeSmartAccountAddress } from
"@vaultkeepr/smart-account";
import {
  isPrfEncryptedBlob,
  decryptPasswordFromPrf,
  encryptPasswordForPrf } from
"../lib/prf-password-crypto.js";
import { generatePasswordForAlias, getActivePremiumUntil, isPremiumUntilValue } from "./utils.js";
import { analyzeTOSWithSLM, analyzeTOSUrlWithSLM, analyzeTOSHtmlWithSLM, prepareTosModel, autoTagWithSLM } from "../slm-background.ts";

import { logger } from "@vaultkeepr/logger";
import { DEMO_ENTRIES, DEMO_VAULT_PASSWORD } from "./demo-vault.js";
import { checkUnlockRateLimit, resetUnlockRateLimit } from "./messaging/rate-limit.js";
import { registerPasskeyHandlers } from "./messaging/passkey.js";
import {
  startPairSendExec,
  resumePairSendExecs,
  execPairSendStatus } from
"./pairSendExec.js";
import { registerAutofillHandlers } from "./messaging/autofill.js";
import { registerTotpHandlers } from "./messaging/totp.js";
import { registerMiscHandlers } from "./messaging/misc.js";
import { registerVaultHandlers } from "./messaging/vault.js";
import { registerSyncHandlers } from "./messaging/sync.js";
import { registerUnlockHandlers } from "./messaging/unlock.js";
import { registerLegacyHandlers } from "./messaging/legacy.js";
import { registerPremiumHandlers } from "./messaging/premium.js";
import { registerPassageHandlers, refreshKeylessPassageState } from "./passage.js";
import { applyEntryUpdatePatch } from "./entry-merge.js";

const PENDING_OPS_KEY = STORAGE_KEYS.PENDING_OPS;
const CUSTOM_FOLDERS_KEY = STORAGE_KEYS.CUSTOM_FOLDERS;
const STORACHA_SYNC_KEY = STORAGE_KEYS.STORACHA_SYNC;
const EXTENSION_BACKUP_KEY = STORAGE_KEYS.EXTENSION_BACKUP;
const UNLOCK_DELEGATION_KEY = STORAGE_KEYS.UNLOCK_DELEGATION;
const UNLOCK_DELEGATION_HOURS_KEY = STORAGE_KEYS.UNLOCK_DELEGATION_HOURS;
const SECRET_KEY_STORAGE = STORAGE_KEYS.SECRET_KEY;
const DEFAULT_UNLOCK_DELEGATION_HOURS = 168;
const UPLOAD_STATUS_KEY = STORAGE_KEYS.UPLOAD_STATUS;

export function applyPendingOpsToEntries(entries, ops) {
  let list = Array.isArray(entries) ? [...entries] : [];
  for (const op of ops) {
    const d = op.data || {};
    if (op.type === "delete" && d.id) list = list.filter((e) => e.id !== d.id);else
    if (op.type === "update" && d.id) {
      const idx = list.findIndex((e) => e.id === d.id);
      if (idx >= 0) list[idx] = applyEntryUpdatePatch(list[idx], d);
    } else if (op.type === "add" || op.type === "save") {
      // Preserve credential-shaped fields: passkey entries (type/rpId/
      // credentialId/keys) would otherwise be stripped when a pending op
      // replays, leaving PASSKEY_GET unable to find them again.
      const entry = {
        ...d,
        id:
        d.id ||


        stableEntryId(d),
        folder: d.folder || "identifiants",
        url: d.url || "",
        username: d.username || "",
        password: d.password || "",
        notes: d.notes || undefined,
        totpSecret: d.totpSecret || undefined,
        notesMasked: d.notesMasked || undefined,
        modifiedAt: Date.now()
      };
      const isNoteOnly =
      entry.folder === "notes" && (entry.notes || entry.username);
      if (!isNoteOnly && !entry.url && !entry.username && !entry.password)
      continue;
      const existing = list.find((e) => urlMatchesEntry(e.url, entry.url));
      if (existing && op.type === "save") {
        list = list.map((e) =>
        e.id === existing.id ?
        {
          ...e,
          folder: entry.folder,
          username: entry.username,
          password: entry.password,
          notes: entry.notes || undefined,
          totpSecret: entry.totpSecret || undefined,
          notesMasked: entry.notesMasked || undefined,
          // API-key fields (label in `title`, expiry ages) must survive a
          // save-over: they are not part of the login shape.
          ...(entry.title === undefined ? {} : { title: entry.title }),
          ...(entry.passwordMaxAgeDays === undefined
            ? {}
            : {
              passwordMaxAgeDays: entry.passwordMaxAgeDays,
              passwordChangedAt: entry.passwordChangedAt
            }),
          modifiedAt: Date.now()
        } :
        e
        );
      } else {
        list.push(entry);
      }
    }
  }
  return list;
}





















async function tryDecryptLocalBackup(password) {
  try {
    const encrypted = await getLocalBackupBlob();
    if (typeof encrypted !== "string" || encrypted.length === 0) {
      return null;
    }
    const result = await importEncryptedVault(encrypted, password);
    const entries = result?.vault?.entries;
    if (!Array.isArray(entries)) return null;

    let exportedAt = "";
    try {
      const envelope = JSON.parse(encrypted);
      exportedAt = envelope?.exportedAt ?? "";
    } catch {


    }
    return {
      entries,
      folders: result?.vault?.folders ?? [],
      exportedAt
    };
  } catch (e) {
    logger.warn(
      "[VK-bg-unlock] local backup decrypt failed (wrong password or corrupt blob):",
      e?.message || e
    );
    return null;
  }
}

/**
 * Tells whether the typed password really is the one that opens the local encrypted backup.
 *
 * On a PRF account the vault payload on IPFS is sealed with the stored secret key, so any
 * password opens the vault; the password is then cached and used to re-encrypt the local
 * backup, which silently locks the backup under a value nobody knows. The backup is the one
 * artifact a password actually protects, so it is the one that decides.
 *
 * Returns:
 *  - "absent"        no backup on this device yet: nothing to protect, nor to corrupt;
 *  - "ok"            the backup opens with this password;
 *  - "wrong-password" it exists and this password does not open it;
 *  - "unreadable"    it exists but this build cannot read it at all (format, version, cost).
 * "unreadable" must never refuse an unlock: a backup file we cannot parse would otherwise
 * lock the user out of a vault the secret key can still open.
 */
export async function checkLocalBackupPassword(password) {
  if (typeof password !== "string" || password.length === 0) return "absent";
  const blob = await getLocalBackupBlob();
  if (typeof blob !== "string" || blob.length === 0) return "absent";
  try {
    const result = await importEncryptedVault(blob, password);
    return Array.isArray(result?.vault?.entries) ? "ok" : "unreadable";
  } catch (e) {
    const msg = String(e?.message || e);
    // The Authenticated Encryption and the commitment are the only things a wrong password
    // can fail on. Anything else is the file, not the password.
    if (/commitment|invalid tag|decrypt|mot de passe/i.test(msg)) return "wrong-password";
    logger.warn(
      "[VK-bg-unlock] local backup cannot be read by this build:",
      msg.slice(0, 120)
    );
    return "unreadable";
  }
}

async function saveEntryToVault(data, mode = "save") {

  return withVaultWriteLock(() => saveEntryToVaultInner(data, mode));
}

async function saveEntryToVaultInner(data, mode = "save") {
  logger.debug("[VK-bg-save] saveEntryToVault start", {
    mode,
    hasUrl: !!data?.url,
    hasUsername: !!data?.username,
    hasPassword: !!data?.password
  });

  const sess = await chrome.storage.session.get(["vaultEntries"]);
  if (!Array.isArray(sess.vaultEntries)) {
    logger.warn("[VK-bg-save] refusing write — vault session is locked or cleared");
    return { ok: false, error: "vault-locked", savedLocal: false };
  }

  if (mode === "add" && !data?.id) {
    data = { ...data, id: stableEntryId(data) };
  }
  await appendPendingOp(mode === "add" ? "add" : "save", data);
  const ops = await getPendingOps();

  const currentEntries = sess.vaultEntries;
  const cachedPwd = await getCachedPasswordAsync();
  const updated = applyPendingOpsToEntries(currentEntries, ops);
  await chrome.storage.session.set({ vaultEntries: updated });
  await clearPendingOps();
  logger.debug("[VK-bg-save] session updated", {
    mode,
    prevCount: currentEntries.length,
    newCount: updated.length,
    hasCachedPwd: typeof cachedPwd === "string" && cachedPwd.length > 0,
    cachedPwdLen: typeof cachedPwd === "string" ? cachedPwd.length : 0
  });













  let savedLocal = false;
  if (typeof cachedPwd === "string" && cachedPwd.length > 0) {
    logger.debug("[VK-bg-save] writing immediate local backup", {
      entries: updated.length
    });
    try {
      await saveLocalBackup(updated, cachedPwd);
      const verify = await getLocalBackupBlob();
      logger.debug("[VK-bg-save] local backup written", {
        bytes: (verify ?? "").length
      });
      savedLocal = true;
    } catch (e) {
      logger.error("[VK-bg-save] local backup FAILED", e);
      throw e;
    }
  } else {
    logger.warn(
      "[VK-bg-save] NO cached password — skipping local backup. The entry will be lost if the browser/extension session ends before sync. Reason:",
      typeof cachedPwd
    );
  }













  await updatePrfCacheEntries(updated);
  scheduleBackupFromSession();




  return { ok: true, savedLocal };
}

async function updateOrDeleteEntry(data, mode) {

  return withVaultWriteLock(() => updateOrDeleteEntryInner(data, mode));
}

async function updateOrDeleteEntryInner(data, mode) {
  logger.debug("[VK-bg-save] updateOrDeleteEntry start", {
    mode,
    id: data?.id
  });
  const sess = await chrome.storage.session.get(["vaultEntries"]);
  if (!Array.isArray(sess.vaultEntries)) {
    logger.warn("[VK-bg-save] refusing write — vault session is locked or cleared", { mode });
    return { ok: false, error: "vault-locked", savedLocal: false };
  }
  await appendPendingOp(mode === "update" ? "update" : "delete", data);
  const ops = await getPendingOps();

  const currentEntries = sess.vaultEntries;
  const cachedPwd = await getCachedPasswordAsync();
  const updated = applyPendingOpsToEntries(currentEntries, ops);



  if (mode === "delete" && data?.id) {
    await recordEntryTombstones([data.id]);
  }
  await chrome.storage.session.set({ vaultEntries: updated });
  await clearPendingOps();
  logger.debug("[VK-bg-save] session updated", {
    mode,
    prevCount: currentEntries.length,
    newCount: updated.length,
    hasCachedPwd: typeof cachedPwd === "string" && cachedPwd.length > 0
  });


  let savedLocal = false;
  if (typeof cachedPwd === "string" && cachedPwd.length > 0) {
    try {
      await saveLocalBackup(updated, cachedPwd);
      logger.debug("[VK-bg-save] local backup written", { mode });
      savedLocal = true;
    } catch (e) {
      logger.error("[VK-bg-save] local backup FAILED", e);
      throw e;
    }
  } else {
    logger.warn("[VK-bg-save] NO cached password — skipping local backup", {
      mode
    });
  }

  await updatePrfCacheEntries(updated);
  scheduleBackupFromSession();

  return { ok: true, savedLocal };
}

































async function updatePrfCacheEntries(entries) {
  try {
    const r = await chrome.storage.local.get("vaultKeeperPrfCachedEntries");
    if (!r || !Array.isArray(r.vaultKeeperPrfCachedEntries)) {


      return;
    }
    await chrome.storage.local.set({
      vaultKeeperPrfCachedEntries: entries
    });
    logger.debug("[VK-bg-save] PRF cache entries updated", {
      entries: entries.length
    });
  } catch (e) {



    logger.warn("[VK-bg-save] PRF cache update failed (non-fatal):", e);
  }
}

async function refreshTabBadge(tabId, url) {
  try {
    // No credentials-count badge on the toolbar — the user rejected the
    // little numbers (BW/PP keep the toolbar badge clean too).
    chrome.action.setBadgeText({ tabId, text: "" });
  } catch {
    chrome.action.setBadgeText({ tabId, text: "" });
  }
}








export function setupMessageHandlers() {





  const dispatch = new Map();
  registerPasskeyHandlers(dispatch);
  registerAutofillHandlers(dispatch);
  registerTotpHandlers(dispatch);
  registerMiscHandlers(dispatch, { websiteRulesBundled: WEBSITE_RULES_BUNDLED });
  registerVaultHandlers(dispatch, {
    saveEntryToVault,
    updateOrDeleteEntry
  });
  registerSyncHandlers(dispatch, {
    STORACHA_SYNC_KEY,
    UPLOAD_STATUS_KEY,
    EXTENSION_BACKUP_KEY
  });
  registerUnlockHandlers(dispatch, {
    checkUnlockRateLimit,
    resetUnlockRateLimit,
    getUnlockDelegationUiStatus,
    getStoredSecretKey,
    getHiddenWalletFromPassword,
    getHiddenWalletFromSecretKey,
    getHiddenWalletLegacy,
    getChecksumAddress,
    getStoredUnlockDelegation,
    setStoredUnlockDelegation,
    formatAutosaveDelegationMessage,
    redactAddress,
    redactCid,
    cacheSecretKeyInSession,
    generateAndStoreSecretKey,
    decryptPasswordPayload,
    decryptVaultPayload,
    fetchVaultFromIpfs,
    restoreIpfsMetadata,
    scheduleIpfsUpload,
    setCachedPassword,
    getCachedPasswordAsync,
    uploadToIpfsFromExtension,
    refreshKeylessPassageState,
    tryDecryptLocalBackup,
    checkLocalBackupPassword,
    UNLOCK_DELEGATION_HOURS_KEY,
    UNLOCK_DELEGATION_KEY,
    CUSTOM_FOLDERS_KEY
  });
  registerLegacyHandlers(dispatch);
  registerPremiumHandlers(dispatch);
  registerPassageHandlers(dispatch);



  const SSO_JOIN_ORIGINS = new Set([
    "https://app.vaultkeepr.xyz",
    "https://vaultkeepr.xyz"
  ]);
  const SSO_CAP_VERIFY_URL = "https://app.vaultkeepr.xyz/api/enterprise/sso/cap-verify";

  if (chrome.runtime.onMessageExternal) {
    chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
      try {
        const origin = sender?.url ? new URL(sender.url).origin : "";
        if (!SSO_JOIN_ORIGINS.has(origin) || msg?.type !== "VK_SSO_JOIN_CAP") return false;
        const capId = typeof msg.id === "string" ? msg.id : "";
        const challenge = typeof msg.k === "string" ? msg.k : "";
        if (!capId || !challenge) {
          sendResponse({ ok: false });
          return true;
        }
        chrome.storage.session.get("vk_sso_join_k").then((d) => {
          const expected = d?.vk_sso_join_k;
          const finish = async (ok) => {
            if (!ok) {
              sendResponse({ ok: false });
              return;
            }
            try {
              await chrome.storage.session.remove("vk_sso_join_k");
            } catch {}
            let verifiedEmail = null;
            try {
              const res = await fetch(SSO_CAP_VERIFY_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: capId })
              });
              if (res.ok) {
                const data = await res.json();
                if (data.ok && typeof data.email === "string") verifiedEmail = data.email;
              }
            } catch {}
            if (verifiedEmail) {
              try {
                await chrome.storage.session.set({
                  vk_sso_verified_email: JSON.stringify({
                    email: verifiedEmail,
                    provider: "sso",
                    ts: Date.now()
                  })
                });
              } catch {}
              logger.info("[VK-bg] SSO join identity vérifiée", { provider: "sso" });
            }
            sendResponse({ ok: !!verifiedEmail, emailVerified: !!verifiedEmail });
          };
          void finish(challenge === expected);
        }).catch(() => sendResponse({ ok: false }));
        return true;
      } catch {
        return false;
      }
    });
  }




  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const originalSendResponse = sendResponse;
    sendResponse = (data) => {
      try {
        originalSendResponse(sanitizeForChromeMessage(data));
      } catch (e) {
        originalSendResponse(data);
      }
    };





    if (typeof __DEV__ !== "undefined" && __DEV__)
    logger.debug("[VK-bg] onMessage:", message.type);




    function validateContentScriptOrigin(msgUrl) {
      if (!sender.tab || !sender.tab.id || !sender.url) {
        logger.warn("[VK-bg] Rejected message from unknown origin (no tab)", message.type);
        return false;
      }

      if (msgUrl) {
        try {
          const claimed = new URL(msgUrl);
          const actual = new URL(sender.url);
          if (claimed.origin !== actual.origin) {
            logger.warn(
              "[VK-bg] Origin mismatch: claimed=%s actual=%s",
              claimed.origin,
              actual.origin
            );
            return false;
          }
        } catch {
          logger.warn("[VK-bg] Invalid URL in message:", msgUrl);
          return false;
        }
      }

      try {
        chrome.tabs.get(sender.tab.id, (tab) => {
          if (chrome.runtime.lastError || !tab) {
            logger.warn("[VK-bg] Sender tab no longer exists");
          }
        });
      } catch {
        return false;
      }
      return true;
    }


















    const AUTOSAVE_CONTENT_SCRIPT_TYPES = new Set([
    "SAVE_ENTRY", "ADD_ENTRY", "UPDATE_ENTRY", "ADD_CARD", "ADD_IDENTITY",
    "PENDING_SAVE", "PENDING_CREDENTIAL_BEFORE_UNLOAD"]
    );






    const TOS_CONTENT_SCRIPT_TYPES = new Set([
    "ANALYZE_TOS", "ANALYZE_TOS_HTML", "ASK_SLM_TOS_URL"]
    );
    const SENSITIVE_MESSAGE_TYPES = new Set([

    "FILL_LOGIN_FRAME", "FILL_IDENTITY_FRAME", "FILL_TOTP_FRAME",

    // PASSKEY_DELETE only — CREATE/GET/USE are handled by the WebAuthn bridge
    // content script (webauthn-content.ts) and are carved out below, like the
    // autosave/TOS types: the background re-validates rpId against the sender
    // origin, so a compromised content script cannot mint assertions for
    // another site.
    "PASSKEY_DELETE",

    "SIGN_UNLOCK_DELEGATION",

    "UNLOCK_FROM_IPFS", "UPLOAD_TO_IPFS", "UPLOAD_TO_STORACHA",
    "RESTORE_FROM_BACKUP", "RECOVER_FRAGMENTED", "VK_RECOVER_FROM_CID",
    "CREATE_LOCAL_VAULT", "STORE_UNLOCK_DELEGATION", "STORE_SECRET_KEY",
    "KEY_JOIN_CREATE", "KEY_JOIN_RECEIVE", "CHECK_IMPORT_KEY", "FRAGMENTED_SETUP_AUTH", "FRAGMENTED_RECOVERY_ADDRESS", "OWNER_PROOF", "FRAGMENTED_STORE_ONCHAIN",
    "PAIR_SYNC_CACHED_PASSWORD",

    "LEGACY_REGISTER", "LEGACY_REVOKE", "LEGACY_HEARTBEAT", "LEGACY_GET_CLAIMS",

    "GET_DECRYPTED_SECRET_KEY",

    "GET_CACHED_PASSWORD",
    "PASSAGE_STATE", "PASSAGE_RUN",

    "SET_BACKUP_PASSWORD", "UNLOCK_WITH_BACKUP_PASSWORD",
    "GET_BACKUP_PASSWORD_STATUS", "REMOVE_BACKUP_PASSWORD"]
    );








    const isPrivateHost = (hostname) => {
      const h = (hostname || "").toLowerCase().replace(/\.$/, "");

      if (/^\[/.test(h)) {
        const v6 = h.slice(1).split("]")[0].toLowerCase();
        if (v6 === "::1" || v6 === "0:0:0:0:0:0:0:1") return true;
        if (v6.startsWith("fe80:")) return true;
        if (v6.startsWith("fc") || v6.startsWith("fd")) return true;
        if (v6 === "::" || v6 === "0:0:0:0:0:0:0:0") return true;
        return false;
      }
      if (h === "localhost" || h.startsWith("localhost.")) return true;
      if (/(^|\.)(local|internal|home|lan|corp|intranet|home\.arpa)(\.|$)/.test(h)) return true;
      const ip = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
      if (ip) {
        const a = +ip[1],b = +ip[2],c = +ip[3],d = +ip[4];
        const valid = [a, b, c, d].every((n) => n >= 0 && n <= 255);
        if (!valid) return true;
        if (a === 127) return true;
        if (a === 10) return true;
        if (a === 172 && b >= 16 && b <= 31) return true;
        if (a === 192 && b === 168) return true;
        if (a === 169 && b === 254) return true;
        if (a === 0) return true;
        if (a === 100 && b >= 64 && b <= 127) return true;
        if (a === 198 && (b === 18 || b === 19)) return true;
        return false;
      }
      return false;
    };
    const isTosCandidateAllowed = (candidate) => {
      if (typeof candidate !== "string" || !candidate) return false;
      try {
        const u = new URL(candidate);
        if (u.username || u.password) return false;
        if (u.protocol !== "https:") return false;
        return !isPrivateHost(u.hostname);
      } catch {
        return false;
      }
    };

    // WebAuthn bridge carve-out — PASSKEY_CREATE/GET/USE arrive from the
    // webauthn-content.ts content script by design (the page-side
    // navigator.credentials shim relays them). Instead of rejecting them as
    // sensitive-from-content-script, apply the same sender-tab origin
    // backstop as the autosave path; the passkey handlers re-validate the
    // rpId against the sender origin on top of this.
    if (
    (message.type === "PASSKEY_CREATE" ||
    message.type === "PASSKEY_GET" ||
    message.type === "PASSKEY_USE") &&
    sender?.tab)
    {
      if (message?.origin && !validateContentScriptOrigin(message.origin)) {
        logger.warn("[VK-bg] Rejected passkey message (origin check):", message.type);
        sendResponse({ ok: false, error: "origin-mismatch" });
        return true;
      }
    }

    const FRAME_FILL_CONTENT_SCRIPT_TYPES = new Set([
      "FILL_LOGIN_FRAME", "FILL_IDENTITY_FRAME", "FILL_TOTP_FRAME"
    ]);
    if (FRAME_FILL_CONTENT_SCRIPT_TYPES.has(message?.type) && sender?.tab) {
      // Only our top-frame picker may relay a selection. The autofill handler
      // still resolves the actual target frame URL and checks credential origin.
      if (!chrome.runtime.id || sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
          !Number.isInteger(sender.tab.id) || !/^https?:\/\//i.test(sender.url || "") ||
          !validateContentScriptOrigin(sender.url)) {
        sendResponse({ success: false, error: "forbidden-frame-relay" });
        return true;
      }
    } else if (
    AUTOSAVE_CONTENT_SCRIPT_TYPES.has(message?.type) &&
    sender?.tab)
    {
      const claimedUrl = message?.data?.url || message?.url;
      if (!claimedUrl) {
        logger.warn("[VK-bg] Rejected autosave message without url:", message.type);
        sendResponse({ ok: false, error: "missing-url" });
        return true;
      }
      if (!validateContentScriptOrigin(claimedUrl)) {
        logger.warn("[VK-bg] Rejected autosave message (origin mismatch):", message.type);
        sendResponse({ ok: false, error: "origin-mismatch" });
        return true;
      }
    } else if (TOS_CONTENT_SCRIPT_TYPES.has(message?.type) && sender?.tab) {





      const candidates =
      message.type === "ANALYZE_TOS" ?
      Array.isArray(message?.urls) ? message.urls : [] :
      [message?.url];
      if (!candidates.length || candidates.some((u) => !isTosCandidateAllowed(u))) {
        logger.warn("[VK-bg] Rejected TOS message (candidate not allowed):", message.type);
        sendResponse({ ok: false, error: "url-not-allowed" });
        return true;
      }
    } else if (SENSITIVE_MESSAGE_TYPES.has(message?.type)) {

      if (sender?.tab) {



        if (message?.url || message?.data?.url) {
          if (!validateContentScriptOrigin(message?.url || message?.data?.url)) {
            logger.warn("[VK-bg] Rejected sensitive message (origin check):", message.type);
            sendResponse({ ok: false, error: "origin-mismatch" });
            return true;
          }
        }

        logger.warn("[VK-bg] Rejected sensitive message from content script:", message.type);
        sendResponse({ ok: false, error: "forbidden-from-content-script" });
        return true;
      }
    }






    if (message.type === "OPEN_PREMIUM_SETTINGS") {
      try {
        chrome.storage.session.set({ vkOpenPremiumOnNextOpen: true });
      } catch (_) {}
      try {
        chrome.runtime.sendMessage({ type: "OPEN_PREMIUM_SETTINGS" }).catch(() => {});
      } catch (_) {}
      try {
        chrome.action.openPopup().catch(() => {});
      } catch (_) {}
      sendResponse({ ok: true });
      return false;
    }






    if (message.type === "TAB_GO_BACK") {
      const tabId = sender?.tab?.id;
      (async () => {
        let wentBack = false;
        if (tabId != null) {
          try {
            await chrome.tabs.goBack(tabId);
            wentBack = true;
          } catch (_) {}
        }
        if (!wentBack) {
          try {
            if (tabId != null) await chrome.tabs.update(tabId, { url: "about:blank" });
          } catch (_) {}
        }
        sendResponse({ ok: true });
      })();
      return true;
    }





    if (message.type === "PHISHING_TELEMETRY") {
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        logger.warn(
          `[VK-phishing] telemetry ${message.event} host=${message.site}`
        );
      }
      sendResponse({ ok: true });
      return false;
    }



























































    if (
    message.type === "CREATE_LOCAL_VAULT" &&
    typeof message.password === "string")
    {
      (async () => {
        const pwd = message.password.trim();
        if (!pwd) {
          sendResponse({ ok: false, error: "Mot de passe requis." });
          return;
        }
        if (pwd.length < 8) {
          sendResponse({ ok: false, error: "Au moins 8 caracteres requis." });
          return;
        }
        try {

          await chrome.storage.session.clear();

          const keysToRemove = [
          "vaultKeeperPrfCredentials",
          "vaultKeeperPrfCachedEntries",
          "vaultKeeperPrfCachedPassword",
          // Per-credential PRF envelopes (see lib/prf-password-envelopes.js): stale
          // envelopes must not survive a vault reset.
          "vaultKeeperPrfPasswordEnvelopes",
          "vaultKeeperPrfCredentialTombstones",
          "vaultKeeperWcSession",
          "vaultKeeperWcUri",
          "vaultKeeperWcFragmentTxUri",
          "vaultKeeperPremiumUntil",
          "vaultKeeperPremiumUserId",
          "vaultKeeperAliasDestination",
          "vaultKeeperUnlockDelegationHours",
          "vaultKeeperCidPoll",
          "vaultKeeperLastUploadStatus",
          "vaultKeeperAutoSync",
          "vaultKeeperStorachaSync",
          "vaultKeeperPendingOps",
          "vaultKeeperExtensionBackup",
          "vaultKeeperExtensionBackup_0",
          "vaultKeeperExtensionBackup_1",
          "vaultKeeperExtensionBackup_2",
          "vaultKeeperLocalBackup",
          "vaultKeeperFragmentTxResult",
          "vaultKeeperGeneratedPasswords",
          "vaultkeeper_onboarding_done",


          "vk_never_save_sites"];


          const allLocal = await chrome.storage.local.get(null);
          const dynamicKeys = Object.keys(allLocal).filter(
            (k) =>
            k.startsWith("vaultKeeperUnlockDelegation-") ||
            k.startsWith("vaultKeeperAutosaveDelegation-") ||
            k.startsWith("vaultKeeperGeneratedPasswords_")
          );
          const wc2Keys = Object.keys(allLocal).filter((k) =>
          k.startsWith("wc2_")
          );

          await chrome.storage.local.remove([
          ...keysToRemove,
          ...dynamicKeys,
          ...wc2Keys]
          );

          await chrome.storage.local.set({ [CUSTOM_FOLDERS_KEY]: [] });
          await chrome.storage.local.remove("vaultKeeperWcSession");

          await chrome.storage.session.set({
            vaultEntries: [],
            vaultLocked: false
          });

          setCachedPassword(pwd);



          const existingSk = await getStoredSecretKey();
          if (!existingSk) {
            await generateAndStoreSecretKey();
          }

          sendResponse({ ok: true });
        } catch (e) {
          sendResponse({
            ok: false,
            error: e && (e.message || e.toString()) || "Erreur"
          });
        }
      })();
      return true;
    }


    if (typeof __DEMO__ !== "undefined" && __DEMO__ === true && message.type === "CREATE_DEMO_VAULT") {
      (async () => {
        try {
          const demo = DEMO_ENTRIES;
          const demoPwd = DEMO_VAULT_PASSWORD;

          await chrome.storage.session.clear();

          const keysToRemove = [
            "vaultKeeperPrfCredentials",
            "vaultKeeperPrfCachedEntries",
            "vaultKeeperPrfCachedPassword",
            "vaultKeeperPrfPasswordEnvelopes",
            "vaultKeeperPrfCredentialTombstones",
            "vaultKeeperWcSession",
            "vaultKeeperWcUri",
            "vaultKeeperWcFragmentTxUri",
            "vaultKeeperPremiumUntil",
            "vaultKeeperPremiumUserId",
            "vaultKeeperAliasDestination",
            "vaultKeeperUnlockDelegationHours",
            "vaultKeeperCidPoll",
            "vaultKeeperLastUploadStatus",
            "vaultKeeperAutoSync",
            "vaultKeeperStorachaSync",
            "vaultKeeperFragmentTxResult",
            "vaultkeeper_onboarding_done",
            "vk_never_save_sites"
          ];

          const allLocal = await chrome.storage.local.get(null);
          const dynamicKeys = Object.keys(allLocal).filter(
            (k) =>
            k.startsWith("vaultKeeperUnlockDelegation-") ||
            k.startsWith("vaultKeeperAutosaveDelegation-") ||
            false /* démo : ne jamais effacer les mots de passe générés */
          );

          await chrome.storage.local.remove([...keysToRemove, ...dynamicKeys]);
          await chrome.storage.local.set({ [CUSTOM_FOLDERS_KEY]: [] });

          await chrome.storage.session.set({
            vaultEntries: demo,
            vaultLocked: false
          });

          setCachedPassword(demoPwd);

          const existingSk = await getStoredSecretKey();
          if (!existingSk) {
            await generateAndStoreSecretKey();
          }

          const premiumUntil = new Date(Date.now() + 365 * 86400000).toISOString();
          const premiumKeys = {
            "vaultKeeperPremiumUntil_guest": premiumUntil,
            vaultkeeper_onboarding_done: "true"
          };

          try {
            const secretKey = await getStoredSecretKey();
            const { address, smartAccountAddress } = await initIdentityFromPassword(
              demoPwd,
              secretKey || undefined
            );
            if (address) {
              premiumKeys[`vaultKeeperPremiumUntil_${address.toLowerCase()}`] = premiumUntil;
              premiumKeys[`vaultKeeperPremiumUserId_${address.toLowerCase()}`] = "demo";
              if (smartAccountAddress) {
                premiumKeys[`vaultKeeperPremiumUntil_${smartAccountAddress.toLowerCase()}`] = premiumUntil;
              }
            }
          } catch (e) {
            logger.warn("[VK-bg] Demo premium scoping failed:", e?.message || String(e));
          }

          await chrome.storage.local.set(premiumKeys);

          sendResponse({ ok: true, entryCount: demo.length });
        } catch (e) {
          sendResponse({
            ok: false,
            error: e && (e.message || e.toString()) || "Erreur"
          });
        }
      })();
      return true;
    }

    if (message.type === "RESTORE_FROM_BACKUP" && message.password) {
      (async () => {
        try {
          const encrypted = await getLocalBackupBlob();
          if (!encrypted) {
            sendResponse({ ok: false, error: "Aucune sauvegarde locale." });
            return;
          }
          const result = await importEncryptedVault(
            encrypted,
            message.password
          );
          const entries = result?.vault?.entries ?? [];
          // A version 3 file carries the backup-password envelope: keep it on this device so
          // the backup password keeps opening the vault from the login screen after restore.
          const slotEnvelope = readRecoverySlotEnvelope(encrypted);
          if (slotEnvelope) {
            await chrome.storage.local.set({ vaultKeeperBackupRecoveryEnvelope: slotEnvelope });
          }
          await chrome.storage.session.set({
            vaultEntries: entries,
            vaultLocked: false
          });

          // A version 3 backup file can carry a recovery slot: the typed password may then be the
          // backup password, and the vault password it unlocks is the one this vault stays sealed
          // with. Caching the typed value would silently re-encrypt every later save under it.
          setCachedPassword(result?.recoveredPassword ?? message.password);






          await updatePrfCacheEntries(entries);
          await chrome.storage.session.remove("vkAutoRestoreAttempted");





          sendResponse({ ok: true, entries });
        } catch (e) {
          sendResponse({
            ok: false,
            error: e && (e.message || e.toString()) || "Décryptage échoué."
          });
        }
      })();
      return true;
    }


    if (
    message.type === "RECOVER_FRAGMENTED" &&
    message.vault &&
    message.password)
    {
      (async () => {
        try {
          const vault = message.vault;
          const entries = vault?.entries ?? [];
          const encrypted = await exportEncryptedVault(vault, message.password, (await getStoredSecretKey()) || undefined);
          await setLocalBackupBlob(encrypted);
          await chrome.storage.session.set({
            vaultEntries: entries,
            vaultLocked: false
          });

          setCachedPassword(message.password);














          await updatePrfCacheEntries(entries);



          await chrome.storage.session.remove("vkAutoRestoreAttempted");
          logger.debug(
            "[VK-bg-recover] RECOVER_FRAGMENTED: vault written, PRF cache refreshed",
            { entries: entries.length }
          );
          sendResponse({ ok: true, entries });
        } catch (e) {
          sendResponse({
            ok: false,
            error:
            e && (e.message || e.toString()) || "Erreur de persistance."
          });
        }
      })();
      return true;
    }
    if (message.type === "GET_PENDING_SAVE") {








      const run = _pendingSaveMutex.then(
        () =>
        new Promise((resolve) => {
          chrome.storage.session.get("pendingSave", (data) => {
            sendResponse({ pendingSave: (data?.pendingSave || null) });
            resolve();
          });
        })
      );
      _pendingSaveMutex = run.then(
        () => undefined,
        () => undefined
      );
      return true;
    }


    if (message.type === "CLEAR_PENDING_SAVE") {
      const run = _pendingSaveMutex.then(
        () =>
        new Promise((resolve) => {
          chrome.storage.session.remove("pendingSave", () => {
            sendResponse({ ok: true });
            resolve();
          });
        })
      );
      _pendingSaveMutex = run.then(
        () => undefined,
        () => undefined
      );
      return true;
    }





    if (message.type === "LOGIN_FORM_DETECTED") {
      const tabId = sender.tab?.id;
      if (tabId && sender.tab?.url) {
        void refreshTabBadge(tabId, sender.tab.url);
      }
      sendResponse({ ok: true });
      return true;
    }







    if (message.type === "PENDING_SAVE" && message.data) {
      (async () => {
        try {
          const { entries, locked } = await getVaultEntries();
          if (locked || !message.data.password) return;
          const all = Array.isArray(entries) ? entries : [];
          const matching = all.filter((e) =>
          urlMatchesEntry(e.url, message.data.url)
          );
          const known = matching.some(
            (e) =>
            (e.username || "").trim() ===
            (message.data.username || "").trim() &&
            (e.password || "") === (message.data.password || "")
          );
          if (!known && message.data.password.length > 0) {
            await chrome.storage.session.set({ pendingSave: message.data });
            try {
              const tabId = sender.tab?.id;
              if (tabId != null && chrome.tabs?.sendMessage) {
                chrome.tabs.sendMessage(
                  tabId,
                  { type: "PENDING_SAVE_AVAILABLE" },
                  { frameId: 0 },
                  () => { void chrome.runtime.lastError; }
                );
              }
            } catch (_) {}
          }
        } catch (_) {}
      })();
      return false;
    }


    if (message.type === "PENDING_CREDENTIAL_BEFORE_UNLOAD" && message.data) {
      (async () => {
        try {
          const { entries, locked } = await getVaultEntries();
          if (locked || !message.data.password) return;
          const all = Array.isArray(entries) ? entries : [];
          const matching = all.filter((e) =>
          urlMatchesEntry(e.url, message.data.url)
          );
          const known = matching.some(
            (e) =>
            (e.username || "").trim() ===
            (message.data.username || "").trim() &&
            (e.password || "") === (message.data.password || "")
          );
          if (!known && message.data.password.length > 0) {
            await chrome.storage.session.set({ pendingSave: message.data });
          }
        } catch (_) {}
      })();
      return false;
    }


    if (
    message.type === "STORE_UNLOCK_DELEGATION" &&
    message.address &&
    message.signature)
    {
      (async () => {
        try {
          await setStoredUnlockDelegation(message.address, message.signature);
          await chrome.storage.session.set({
            vaultKeeperCachedSignature: {
              address: message.address,
              signature: message.signature,
              ts: Date.now()
            }
          });
          logger.debug("[VK-bg] STORE_UNLOCK_DELEGATION: OK");
          sendResponse({ ok: true });
        } catch (e) {
          sendResponse({ ok: false, error: e?.message || "Erreur" });
        }
      })();
      return true;
    }













    if (message.type === "VK_EXEC_PAIR_SEND") {
      if (sender?.tab || sender?.id !== chrome.runtime.id) {
        logger.warn("[VK-bg] VK_EXEC_PAIR_SEND rejected: forbidden sender");
        sendResponse({ ok: false, error: "forbidden" });
        return true;
      }
      void startPairSendExec({
        sessionId: message.sessionId,
        expiresAt: message.expiresAt,
        apiBase: message.apiBase,
        sourcePublicKeyHex: message.sourcePublicKeyHex,
        privateKeyHex: message.privateKeyHex,
        payloadJson: message.payloadJson
      });
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === "VK_PAIR_SEND_EXEC_STATUS") {
      if (sender?.tab || sender?.id !== chrome.runtime.id) {
        sendResponse({ ok: false, error: "forbidden" });
        return true;
      }
      void execPairSendStatus(message.sessionId).then((state) => {
        sendResponse({ ok: true, state });
      });
      return true;
    }

    if (message.type === "GET_DECRYPTED_SECRET_KEY") {
      if (sender?.tab || sender?.id !== chrome.runtime.id) {
        logger.warn("[VK-bg] GET_DECRYPTED_SECRET_KEY rejected: forbidden sender");
        sendResponse({ ok: false, error: "forbidden" });
        return true;
      }
      (async () => {
        try {
          const secretKey = await getStoredSecretKey();
          sendResponse({ ok: true, secretKey: secretKey || null });
        } catch (e) {
          sendResponse({ ok: false, error: e?.message || "Erreur" });
        }
      })();
      return true;
    }






















    if (message.type === "ASK_SLM_AUTOTAG" && Array.isArray(message.entries)) {
      autoTagWithSLM(
        message.entries,
        message.lang || "en",
        (done, total) => {
          chrome.runtime.sendMessage({ type: "SLM_AUTOTAG_PROGRESS", done, total }).catch(() => {});
        }
      )
        .then((res) => sendResponse({ success: true, data: res }))
        .catch((err) => sendResponse({ success: false, error: err.message || String(err) }));
      return true;
    }

    if (message.type === "ASK_SLM_TOS") {
      analyzeTOSWithSLM(message.tosText, message.lang).
      then((res) => sendResponse({ success: true, data: res })).
      catch((err) =>
      sendResponse({ success: false, error: err.message || String(err) })
      );
      return true;
    }







    if (message.type === "ASK_SLM_TOS_URL") {
      const tosUrl = typeof message.url === "string" ? message.url : "";
      const allowed = isTosCandidateAllowed(tosUrl);
      if (!allowed) {
        logger.warn("[VK-bg] ASK_SLM_TOS_URL rejected: URL not allowed for sender");
        sendResponse({ success: false, error: "url-not-allowed" });
        return true;
      }
      analyzeTOSUrlWithSLM(tosUrl, message.lang).
      then((res) => sendResponse({ success: true, data: res })).
      catch((err) =>
      sendResponse({ success: false, error: err.message || String(err) })
      );
      return true;
    }






    if (message.type === "ANALYZE_TOS_HTML" && typeof message.html === "string") {
      const url = typeof message.url === "string" ? message.url : "";
      if (!isTosCandidateAllowed(url)) {
        sendResponse({ ok: false, error: "no valid urls" });
        return true;
      }
      try {
        const senderOrigin = sender?.url ? new URL(sender.url).origin : "";
        if (!senderOrigin || senderOrigin !== new URL(url).origin) {
          sendResponse({ ok: false, error: "origin-mismatch" });
          return true;
        }
      } catch (_) {
        sendResponse({ ok: false, error: "no valid urls" });
        return true;
      }
      const lang = message.lang || "en";
      (async () => {
        try {
          const data = await analyzeTOSHtmlWithSLM(message.html, url, lang);
          const tabId = sender?.tab?.id;
          if (tabId != null && data && typeof data.riskScore === "number") {
            try {
              const score = Math.max(0, Math.min(100, Math.round(data.riskScore)));
              chrome.action.setBadgeText({ tabId, text: String(score) });
              chrome.action.setBadgeBackgroundColor({
                tabId,
                color: score < 40 ? "#46a758" : score <= 70 ? "#f5a524" : "#e5484d"
              });
            } catch (_) {}
          }
          sendResponse({ ok: true, data });
        } catch (err) {
          logger.warn("[VK-bg] ANALYZE_TOS_HTML failed:", url, err && err.message || err);
          sendResponse({ ok: false, error: err && err.message || String(err) });
        }
      })();
      return true;
    }


    if (message.type === "ANALYZE_TOS" && Array.isArray(message.urls)) {
      const lang = message.lang || "en";


      const candidates = message.urls.filter(
        (u) => typeof u === "string" && isTosCandidateAllowed(u)
      );
      if (candidates.length === 0) {
        sendResponse({ ok: false, error: "no valid urls" });
        return true;
      }
      (async () => {
        let lastErr = null;
        for (const url of candidates) {
          try {
            const data = await analyzeTOSUrlWithSLM(url, lang);

            const tabId = sender?.tab?.id;
            if (tabId != null && data && typeof data.riskScore === "number") {
              try {
                const score = Math.max(0, Math.min(100, Math.round(data.riskScore)));
                chrome.action.setBadgeText({ tabId, text: String(score) });
                chrome.action.setBadgeBackgroundColor({
                  tabId,
                  color: score < 40 ? "#46a758" : score <= 70 ? "#f5a524" : "#e5484d"
                });
              } catch (_) {}
            }
            sendResponse({ ok: true, data });
            return;
          } catch (err) {
            lastErr = err && err.message || String(err);
            logger.warn(
              "[VK-bg] ANALYZE_TOS url failed, trying next:",
              url,
              lastErr
            );
          }
        }
        sendResponse({ ok: false, error: lastErr || "All candidates failed" });
      })();
      return true;
    }


    if (message.type === "SLM_PROGRESS") {
      console.log("[VK] [SLM] progress:", message.progress, message.received != null ? `${message.received}/${message.total}` : "");
      try {
        if (chrome.storage && chrome.storage.local) {
          const snapshot = {
            stage: message.progress,
            received: message.received,
            total: message.total,
            done: message.progress === "done",
            error: message.progress === "error" ? "download-failed" : undefined,
            ts: Date.now()
          };
          chrome.storage.local.set({ vk_tos_model_progress: snapshot });
        }
      } catch (e) {

      }
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].id) {
          chrome.tabs.sendMessage(tabs[0].id, message).catch(() => {});
        }
      });
      return false;
    }


    if (message.type === "ENSURE_TOS_MODEL") {
      prepareTosModel().
      then((r) => sendResponse({ ok: true, ...r })).
      catch((e) => sendResponse({ ok: false, error: e && e.message || "model-prep-failed" }));
      return true;
    }


    if (message.type === "TOS_MODEL_STATUS") {
      (async () => {
        try {
          const r = await prepareTosModel();

          sendResponse({ ok: true, modelReady: r.modelReady });
        } catch (e) {
          sendResponse({ ok: false, error: e && e.message || "status-failed" });
        }
      })();
      return true;
    }


    if (
    message.type === "SIGN_FOR_DELETE" &&
    message.message &&
    message.address)
    {
      sendResponse({
        error:
        "Deleting vault data is not available in the extension. Use the VaultKeepR web app."
      });
      return false;
    }


    if (
    message.type === "UPLOAD_TO_IPFS" ||
    message.type === "UPLOAD_TO_STORACHA")
    {
      (async () => {
        let pwd = message.password;
        if (message.useCachedPassword) {

          pwd = await getCachedPasswordAsync();
        }
        if (!pwd && !(await getStoredSecretKey())) {
          sendResponse({ ok: false, error: "Mot de passe requis." });
          return;
        }
        if (!message.forceOverwrite) {
          try {
            await Promise.race([
            pollCidAndSyncFromTab(),
            new Promise((_, rej) =>
            setTimeout(() => rej(new Error("pull-timeout")), 10000)
            )]
            );
          } catch (_) {}
        }
        const res = await uploadToIpfsFromExtension(pwd, {
          forceOverwrite: !!message.forceOverwrite
        });
        sendResponse(res);
      })();
      return true;
    }















    if (message.type === "FRAGMENTED_SETUP_AUTH") {
      (async () => {
        try {
          const getSaAddress = async () => {
            const sa = getIdentitySmartAccount()?.address;
            if (sa) return sa;
            try {
              const sess = await chrome.storage.session.get("vaultKeeperSAAddress");
              if (sess?.vaultKeeperSAAddress) return sess.vaultKeeperSAAddress;
            } catch {}
            try {
              const local = await chrome.storage.local.get("vaultKeeperSAAddress");
              if (local?.vaultKeeperSAAddress) return local.vaultKeeperSAAddress;
            } catch {}
            try {
              const secretKey = await getStoredSecretKey();
              if (!secretKey) return null;
              const hw = await getHiddenWalletFromSecretKey(secretKey);
              return await computeSmartAccountAddress(hw);
            } catch {
              return null;
            }
          };
          sendResponse(await fragmentedSetupAuth(getStoredSecretKey, getSaAddress, getHiddenWalletFromSecretKey));
        } catch (e) {
          logger.warn("[VK-bg] FRAGMENTED_SETUP_AUTH failed:", e?.name, e?.message);
          sendResponse({ ok: false, error: "failed" });
        }
      })();
      return true;
    }

    if (message.type === "FRAGMENTED_RECOVERY_ADDRESS") {
      (async () => {
        try {
          const getStoredAaAddress = async () => {
            try {
              const sess = await chrome.storage.session.get("vaultKeeperSAAddress");
              if (sess?.vaultKeeperSAAddress) return sess.vaultKeeperSAAddress;
            } catch {}
            try {
              const local = await chrome.storage.local.get("vaultKeeperSAAddress");
              return local?.vaultKeeperSAAddress || null;
            } catch {
              return null;
            }
          };
          sendResponse(await fragmentedRecoveryAaAddress({
            getSmartAccountAddress: async () => getIdentitySmartAccount()?.address ?? null,
            getStoredAaAddress,
            getSecretKey: getStoredSecretKey,
            signerFromKey: getHiddenWalletFromSecretKey,
            computeSmartAccountAddress
          }));
        } catch (e) {
          logger.warn("[VK-bg] FRAGMENTED_RECOVERY_ADDRESS failed:", e?.name, e?.message);
          sendResponse({ ok: false, aaAddress: null });
        }
      })();
      return true;
    }

    if (message.type === "FRAGMENTED_STORE_ONCHAIN") {
      (async () => {
        try {
          const getContractAddress = async () => {
            try {
              const res = await fetch(chrome.runtime.getURL("config.json"));
              const cfg = await res.json();
              return typeof cfg?.fragmentContractAddress === "string" ? cfg.fragmentContractAddress : "";
            } catch {
              return "";
            }
          };
          sendResponse(await fragmentedStoreOnChain(message, {
            getSecretKey: getStoredSecretKey,
            signerFromKey: getHiddenWalletFromSecretKey,
            getContractAddress,
            getApiBase: getApiOrigin
          }));
        } catch (e) {
          logger.warn("[VK-bg] FRAGMENTED_STORE_ONCHAIN failed:", e?.name, e?.message);
          sendResponse({ ok: false, error: "failed" });
        }
      })();
      return true;
    }

    // The popup asks a proof for its cloud calls: only the actions in popup-proof.js, only for the session account.
    if (message.type === "OWNER_PROOF") {
      (async () => {
        try {
          sendResponse(await popupOwnerProof(String(message.address || ""), String(message.action || ""), ownerProofOrNull));
        } catch (e) {
          logger.warn("[VK-bg] OWNER_PROOF failed:", e?.name, e?.message);
          sendResponse({ ok: false, error: "failed" });
        }
      })();
      return true;
    }
    if (message.type === "KEY_JOIN_CREATE") {
      (async () => {
        try {
          sendResponse(await keyJoinCreate());
        } catch (e) {
          logger.warn("[VK-bg] KEY_JOIN_CREATE handler failed:", e?.name, e?.message);
          sendResponse({ ok: false, error: "failed" });
        }
      })();
      return true;
    }
    if (message.type === "KEY_JOIN_RECEIVE") {
      (async () => {
        try {
          sendResponse(await keyJoinReceive(message.code));
        } catch {
          sendResponse({ ok: false, error: "failed" });
        }
      })();
      return true;
    }
    if (message.type === "CHECK_IMPORT_KEY") {
      (async () => {
        try {
          sendResponse({ ok: true, decision: await checkImportKey(message.fileKey) });
        } catch {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }
    if (message.type === "STORE_SECRET_KEY" && typeof message.secretKey === "string") {
      (async () => {
        try {
          const stored = await cacheSecretKeyInSession(message.secretKey);
          sendResponse(stored ? { ok: true } : { ok: false });
          if (!stored) {
            // Diagnosis only: the shape of the refused key and the last four digits of the address
            // each value would give. No key value is logged. Sent as one string so every browser shows it.
            try {
              const shapeOf = (v) => {
                let json = null;
                try { json = JSON.parse(v); } catch (e) { json = null; }
                return {
                  length: v.length,
                  startsWithBrace: v.startsWith("{"),
                  jsonFields: json && typeof json === "object"
                    ? Object.fromEntries(Object.entries(json).map(([k, x]) => [k, typeof x === "string" ? "string:" + x.length : typeof x]))
                    : null,
                };
              };
              const tailOf = async (v) => (await getHiddenWalletFromSecretKey(v)).address.toLowerCase().slice(-4);
              const stock = await chrome.storage.local.get("vaultKeeperSecretKey");
              const rawStored = stock.vaultKeeperSecretKey;
              const summary = {
                refused: shapeOf(message.secretKey),
                refusedAddressTail: await tailOf(message.secretKey),
                stored: typeof rawStored === "string" ? shapeOf(rawStored) : typeof rawStored,
                storedAddressTail: typeof rawStored === "string" ? await tailOf(rawStored) : null,
              };
              logger.warn("[VK-bg] refused key diagnosis: " + JSON.stringify(summary));
            } catch (e) {
              logger.warn("[VK-bg] refused key diagnosis failed: " + (e && e.name));
            }
          }
        } catch (e) {
          logger.warn("[VK-bg] STORE_SECRET_KEY failed:", e);
          sendResponse({ ok: false });
        }
      })();
      return true;
    }






    if (message.type === "GET_SA_ADDRESS") {
      (async () => {
        try {
          if (typeof globalThis.__bg?.getIdentitySmartAccount === "function") {
            const sa = globalThis.__bg.getIdentitySmartAccount();
            if (sa?.address) {
              sendResponse({ address: sa.address });
              return;
            }
          }
          const sess = await chrome.storage.session.get([
          "vaultKeeperSAAddress"]
          );
          sendResponse({ address: sess.vaultKeeperSAAddress || null });
        } catch {
          sendResponse({ address: null });
        }
      })();
      return true;
    }









    if (message.type === "GET_CACHED_PASSWORD") {
      if (sender?.tab || sender?.id !== chrome.runtime.id) {
        logger.warn("[VK-bg] GET_CACHED_PASSWORD rejected: forbidden sender");
        sendResponse({ ok: false, error: "forbidden" });
        return true;
      }
      (async () => {
        try {
          const pwd = await getCachedPasswordAsync();
          sendResponse({ ok: true, password: pwd || null });
        } catch (e) {
          sendResponse({ ok: false, error: e?.message || "Erreur" });
        }
      })();
      return true;
    }







    if (message.type === "GET_IDENTITY") {
      (async () => {
        try {
          const pwd = await getCachedPasswordAsync();
          const sessionSk = await getStoredSecretKey();
          if (!pwd && !sessionSk) {
            try {
              const keys = await chrome.storage.session.get(null);
              logger.warn(
                "[VK-bg] GET_IDENTITY locked — no cached password.",
                "persistSession=", isPersistSession(),
                "sessionKeys=", Object.keys(keys || {}).join(",")
              );
            } catch {}
            sendResponse({ ok: false, error: "locked" });
            return;
          }
          const { address, smartAccountAddress } = pwd ?
          await initIdentityFromPassword(
            pwd,
            sessionSk || undefined
          ) :
          await initIdentityFromSigner(
            await getHiddenWalletFromSecretKey(sessionSk),
            "passkey"
          );

          if (smartAccountAddress) {
            try {
              await chrome.storage.session.set({
                vaultKeeperSAAddress: smartAccountAddress
              });
              await chrome.storage.local.set({
                vaultKeeperSAAddress: smartAccountAddress
              });
            } catch {}
          }
          if (address) {
            try {
              await chrome.storage.session.set({
                vaultKeeperWalletAddress: String(address).toLowerCase()
              });
              await chrome.storage.local.set({
                vaultKeeperWalletAddress: String(address).toLowerCase()
              });
            } catch {}
          }
          sendResponse({ ok: true, address, smartAccountAddress });
        } catch (e) {
          logger.warn("[VK-bg] GET_IDENTITY failed:", e?.message || String(e));
          sendResponse({ ok: false, error: e?.message || "identity-failed" });
        }
      })();
      return true;
    }





    if (message.type === "SET_PERSIST_SESSION") {
      setPersistSession(message.enabled === true);
      sendResponse({ ok: true });
      return true;
    }




    if (message.type === "CLEAR_PERSISTED_PASSWORD") {
      (async () => {
        try {
          await clearPersistedPassword();
          sendResponse({ ok: true });
        } catch (e) {
          sendResponse({ ok: false, error: e?.message || "Erreur" });
        }
      })();
      return true;
    }




















    const dispatched = dispatch.get(message.type);
    if (dispatched) {
      return dispatched(message, sender, sendResponse);
    }

    return false;
  });


  chrome.runtime.onMessage.addListener((message, sender) => {
    if (message.type === "VAULT_DECRYPT_RESULT") {
      if (message.error) return;
      const entries = message.entries;
      const folders = Array.isArray(message.folders) ? message.folders : [];
      if (Array.isArray(entries)) {
        chrome.storage.session.set({
          vaultEntries: entries,
          vaultLocked: false
        });
        chrome.storage.local.set({ [CUSTOM_FOLDERS_KEY]: folders });
      }
    }
  });


  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === "loading" || changeInfo.url) {
      chrome.action.setBadgeText({ tabId, text: "" });
    }
  });

  void resumePairSendExecs();

  logger.debug("[VK-bg] Message handlers initialized");
}
