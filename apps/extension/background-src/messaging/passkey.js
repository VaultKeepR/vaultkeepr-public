









import "../argon2-provider.js";
import {
  generatePasskeyKeyPair,
  generateCredentialId,
  buildAuthDataForCreate,
  buildAuthDataForGet,
  buildAttestationObject,
  publicKeyToSpki,
  toBase64Url,
  signPasskeyAssertion,
  hexToBytes,
  bytesToHex,
  importEncryptedVault } from
"@vaultkeepr/core";
import {
  isPrfEncryptedBlob,
  decryptPasswordFromPrf,
  encryptPasswordForPrf } from
"../../lib/prf-password-crypto.js";
import {
  PRF_ENVELOPES_STORAGE_KEY,
  sanitizeEnvelopeMap,
  upsertEnvelope,
  removeEnvelope,
  resolvePrfCachedPassword } from
"../../lib/prf-password-envelopes.js";
import { scheduleIpfsUpload, pollCidAndSyncFromTab, scheduleBackupFromSession, saveLocalBackup } from "../vault-sync.js";
import { getLocalBackupBlob, setCachedPassword, getCachedPasswordAsync, getStoredSecretKey, appendPendingOp, getPendingOps, clearPendingOps } from "../storage.js";
import { withVaultWriteLock } from "../vault-write-lock.js";
import { applyPendingOpsToEntries } from "../messaging.js";
import { checkUnlockRateLimit, resetUnlockRateLimit } from "./rate-limit.js";
import { logger } from "@vaultkeepr/logger";









const PRF_ENVELOPE_MISMATCH_ERROR =
"No stored PRF password envelope matches this passkey. Unlock once with your master password, then re-enroll the passkey in Settings.";


const PRF_CREDENTIAL_TOMBSTONES_KEY = "vaultKeeperPrfCredentialTombstones";


function sanitizePrfCredentialTombstones(raw) {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : {};
}

function getExtensionCanonicalRpId() {
  try {
    const id = chrome?.runtime?.id;
    return typeof id === "string" && id.length > 0
      ? `chrome-extension://${id}`
      : undefined;
  } catch {
    return undefined;
  }
}

function markPrfCredentialSuccess(cred) {
  const now = new Date().toISOString();
  cred.lastUsedAt = now;
  // Legacy marker written by older builds after NotAllowedError; kept for cleanup only.
  cred.unavailableAt = null;
  const rpId = getExtensionCanonicalRpId();
  if (rpId) cred.rpId = rpId;
}


/*
 * Per-credential PRF envelopes. A cached password can only be sealed for the credential
 * whose PRF output opens the vault, so each enrolled passkey gets its own envelope. The
 * legacy single blob is kept readable and is still updated for older readers.
 */
async function getPrfEnvelopeMap() {
  try {
    const stored = await chrome.storage.local.get(
      PRF_ENVELOPES_STORAGE_KEY
    );
    return sanitizeEnvelopeMap(stored?.[PRF_ENVELOPES_STORAGE_KEY]);
  } catch {
    return {};
  }
}

async function savePrfEnvelope(credentialId, blob) {
  if (!credentialId || !isPrfEncryptedBlob(blob)) return;
  const map = upsertEnvelope(
    await getPrfEnvelopeMap(),
    credentialId,
    blob
  );
  await chrome.storage.local.
  set({ [PRF_ENVELOPES_STORAGE_KEY]: map }).
  catch(() => {});
}

/**
 * Seal a known plaintext vault password for one credential, verify the envelope opens
 * again, then persist it. Returns the plaintext so callers keep their old flow.
 */
async function sealPrfCachedPassword(password, prfKey, credentialId) {
  const encrypted = await encryptPasswordForPrf(
    password,
    prfKey,
    credentialId
  );
  const check = await decryptPasswordFromPrf(
    encrypted,
    prfKey,
    credentialId
  );
  if (check !== password) {
    throw new Error("PRF password envelope self-check failed");
  }
  await savePrfEnvelope(credentialId, encrypted);
  await chrome.storage.local.
  set({ vaultKeeperPrfCachedPassword: encrypted }).
  catch(() => {});
  await chrome.storage.session.
  set({ vaultKeeperPrfCachedPassword: encrypted }).
  catch(() => {});
  return password;
}

/**
 * Resolve the cached vault password with the PRF output of the credential the user
 * actually used. `sealed` tells the caller whether a decryption already proved the
 * password, so no extra sealing is needed.
 */
async function resolveUnlockedPasswordFromPrf(prfKey, credentialId) {
  const envelopes = await getPrfEnvelopeMap();
  const legacyCandidates = [];
  let plaintextCached = null;

  const sessionPw = await chrome.storage.session.get(
    "vaultKeeperPrfCachedPassword"
  );
  const sessionValue = sessionPw?.vaultKeeperPrfCachedPassword;
  if (isPrfEncryptedBlob(sessionValue)) {
    legacyCandidates.push(sessionValue);
  } else if (typeof sessionValue === "string" && sessionValue) {
    plaintextCached = sessionValue;
  }

  if (legacyCandidates.length === 0 && !plaintextCached) {
    const localPw = await chrome.storage.local.get(
      "vaultKeeperPrfCachedPassword"
    );
    const localValue = localPw?.vaultKeeperPrfCachedPassword;
    if (isPrfEncryptedBlob(localValue)) {
      legacyCandidates.push(localValue);
      await chrome.storage.session.
      set({ vaultKeeperPrfCachedPassword: localValue }).
      catch(() => {});
    } else if (typeof localValue === "string" && localValue) {
      plaintextCached = localValue;
    }
  }

  const resolved = await resolvePrfCachedPassword({
    envelopes,
    legacyCandidates,
    prfKey,
    credentialId
  });

  if (resolved.password) {
    if (resolved.kid && resolved.blob) {
      await savePrfEnvelope(resolved.kid, resolved.blob);
    }
    return {
      password: resolved.password,
      kid: resolved.kid,
      sealed: true,
      attempted: resolved.attempted
    };
  }

  if (plaintextCached) {
    // A plaintext password in the session already unlocked this vault; re-seal it for
    // the presented credential instead of failing on stored envelopes.
    return {
      password: plaintextCached,
      kid: null,
      sealed: false,
      attempted: resolved.attempted
    };
  }

  if (resolved.attempted > 0) {
    // Stored material exists and none of it opens with this PRF output: fail closed
    // instead of unlocking on the cached entry list alone.
    return {
      password: null,
      kid: null,
      sealed: false,
      attempted: resolved.attempted
    };
  }

  return { password: null, kid: null, sealed: false, attempted: 0 };
}

async function syncFromIpfsAfterPrfUnlock(timeoutMs = 6000) {
  try {
    await Promise.race([
    pollCidAndSyncFromTab({ manual: true }),
    new Promise((_, rej) =>
    setTimeout(() => rej(new Error("prf-sync-timeout")), timeoutMs)
    )]
    );
  } catch (e) {
    logger.debug("[VK-bg] PRF unlock IPFS sync skipped:", e?.message);
  }
  try {
    const sess = await chrome.storage.session.get("vaultEntries");
    return Array.isArray(sess?.vaultEntries) ? sess.vaultEntries : null;
  } catch {
    return null;
  }
}










function isRpIdAllowedForOrigin(rpId, hostname) {
  try {
    const rp = (rpId || "").toLowerCase().replace(/^www\./, "");
    const host = (hostname || "").toLowerCase().replace(/^www\./, "");
    if (!rp || !host) return false;
    return host === rp || host.endsWith("." + rp);
  } catch {
    return false;
  }
}

function getSenderHostname(sender, fallbackOrigin) {
  try {
    const tabUrl = sender?.tab?.url || sender?.url;
    if (tabUrl && /^https?:/i.test(tabUrl)) return new URL(tabUrl).hostname;
  } catch {}
  try {
    if (fallbackOrigin && /^https?:/i.test(fallbackOrigin)) {
      return new URL(fallbackOrigin).hostname;
    }
  } catch {}
  return "";
}








let _passkeyMutex = Promise.resolve();
function withPasskeyLock(fn) {
  const run = _passkeyMutex.then(fn, fn);
  _passkeyMutex = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}


async function persistPasskeyWrite(newEntry) {
  await withVaultWriteLock(async () => {
    await appendPendingOp("add", newEntry);
    const ops = await getPendingOps();
    const sess = await chrome.storage.session.get(["vaultEntries"]);
    const currentEntries = Array.isArray(sess?.vaultEntries) ?
    sess.vaultEntries :
    [];
    const updated = applyPendingOpsToEntries(currentEntries, ops);
    await chrome.storage.session.set({ vaultEntries: updated });
    await clearPendingOps();
    const cachedPwd = await getCachedPasswordAsync();
    if (typeof cachedPwd === "string" && cachedPwd.length > 0) {
      await saveLocalBackup(updated, cachedPwd);
    }
  });
  scheduleBackupFromSession();
}

async function persistVaultEntries(updatedEntries) {
  await withVaultWriteLock(async () => {
    await chrome.storage.session.set({ vaultEntries: updatedEntries });
    const cachedPwd = await getCachedPasswordAsync();
    if (typeof cachedPwd === "string" && cachedPwd.length > 0) {
      await saveLocalBackup(updatedEntries, cachedPwd);
    }
  });
  scheduleBackupFromSession();
}





export function registerPasskeyHandlers(dispatch) {

  dispatch.set("PASSKEY_CREATE", (message, sender, sendResponse) => {
    withPasskeyLock(async () => {
      try {
        const {
          rpId,
          rpName,
          userId,
          userName,
          userDisplayName,
          challenge,
          origin,
          excludeCredentials
        } = message;
        if (!rpId || !userName || !challenge) {
          sendResponse({ ok: false, error: "Missing required fields" });
          return;
        }


        if (!isRpIdAllowedForOrigin(rpId, getSenderHostname(sender, origin))) {
          logger.warn("[VK-bg] PASSKEY_CREATE rejected: rpId not allowed for origin");
          sendResponse({ ok: false, error: "SecurityError: rpId does not match origin" });
          return;
        }

        const { vaultLocked } =
        await chrome.storage.session.get("vaultLocked");
        if (vaultLocked) {
          sendResponse({ ok: false, error: "Vault is locked" });
          return;
        }




        if (Array.isArray(excludeCredentials) && excludeCredentials.length > 0) {
          const data0 = await chrome.storage.session.get("vaultEntries");
          const existing = Array.isArray(data0?.vaultEntries) ? data0.vaultEntries : [];
          const excludedIds = new Set(excludeCredentials.map((c) => c.id));
          const dup = existing.find(
            (e) => e.type === "passkey" && e.rpId === rpId && excludedIds.has(e.credentialId)
          );
          if (dup) {
            sendResponse({
              ok: false,
              error: "InvalidStateError: A passkey for this account already exists"
            });
            return;
          }
        }

        const keyPair = generatePasskeyKeyPair();
        const credentialId = generateCredentialId();
        const credentialIdB64 = toBase64Url(credentialId);

        const authData = buildAuthDataForCreate(
          rpId,
          credentialId,
          keyPair.publicKeyCose,
          0
        );

        const attestationObject = buildAttestationObject(authData);

        const clientData = JSON.stringify({
          type: "webauthn.create",
          challenge: challenge,
          origin: origin,
          crossOrigin: false
        });
        const clientDataJSON = new TextEncoder().encode(clientData);

        const passkeyEntry = {
          id: crypto.randomUUID(),
          type: "passkey",
          rpId,
          rpName: rpName || rpId,
          userName,
          userDisplayName: userDisplayName || userName,
          userId,
          credentialId: credentialIdB64,
          privateKeyHex: bytesToHex(keyPair.privateKey),
          publicKeyHex: bytesToHex(keyPair.publicKey),
          algorithm: -7,
          counter: 0,
          createdAt: new Date().toISOString(),
          transports: ["internal"],
          url: rpId,
          folder: "passkeys",
          username: userName,
          password: ""
        };

        // persistPasskeyWrite stages a pending "add" op and replays it over
        // the session entries (applyPendingOpsToEntries preserves the
        // passkey-shaped fields, so the entry stays findable by PASSKEY_GET).
        await persistPasskeyWrite(passkeyEntry);

        scheduleIpfsUpload();

        logger.debug(`[VK-bg] Passkey created for ${rpId} (${userName})`);

        sendResponse({
          ok: true,
          credentialId: credentialIdB64,
          attestationObject: toBase64Url(attestationObject),
          clientDataJSON: toBase64Url(clientDataJSON),
          publicKey: toBase64Url(keyPair.publicKey),
          publicKeySpki: toBase64Url(publicKeyToSpki(keyPair.publicKey)),
          authenticatorData: toBase64Url(authData),
          transports: ["internal"]
        });
      } catch (e) {
        logger.error("[VK-bg] PASSKEY_CREATE error:", e);
        sendResponse({
          ok: false,
          error: e?.message || "Failed to create passkey"
        });
      }
    });
    return true;
  });


  dispatch.set("PASSKEY_GET", (message, sender, sendResponse) => {
    withPasskeyLock(async () => {
      try {
        const { rpId, credentialId, challenge, origin, allowCredentials } = message;
        if (!rpId || !credentialId || !challenge) {
          sendResponse({ ok: false, error: "Missing required fields" });
          return;
        }


        if (!isRpIdAllowedForOrigin(rpId, getSenderHostname(sender, origin))) {
          logger.warn("[VK-bg] PASSKEY_GET rejected: rpId not allowed for origin");
          sendResponse({ ok: false, error: "SecurityError: rpId does not match origin" });
          return;
        }

        const { vaultLocked } =
        await chrome.storage.session.get("vaultLocked");
        if (vaultLocked) {
          sendResponse({ ok: false, error: "Vault is locked" });
          return;
        }

        const data = await chrome.storage.session.get("vaultEntries");
        const entries = Array.isArray(data?.vaultEntries) ?
        data.vaultEntries :
        [];
        const passkey = entries.find(
          (e) =>
          e.type === "passkey" &&
          e.credentialId === credentialId &&
          e.rpId === rpId
        );

        if (!passkey) {
          sendResponse({ ok: false, error: "Passkey not found" });
          return;
        }




        if (Array.isArray(allowCredentials) && allowCredentials.length > 0) {
          const allowedIds = new Set(allowCredentials.map((c) => c.id));
          if (!allowedIds.has(passkey.credentialId)) {
            sendResponse({ ok: false, error: "Passkey not allowed" });
            return;
          }
        }

        // Cloud-style : counter 0 (les RPs sautent la vérification si 0/0) ;
        // un compteur par appareil casse les autres appareils (régression).
        const authData = buildAuthDataForGet(
          rpId,
          0,
          message.userVerification || "preferred"
        );

        const clientData = JSON.stringify({
          type: "webauthn.get",
          challenge: challenge,
          origin: origin,
          crossOrigin: false
        });
        const clientDataJSON = new TextEncoder().encode(clientData);
        const clientDataHash = new Uint8Array(
          await crypto.subtle.digest("SHA-256", clientDataJSON)
        );

        const privateKey = hexToBytes(passkey.privateKeyHex);
        const signature = signPasskeyAssertion(
          privateKey,
          authData,
          clientDataHash
        );

        const updatedEntries = entries.map((e) =>
          e.id === passkey.id ? { ...e, counter: 0, lastUsedAt: new Date().toISOString() } : e
        );
        await persistVaultEntries(updatedEntries);

        scheduleIpfsUpload();

        logger.debug(`[VK-bg] Passkey auth for ${rpId} (counter: 0)`);

        sendResponse({
          ok: true,
          credentialId: passkey.credentialId,
          authenticatorData: toBase64Url(authData),
          clientDataJSON: toBase64Url(clientDataJSON),
          signature: toBase64Url(signature),
          userHandle: passkey.userId || null
        });
      } catch (e) {
        logger.error("[VK-bg] PASSKEY_GET error:", e);
        sendResponse({
          ok: false,
          error: e?.message || "Failed to authenticate"
        });
      }
    });
    return true;
  });


  dispatch.set("PASSKEY_CHECK_AVAILABLE", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const { rpId, allowCredentials } = message;
        if (!rpId) {
          sendResponse({ ok: false, passkeys: [] });
          return;
        }

        const { vaultLocked } =
        await chrome.storage.session.get("vaultLocked");
        if (vaultLocked) {
          sendResponse({ ok: false, passkeys: [] });
          return;
        }

        const data = await chrome.storage.session.get("vaultEntries");
        const entries = Array.isArray(data?.vaultEntries) ?
        data.vaultEntries :
        [];

        let passkeys = entries.filter(
          (e) => e.type === "passkey" && e.rpId === rpId
        );

        if (allowCredentials && allowCredentials.length > 0) {
          const allowedIds = new Set(allowCredentials.map((c) => c.id));
          passkeys = passkeys.filter((p) => allowedIds.has(p.credentialId));
        }

        sendResponse({
          ok: passkeys.length > 0,
          passkeys: passkeys.map((p) => ({
            credentialId: p.credentialId,
            userName: p.userName,
            userDisplayName: p.userDisplayName
          }))
        });
      } catch (e) {
        sendResponse({ ok: false, passkeys: [] });
      }
    })();
    return true;
  });


  dispatch.set("PASSKEY_DELETE", (message, _sender, sendResponse) => {
    withPasskeyLock(async () => {
      try {
        const { credentialId } = message;
        if (!credentialId) {
          sendResponse({ ok: false, error: "Missing credential ID" });
          return;
        }

        const data = await chrome.storage.session.get("vaultEntries");
        const entries = Array.isArray(data?.vaultEntries) ?
        data.vaultEntries :
        [];
        const updated = entries.filter(
          (e) => !(e.type === "passkey" && e.credentialId === credentialId)
        );

        if (updated.length === entries.length) {
          sendResponse({ ok: false, error: "Passkey not found" });
          return;
        }

        await chrome.storage.session.set({ vaultEntries: updated });
        logger.debug(
          `[VK-bg] Passkey deleted: ${credentialId.slice(0, 8)}...`
        );
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({
          ok: false,
          error: e?.message || "Failed to delete passkey"
        });
      }
    });
    return true;
  });


  dispatch.set("PASSKEY_USE", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const { passkeyId, rpId, challenge, origin } = message;
        if (!passkeyId || !rpId) {
          sendResponse({ ok: false, error: "Missing passkey or rpId" });
          return;
        }

        if (!isRpIdAllowedForOrigin(rpId, getSenderHostname(sender, origin))) {
          logger.warn("[VK-bg] PASSKEY_USE rejected: rpId not allowed for origin");
          sendResponse({ ok: false, error: "SecurityError: rpId does not match origin" });
          return;
        }

        const { vaultLocked } = await chrome.storage.session.get("vaultLocked");
        if (vaultLocked) {
          sendResponse({ ok: false, error: "Vault is locked" });
          return;
        }
        const data = await chrome.storage.session.get("vaultEntries");
        const entries = Array.isArray(data?.vaultEntries) ? data.vaultEntries : [];
        const passkey = entries.find(
          (e) => e.type === "passkey" && e.credentialId === passkeyId && e.rpId === rpId
        );
        if (!passkey) {
          sendResponse({ ok: false, error: "Passkey not found" });
          return;
        }
        // Cloud-style : counter 0 (les RPs sautent la vérification si 0/0) ;
        // un compteur par appareil casse les autres appareils (régression).
        const authData = buildAuthDataForGet(rpId, 0, message.userVerification || "preferred");
        const clientData = JSON.stringify({
          type: "webauthn.get",
          challenge: challenge || "",
          origin: origin || "",
          crossOrigin: false
        });
        const clientDataJSON = new TextEncoder().encode(clientData);
        const clientDataHash = new Uint8Array(
          await crypto.subtle.digest("SHA-256", clientDataJSON)
        );
        const privateKey = hexToBytes(passkey.privateKeyHex);
        const signature = signPasskeyAssertion(privateKey, authData, clientDataHash);
        const updatedEntries = entries.map((e) =>
        e.id === passkey.id ? { ...e, counter: 0, lastUsedAt: new Date().toISOString() } : e
        );
        await chrome.storage.session.set({ vaultEntries: updatedEntries });
        scheduleIpfsUpload();
        sendResponse({
          ok: true,
          credentialId: passkey.credentialId,
          authenticatorData: toBase64Url(authData),
          clientDataJSON: toBase64Url(clientDataJSON),
          signature: toBase64Url(signature),
          userHandle: passkey.userId || null
        });
      } catch (e) {
        logger.error("[VK-bg] PASSKEY_USE error:", e);
        sendResponse({ ok: false, error: e?.message || "Failed to use passkey" });
      }
    })();
    return true;
  });


  dispatch.set("PASSKEY_CANCEL", (message, _sender, sendResponse) => {
    sendResponse({ ok: true, cancelled: true });
    return true;
  });


  dispatch.set("PASSKEY_PRF_ENROLL", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const { credentialId, prfSalt, authenticatorType, deviceName, replaceCredentialIds } =
        message;
        if (!credentialId || !prfSalt) {
          sendResponse({
            ok: false,
            error: "Missing credential ID or PRF salt"
          });
          return;
        }


        const cachedPassword = await getCachedPasswordAsync();
        if (!cachedPassword) {
          sendResponse({
            ok: false,
            error: "Vault must be unlocked to enroll passkey"
          });
          return;
        }

        // An envelope sealed without the credential's PRF output is unopenable, and it used
        // to overwrite the working cache of every other passkey. Refuse instead.
        if (
        typeof message.prfKey !== "string" ||
        message.prfKey.length === 0)
        {
          sendResponse({
            ok: false,
            error:
            "Passkey enrollment requires this passkey's PRF output. Unlock the vault, then retry the enrollment."
          });
          return;
        }

        const existing =
        (await chrome.storage.local.get("vaultKeeperPrfCredentials")).
        vaultKeeperPrfCredentials || [];
        const storedTombstoneData = await chrome.storage.local.get(
          PRF_CREDENTIAL_TOMBSTONES_KEY
        );
        const existingTombstones = sanitizePrfCredentialTombstones(
          storedTombstoneData?.[PRF_CREDENTIAL_TOMBSTONES_KEY]
        );
        const newCred = {
          credentialId,
          prfSalt,
          rpId: getExtensionCanonicalRpId(),
          authenticatorType: authenticatorType || "platform",
          deviceName: deviceName || "Unknown device",
          createdAt: new Date().toISOString(),
          lastUsedAt: null,
          unavailableAt: null,
          passwordHash: bytesToHex(
            new Uint8Array(
              await crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(cachedPassword)
              )
            )
          )
        };

        const replaceIds = Array.isArray(replaceCredentialIds)
          ? replaceCredentialIds.filter((id) => typeof id === "string" && id && id !== credentialId)
          : [];
        const updated = existing.filter(
          (c) => c && c.credentialId !== credentialId && !replaceIds.includes(c.credentialId)
        );
        updated.push(newCred);
        const nextTombstones = { ...existingTombstones };
        const replacedAt = Date.now();
        for (const oldId of replaceIds) nextTombstones[oldId] = replacedAt;
        delete nextTombstones[credentialId];
        const credentialWrites = { vaultKeeperPrfCredentials: updated };
        if (
        replaceIds.length > 0 ||
        Object.keys(existingTombstones).length > 0)
        {
          credentialWrites[PRF_CREDENTIAL_TOMBSTONES_KEY] = nextTombstones;
        }
        await chrome.storage.local.set(credentialWrites);

        const sessionVault = await chrome.storage.session.get([
        "vaultEntries"]
        );
        const entriesToCache = Array.isArray(sessionVault?.vaultEntries) ?
        sessionVault.vaultEntries :
        [];
        const encryptedPwd = await encryptPasswordForPrf(
          cachedPassword,
          message.prfKey,
          credentialId
        );
        const enrollCheck = await decryptPasswordFromPrf(
          encryptedPwd,
          message.prfKey,
          credentialId
        );
        if (enrollCheck !== cachedPassword) {
          sendResponse({
            ok: false,
            error: "PRF password envelope self-check failed"
          });
          return;
        }
        // One envelope per credential: enrolling a second passkey must never re-seal or
        // replace the envelope the existing passkey unlocks with.
        await savePrfEnvelope(credentialId, encryptedPwd);
        if (replaceIds.length > 0) {
          let envelopeMap = await getPrfEnvelopeMap();
          for (const oldId of replaceIds) envelopeMap = removeEnvelope(envelopeMap, oldId);
          await chrome.storage.local
            .set({ [PRF_ENVELOPES_STORAGE_KEY]: envelopeMap })
            .catch(() => {});
        }
        await chrome.storage.session.set({
          vaultKeeperPrfCachedEntries: entriesToCache,
          vaultKeeperPrfCachedPassword: encryptedPwd
        });
        await chrome.storage.local.
        set({ vaultKeeperPrfCachedPassword: encryptedPwd }).
        catch(() => {});
        // The unlock path after a browser reload reads the cached entry list from local
        // storage. Seeding it here keeps a freshly enrolled passkey usable after reload
        // even before the next password unlock.
        if (entriesToCache.length > 0) {
          await chrome.storage.local.
          set({ vaultKeeperPrfCachedEntries: entriesToCache }).
          catch(() => {});
        }
        logger.debug(
          `[VK-bg] PRF credential enrolled + ${entriesToCache.length} entries cached (with password)`
        );
        scheduleIpfsUpload();
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || "Enrollment failed" });
      }
    })();
    return true;
  });


  async function restorePasswordlessPrfPassword(prfKey, credentialId) {
    try {
      const secretKey = await getStoredSecretKey();
      const smartAccount = await import("@vaultkeepr/smart-account");
      if (!secretKey) throw new Error("No secret key on this device.");
      const owner = await smartAccount.getOwnerFromPassword(prfKey, secretKey);
      const localState = await chrome.storage.local.get([
        "vaultKeeperVaultMode",
        "vaultKeeperWalletAddress",
        "vaultKeeperSAAddress"
      ]);
      let trusted = false;
      if (localState.vaultKeeperVaultMode === "prf-only") {
        trusted = true;
      } else if (
        typeof localState.vaultKeeperWalletAddress === "string" &&
        localState.vaultKeeperWalletAddress.toLowerCase() ===
        owner.address.toLowerCase()
      ) {
        trusted = true;
      } else if (typeof localState.vaultKeeperSAAddress === "string") {
        try {
          const sa = await smartAccount.computeSmartAccountAddress(owner);
          trusted =
          sa.toLowerCase() ===
          localState.vaultKeeperSAAddress.toLowerCase();
        } catch (e) {
          logger.debug(
            "[VK-bg] SA address check failed:",
            e?.message || String(e)
          );
        }
      }
      if (!trusted) {
        const encrypted = await getLocalBackupBlob();
        if (!encrypted) {
          logger.debug(
            "[VK-bg] passwordless prf fallback: no trusted reference"
          );
          return null;
        }
        await importEncryptedVault(encrypted, prfKey);
      }
      const encPwd = await encryptPasswordForPrf(
        prfKey,
        prfKey,
        credentialId
      );
      await savePrfEnvelope(credentialId, encPwd);
      await chrome.storage.local.
      set({ vaultKeeperPrfCachedPassword: encPwd }).
      catch(() => {});
      await chrome.storage.session.
      set({ vaultKeeperPrfCachedPassword: encPwd }).
      catch(() => {});
      return prfKey;
    } catch (e) {
      logger.debug(
        "[VK-bg] passwordless prf fallback failed:",
        e?.message || String(e)
      );
      return null;
    }
  }

  async function persistIdentityAfterUnlock(password) {
    try {
      const secretKey = await getStoredSecretKey();
      const { initIdentityFromPassword } = await import(
      "@vaultkeepr/smart-account");
      const { address, smartAccountAddress } = await initIdentityFromPassword(
        password,
        secretKey || undefined
      );
      if (address) {
        await chrome.storage.session.set({
          vaultKeeperWalletAddress: String(address).toLowerCase()
        });
        await chrome.storage.local.set({
          vaultKeeperWalletAddress: String(address).toLowerCase()
        });
      }
      if (smartAccountAddress) {
        await chrome.storage.session.set({
          vaultKeeperSAAddress: smartAccountAddress
        });
        await chrome.storage.local.set({
          vaultKeeperSAAddress: smartAccountAddress
        });
      }
    } catch (e) {
      logger.warn(
        "[VK-bg] identity persist after unlock failed:",
        e?.message || String(e)
      );
    }
  }

  dispatch.set("PASSKEY_PRF_UNLOCK", (message, _sender, sendResponse) => {
    (async () => {
      const rateCheck = await checkUnlockRateLimit();
      if (rateCheck.blocked) {
        logger.warn("[VK-bg] PASSKEY_PRF_UNLOCK rate limited:", rateCheck.reason);
        sendResponse({ ok: false, error: rateCheck.reason, retryAfterMs: rateCheck.retryAfterMs });
        return;
      }
      try {
        const data = await chrome.storage.local.get(
          "vaultKeeperPrfCredentials"
        );
        const creds = data?.vaultKeeperPrfCredentials;
        if (!Array.isArray(creds) || creds.length === 0) {
          sendResponse({
            ok: false,
            error: "No passkey enrolled for vault unlock"
          });
          return;
        }

        // Select the credential the user actually authenticated with. Never fall back to
        // the first entry of the list: the envelope must belong to the presented passkey.
        const presentedCredentialId =
        typeof message.credentialId === "string" && message.credentialId ?
        message.credentialId :
        null;
        const cred = presentedCredentialId ?
        creds.find(
          (c) => c && c.credentialId === presentedCredentialId
        ) || null :
        creds.length === 1 ?
        creds[0] :
        null;
        if (!cred) {
          sendResponse({
            ok: false,
            error: presentedCredentialId ?
            "This passkey is not enrolled for this vault. Reload the extension and try again." :
            "Passkey credential not identified. Update the extension, then unlock once with your master password."
          });
          return;
        }


        if (message.prfKey && typeof message.prfKey === "string") {
          logger.debug(
            "[VK-bg] PASSKEY_PRF_UNLOCK: prfKey provided (biometric auth confirmed)"
          );

          const sessionData = await chrome.storage.session.get([
          "vaultEntries",
          "vaultLocked"]
          );
          let entries = sessionData?.vaultEntries;

          if (Array.isArray(entries) && entries.length > 0) {
            const resolvedPw = await resolveUnlockedPasswordFromPrf(
              message.prfKey,
              cred.credentialId
            );
            if (!resolvedPw.password && resolvedPw.attempted > 0) {
              sendResponse({ ok: false, error: PRF_ENVELOPE_MISMATCH_ERROR });
              return;
            }
            let cachedPw = resolvedPw.password;
            if (!cachedPw) {
              cachedPw = await restorePasswordlessPrfPassword(
                message.prfKey,
                cred.credentialId
              );
            }
            if (cachedPw && !resolvedPw.sealed) {
              cachedPw = await sealPrfCachedPassword(
                cachedPw,
                message.prfKey,
                cred.credentialId
              );
            }
            await chrome.storage.session.set({
              vaultEntries: entries,
              vaultLocked: false
            });

            if (cachedPw) {
              setCachedPassword(cachedPw);
              void persistIdentityAfterUnlock(cachedPw);
            } else {
              await chrome.storage.session.remove(["vaultKeeperWalletAddress", "vaultKeeperSAAddress"]);
              await chrome.storage.local.remove("vaultKeeperSAAddress");
            }
            markPrfCredentialSuccess(cred);
            await chrome.storage.local.set({
              vaultKeeperPrfCredentials: creds
            });
            logger.debug(
              "[VK-bg] PASSKEY_PRF_UNLOCK: restored from session (" +
              entries.length +
              " entries)"
            );
            const synced = await syncFromIpfsAfterPrfUnlock();
            sendResponse({ ok: true, entries: synced || entries });
            return;
          }

          const cached = await chrome.storage.session.get([
          "vaultKeeperPrfCachedEntries",
          "vaultKeeperPrfCachedPassword"]
          );
          let fallbackLocal;
          if (
          !cached?.vaultKeeperPrfCachedEntries &&
          !cached?.vaultKeeperPrfCachedPassword)
          {
            fallbackLocal = await chrome.storage.local.get([
            "vaultKeeperPrfCachedEntries",
            "vaultKeeperPrfCachedPassword"]
            );

            if (
            fallbackLocal?.vaultKeeperPrfCachedEntries ||
            fallbackLocal?.vaultKeeperPrfCachedPassword)
            {
              await chrome.storage.session.set({
                vaultKeeperPrfCachedEntries:
                fallbackLocal.vaultKeeperPrfCachedEntries,
                vaultKeeperPrfCachedPassword:
                fallbackLocal.vaultKeeperPrfCachedPassword
              });
            }
          }
          const cachedData = cached?.vaultKeeperPrfCachedEntries ?
          cached :
          fallbackLocal;
          entries = cachedData?.vaultKeeperPrfCachedEntries;
          const resolvedPw2 = await resolveUnlockedPasswordFromPrf(
            message.prfKey,
            cred.credentialId
          );
          if (!resolvedPw2.password && resolvedPw2.attempted > 0) {
            sendResponse({ ok: false, error: PRF_ENVELOPE_MISMATCH_ERROR });
            return;
          }
          let cachedPw = resolvedPw2.password;
          if (!cachedPw) {
            cachedPw = await restorePasswordlessPrfPassword(
              message.prfKey,
              cred.credentialId
            );
          }
          if (cachedPw && !resolvedPw2.sealed) {
            cachedPw = await sealPrfCachedPassword(
              cachedPw,
              message.prfKey,
              cred.credentialId
            );
          }

          if (Array.isArray(entries) && (entries.length > 0 || cachedPw)) {
            await chrome.storage.session.set({
              vaultEntries: entries,
              vaultLocked: false
            });

            if (cachedPw) {
              setCachedPassword(cachedPw);
              void persistIdentityAfterUnlock(cachedPw);
            } else {
              await chrome.storage.session.remove(["vaultKeeperWalletAddress", "vaultKeeperSAAddress"]);
              await chrome.storage.local.remove("vaultKeeperSAAddress");
            }
            markPrfCredentialSuccess(cred);
            await chrome.storage.local.set({
              vaultKeeperPrfCredentials: creds
            });
            logger.debug(
              "[VK-bg] PASSKEY_PRF_UNLOCK: restored from PRF cache (" +
              entries.length +
              " entries)" + (
              cachedPw ? " (with password)" : "")
            );
            const synced = await syncFromIpfsAfterPrfUnlock();
            sendResponse({ ok: true, entries: synced || entries });
            return;
          }
          const encrypted = await getLocalBackupBlob();
          if (encrypted) {
            // The PRF envelope already recovered the vault password. A hybrid vault's
            // local backup is sealed with that password, not with the PRF output, so
            // try it first after a browser restart cleared the session entry cache.
            if (cachedPw) {
              try {
                const importResult = await importEncryptedVault(
                  encrypted,
                  cachedPw
                );
                entries = importResult?.vault?.entries ?? [];
                if (entries.length > 0) {
                  await chrome.storage.session.set({
                    vaultEntries: entries,
                    vaultLocked: false
                  });
                  setCachedPassword(cachedPw);
                  void persistIdentityAfterUnlock(cachedPw);
                  markPrfCredentialSuccess(cred);
                  await chrome.storage.local.set({
                    vaultKeeperPrfCachedEntries: entries,
                    vaultKeeperPrfCredentials: creds
                  });
                  logger.debug(
                    "[VK-bg] PASSKEY_PRF_UNLOCK: decrypted from local backup with resolved password"
                  );
                  const synced = await syncFromIpfsAfterPrfUnlock();
                  await resetUnlockRateLimit();
                  sendResponse({ ok: true, entries: synced || entries });
                  return;
                }
              } catch (decryptErr) {
                logger.warn(
                  "[VK-bg] PASSKEY_PRF_UNLOCK: local backup decrypt with resolved password failed:",
                  decryptErr?.message
                );
              }
            }
            try {
              const importResult = await importEncryptedVault(
                encrypted,
                message.prfKey
              );
              entries = importResult?.vault?.entries ?? [];
              if (entries.length > 0) {
                await chrome.storage.session.set({
                  vaultEntries: entries,
                  vaultLocked: false
                });

                setCachedPassword(message.prfKey);
                void persistIdentityAfterUnlock(message.prfKey);
                const encPwd = await encryptPasswordForPrf(
                  message.prfKey,
                  message.prfKey,
                  cred.credentialId
                );
                await savePrfEnvelope(cred.credentialId, encPwd);
                await chrome.storage.local.set({
                  vaultKeeperPrfCachedEntries: entries,
                  vaultKeeperPrfCachedPassword: encPwd
                });
                markPrfCredentialSuccess(cred);
                await chrome.storage.local.set({
                  vaultKeeperPrfCredentials: creds
                });
                logger.debug(
                  "[VK-bg] PASSKEY_PRF_UNLOCK: decrypted from local backup with prfKey"
                );
                const synced = await syncFromIpfsAfterPrfUnlock();
                await resetUnlockRateLimit();
                sendResponse({ ok: true, entries: synced || entries });
                return;
              }
            } catch (decryptErr) {
              logger.warn(
                "[VK-bg] PASSKEY_PRF_UNLOCK: local backup decrypt with prfKey failed:",
                decryptErr?.message
              );
            }
          }

          sendResponse({
            ok: false,
            error:
            "Session expiree -- deverrouillez d'abord avec votre mot de passe, puis le Passkey fonctionnera pour les prochains deverrouillages"
          });
          return;
        }


        const sessionData2 = await chrome.storage.session.get([
        "vaultEntries",
        "vaultLocked"]
        );
        let entries2 = sessionData2?.vaultEntries;

        if (!Array.isArray(entries2) || entries2.length === 0) {
          const cached2 = await chrome.storage.local.get(
            "vaultKeeperPrfCachedEntries"
          );
          entries2 = cached2?.vaultKeeperPrfCachedEntries;
        }

        if (Array.isArray(entries2) && entries2.length > 0) {
          const pwData2 = await chrome.storage.local.get(
            "vaultKeeperPrfCachedPassword"
          );
          let cachedPw2 = pwData2?.vaultKeeperPrfCachedPassword;
          if (!cachedPw2) {
            cachedPw2 = await restorePasswordlessPrfPassword(
              message.prfKey,
              cred.credentialId
            );
          }
          if (cachedPw2 && isPrfEncryptedBlob(cachedPw2)) {
            try {
              cachedPw2 = await decryptPasswordFromPrf(
                cachedPw2,
                message.prfKey,
                cred.credentialId
              );
            } catch {
              cachedPw2 = null;
            }
          } else if (
          cachedPw2 &&
          typeof cachedPw2 === "string" &&
          message.prfKey)
          {
            const encrypted = await encryptPasswordForPrf(
              cachedPw2,
              message.prfKey,
              cred.credentialId
            );
            await chrome.storage.local.set({
              vaultKeeperPrfCachedPassword: encrypted
            });
          }
          const sessionUpdate = {
            vaultEntries: entries2,
            vaultLocked: false
          };
          await chrome.storage.session.set(sessionUpdate);

          if (cachedPw2) {
            setCachedPassword(cachedPw2);
            void persistIdentityAfterUnlock(cachedPw2);
          } else {
            await chrome.storage.session.remove(["vaultKeeperWalletAddress", "vaultKeeperSAAddress"]);
            await chrome.storage.local.remove("vaultKeeperSAAddress");
          }
          markPrfCredentialSuccess(cred);
          await chrome.storage.local.set({
            vaultKeeperPrfCredentials: creds
          });
          logger.debug(
            "[VK-bg] PRF quick unlock successful" + (
            cachedPw2 ?
            " (with cached password)" :
            " (no cached password)")
          );
          const synced2 = await syncFromIpfsAfterPrfUnlock();
          sendResponse({ ok: true, entries: synced2 || entries2 });
          return;
        }


        sendResponse({
          ok: false,
          error:
          "Session expired -- unlock with master password first, then passkey will work for quick re-unlock"
        });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || "PRF unlock failed" });
      }
    })();
    return true;
  });


  dispatch.set("PASSKEY_PRF_DELETE", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const { credentialId } = message;
        const data = await chrome.storage.local.get([
        "vaultKeeperPrfCredentials",
        PRF_CREDENTIAL_TOMBSTONES_KEY]
        );
        const creds = data?.vaultKeeperPrfCredentials || [];
        const updated = creds.filter((c) => c.credentialId !== credentialId);
        const existingTombstones = sanitizePrfCredentialTombstones(
          data?.[PRF_CREDENTIAL_TOMBSTONES_KEY]
        );
        const tombstones = { ...existingTombstones };
        if (typeof credentialId === "string" && credentialId) {
          tombstones[credentialId] = Date.now();
        }
        const credentialWrites = { vaultKeeperPrfCredentials: updated };
        if (
        (typeof credentialId === "string" && credentialId) ||
        Object.keys(existingTombstones).length > 0)
        {
          credentialWrites[PRF_CREDENTIAL_TOMBSTONES_KEY] = tombstones;
        }
        await chrome.storage.local.set(credentialWrites);
        // Drop only this credential's envelope; other passkeys keep working.
        await chrome.storage.local.
        set({
          [PRF_ENVELOPES_STORAGE_KEY]: removeEnvelope(
            await getPrfEnvelopeMap(),
            credentialId
          )
        }).
        catch(() => {});
        scheduleIpfsUpload();
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || "Delete failed" });
      }
    })();
    return true;
  });
}