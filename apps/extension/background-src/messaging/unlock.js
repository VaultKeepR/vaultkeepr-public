








import "../argon2-provider.js";
import { logger } from "@vaultkeepr/logger";
import { saveLocalBackup, setLastIpfsUploadSnapshot } from "../vault-sync.js";
import { fetchFromIpfs } from "@vaultkeepr/ipfs";
import {
  exportEncryptedVault,
  importEncryptedVault,
  isEncryptedExport,
  MIN_BACKUP_PASSWORD_LENGTH } from
"@vaultkeepr/core";

const BACKUP_RECOVERY_KEY = "vaultKeeperBackupRecoveryEnvelope";













async function seedPrfCacheAfterRestore(entries) {
  try {
    if (!Array.isArray(entries) || entries.length === 0) return;
    const r = await chrome.storage.local.get("vaultKeeperPrfCredentials");
    if (!Array.isArray(r?.vaultKeeperPrfCredentials) || r.vaultKeeperPrfCredentials.length === 0)
    return;
    await chrome.storage.local.set({ vaultKeeperPrfCachedEntries: entries });
    logger.debug("[VK-bg-unlock] seeded PRF cache entries", entries.length);
  } catch (e) {
    logger.warn("[VK-bg-unlock] PRF cache seed failed (non-fatal):", e?.message);
  }
}






async function resolveUnlockedWalletAddress(ctx) {
  try {
    const sess = await chrome.storage.session.get([
    "vaultLocked",
    "vaultEntries",
    "vaultKeeperWalletAddress"]);
    if (sess.vaultLocked === true) return null;
    if (!Array.isArray(sess.vaultEntries) || sess.vaultEntries.length === 0) return null;
    if (typeof sess.vaultKeeperWalletAddress === "string" && sess.vaultKeeperWalletAddress) {
      return sess.vaultKeeperWalletAddress;
    }
    const loc = await chrome.storage.local.get("vaultKeeperWalletAddress");
    if (typeof loc?.vaultKeeperWalletAddress === "string" && loc.vaultKeeperWalletAddress) {
      return loc.vaultKeeperWalletAddress;
    }
    const r = await chrome.storage.local.get(ctx.UNLOCK_DELEGATION_KEY);
    const d = r?.[ctx.UNLOCK_DELEGATION_KEY];
    if (
    typeof d?.address === "string" &&
    d.address &&
    typeof d?.signature === "string" &&
    d.signature)
    {
      return d.address;
    }
    return null;
  } catch {
    return null;
  }
}


async function rearmUnlockDelegationWithoutPassword(ctx, address) {
  try {
    let signature = null;
    const r = await chrome.storage.local.get(ctx.UNLOCK_DELEGATION_KEY);
    const d = r?.[ctx.UNLOCK_DELEGATION_KEY];
    if (
    d &&
    typeof d.signature === "string" &&
    d.signature &&
    d.address?.toLowerCase() === address.toLowerCase())
    {
      signature = d.signature;
    }
    if (!signature) {
      const sc = await chrome.storage.session.get("vaultKeeperCachedSignature");
      const cached = sc?.vaultKeeperCachedSignature;
      if (
      cached &&
      typeof cached.signature === "string" &&
      cached.signature &&
      cached.address?.toLowerCase() === address.toLowerCase())
      {
        signature = cached.signature;
      }
    }
    if (!signature) return false;
    await ctx.setStoredUnlockDelegation(address, signature);
    await chrome.storage.session.set({
      vaultKeeperCachedSignature: {
        address,
        signature,
        ts: Date.now()
      }
    });
    return true;
  } catch (e) {
    logger.warn("[VK-bg] unlock delegation re-arm failed:", e?.message);
    return false;
  }
}


export function registerUnlockHandlers(dispatch, ctx) {

  dispatch.set("VK_DIAG_BACKUP", (message, _sender, sendResponse) => {
    (async () => {
      try {

        const pwd = await ctx.getCachedPasswordAsync();
        const local = await ctx.tryDecryptLocalBackup(pwd);
        const localCount = Array.isArray(local?.entries) ? local.entries.length : -1;
        let localExportedAt = local?.exportedAt || null;
        let ipfsUpdatedAt = null;
        let ipfsCount = -1;
        let ipfsError = null;
        try {
          const sk = await ctx.getStoredSecretKey();
          const hw = sk ? await ctx.getHiddenWalletFromSecretKey(sk) : null;
          if (!hw) {
            ipfsError = "no-wallet";
          } else {
            const fetchRes = await ctx.fetchVaultFromIpfs({ walletAddress: hw.address.toLowerCase() });
            if (fetchRes.error) {
              ipfsError = fetchRes.error;
            } else {
              const payload = JSON.parse(fetchRes.raw);
              ipfsUpdatedAt = payload?.updatedAt ?? null;
              const dec = await ctx.decryptVaultPayload(fetchRes.raw, pwd, sess?.vaultKeeperCachedSignature?.signature);
              ipfsCount = Array.isArray(dec?.entries) ? dec.entries.length : -1;
            }
          }
        } catch (e) {
          ipfsError = e?.message || String(e);
        }
        sendResponse({
          ok: true,
          localCount,
          localExportedAt,
          ipfsUpdatedAt,
          ipfsCount,
          ipfsError,
          hasCachedPwd: !!pwd,
          allAddresses: await (async () => {
            try {
              const local = await chrome.storage.local.get(null);
              const found = [];

              const sync = local.vaultKeeperStorachaSync;
              if (sync?.address && sync?.vaultCid) {
                found.push({ addr: sync.address, cid: sync.vaultCid, src: "storacha" });
              }

              if (local.vaultKeeperUnlockDelegation?.address) {
                found.push({ addr: local.vaultKeeperUnlockDelegation.address, cid: null, src: "unlockDelegation" });
              }


              for (const k of Object.keys(local)) {
                if (k.startsWith("vaultKeeperLicenseKey_0x")) {
                  found.push({ addr: k.replace("vaultKeeperLicenseKey_", ""), cid: null, src: "license" });
                }
              }

              for (const k of Object.keys(local)) {
                if (k.startsWith("vaultKeeperMergeBase_0x")) {
                  found.push({ addr: k.replace("vaultKeeperMergeBase_", ""), cid: null, src: "mergeBase" });
                }
              }
              return found;
            } catch (e) {
              return { error: e?.message || String(e) };
            }
          })(),
          mergeBases: await (async () => {
            try {
              const local = await chrome.storage.local.get(null);
              const out = [];
              for (const k of Object.keys(local)) {
                if (k.startsWith("vaultKeeperMergeBase_0x")) {
                  const mb = local[k];
                  out.push({
                    addr: k.replace("vaultKeeperMergeBase_", ""),
                    entryCount: Array.isArray(mb?.entries) ? mb.entries.length : -1,
                    updatedAt: mb?.updatedAt || mb?.modifiedAt || null,
                    createdAt: mb?.createdAt || null,
                    hasFolders: Array.isArray(mb?.folders) ? mb.folders.length : -1,
                    sampleIds: Array.isArray(mb?.entries) ?
                    mb.entries.slice(0, 5).map((e) => e?.url || e?.username || e?.id) :
                    []
                  });
                }
              }
              return out;
            } catch (e) {
              return { error: e?.message || String(e) };
            }
          })()
        });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || String(e) });
      }
    })();
    return true;
  });


  dispatch.set("VK_RECOVER_FROM_MERGEBASE", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const local = await chrome.storage.local.get(null);

        let best = null;
        let bestCount = 0;
        for (const k of Object.keys(local)) {
          if (k.startsWith("vaultKeeperMergeBase_0x")) {
            const mb = local[k];
            const count = Array.isArray(mb?.entries) ? mb.entries.length : 0;
            if (count > bestCount) {
              bestCount = count;
              best = { addr: k.replace("vaultKeeperMergeBase_", ""), mb };
            }
          }
        }
        if (!best || bestCount === 0) {
          sendResponse({ ok: false, error: "No merge base with entries found" });
          return;
        }
        const entries = best.mb.entries;

        const pwd = await ctx.getCachedPasswordAsync();
        await chrome.storage.session.set({
          vaultEntries: entries,
          vaultLocked: false
        });
        let backupWritten = false;
        if (typeof pwd === "string" && pwd.length > 0) {
          try {
            await saveLocalBackup(entries, pwd);
            backupWritten = true;
          } catch (e) {
            logger.warn("[VK-bg] recover: local backup write failed:", e?.message);
          }
        }
        sendResponse({
          ok: true,
          count: entries.length,
          addr: best.addr,
          backupWritten
        });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || String(e) });
      }
    })();
    return true;
  });


  dispatch.set("VK_RECOVER_FROM_CID", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const cid = (message.cid || "").trim();
        if (!cid) {
          sendResponse({ ok: false, error: "cid required" });
          return;
        }

        const pwd = await ctx.getCachedPasswordAsync();
        if (typeof pwd !== "string" || pwd.length === 0) {
          sendResponse({ ok: false, error: "no-cached-password (unlock first)" });
          return;
        }
        logger.debug("[VK-bg] VK_RECOVER_FROM_CID fetching:", ctx.redactCid ? ctx.redactCid(cid) : cid.slice(0, 20));
        const raw = await fetchFromIpfs(cid);
        const payload = JSON.parse(raw);
        const version = payload?.version ?? 1;
        let entries;
        if (version >= 3) {
          const dec = await ctx.decryptVaultPayload(raw, pwd, sess?.vaultKeeperCachedSignature?.signature);
          entries = dec.entries;
        } else {
          const dec = await ctx.decryptPasswordPayload(raw, pwd);
          entries = dec.entries;
        }
        if (!Array.isArray(entries) || entries.length === 0) {
          sendResponse({ ok: false, error: "decrypted vault has 0 entries", version });
          return;
        }
        await chrome.storage.session.set({
          vaultEntries: entries,
          vaultLocked: false
        });
        let backupWritten = false;
        try {
          await saveLocalBackup(entries, pwd);
          backupWritten = true;
        } catch (e) {
          logger.warn("[VK-bg] VK_RECOVER_FROM_CID backup write failed:", e?.message);
        }





        let prfCacheWritten = false;
        try {
          await chrome.storage.local.set({
            vaultKeeperPrfCachedEntries: entries
          });
          await chrome.storage.session.set({
            vaultKeeperPrfCachedEntries: entries
          });
          prfCacheWritten = true;
        } catch (e) {
          logger.warn("[VK-bg] VK_RECOVER_FROM_CID PRF cache write failed:", e?.message);
        }



        let uploadTriggered = false;
        try {
          if (typeof ctx.scheduleIpfsUpload === "function") {
            ctx.scheduleIpfsUpload();
            uploadTriggered = true;
          }
        } catch (e) {
          logger.warn("[VK-bg] VK_RECOVER_FROM_CID upload trigger failed:", e?.message);
        }
        sendResponse({
          ok: true,
          count: entries.length,
          version,
          backupWritten,
          prfCacheWritten,
          uploadTriggered
        });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || String(e) });
      }
    })();
    return true;
  });


  dispatch.set("GET_UNLOCK_DELEGATION_STATUS", (message, _sender, sendResponse) => {
    ctx.getUnlockDelegationUiStatus().then(sendResponse);
    return true;
  });


  dispatch.set("RENEW_UNLOCK_DELEGATION", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const hours = message.hours;
        if (!hours || !Number.isFinite(hours)) {
          sendResponse({ ok: false, error: "Invalid hours" });
          return;
        }
        await chrome.storage.local.set({
          [ctx.UNLOCK_DELEGATION_HOURS_KEY]: hours
        });
        const r = await chrome.storage.local.get(ctx.UNLOCK_DELEGATION_KEY);
        const data = r[ctx.UNLOCK_DELEGATION_KEY];
        if (data?.signature && data?.address) {
          const newExpiry = Math.floor(Date.now() / 1000) + hours * 3600;
          await chrome.storage.local.set({
            [ctx.UNLOCK_DELEGATION_KEY]: {
              ...data,
              expiryTimestamp: newExpiry
            }
          });
          sendResponse({
            ok: true,
            status: "renewed",
            expiresAtMs: newExpiry * 1000
          });
        } else {
          sendResponse({ ok: true, status: "saved" });
        }
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || "Error" });
      }
    })();
    return true;
  });




  dispatch.set("SIGN_UNLOCK_DELEGATION", (message, _sender, sendResponse) => {
    (async () => {
      try {

        const pwd = await ctx.getCachedPasswordAsync();
        const secretKey = await ctx.getStoredSecretKey();
        if (!pwd && !secretKey) {
          const address = await resolveUnlockedWalletAddress(ctx);
          const armed = address ?
          await rearmUnlockDelegationWithoutPassword(ctx, address) :
          false;
          if (armed) {
            chrome.runtime.
            sendMessage({ type: "DELEGATION_DONE", ok: true }).
            catch(() => {});
            logger.debug(
              "[VK-bg] unlock delegation re-armed (no cached password) -- addr:",
              ctx.redactAddress(address)
            );
            sendResponse({ ok: true });
            return;
          }
          sendResponse({
            ok: false,
            error: "Mot de passe requis. Deverrouillez l'extension."
          });
          return;
        }
        const hw = secretKey ?
        await ctx.getHiddenWalletFromSecretKey(secretKey) :
        await ctx.getHiddenWalletFromPassword(pwd);
        const unlockMsg = "VaultKeepR:" + ctx.getChecksumAddress(hw.address);
        const sig = await hw.signMessage({ message: unlockMsg });
        await ctx.setStoredUnlockDelegation(hw.address, sig);
        await chrome.storage.session.set({
          vaultKeeperCachedSignature: {
            address: hw.address,
            signature: sig,
            ts: Date.now()
          }
        });
        chrome.runtime.
        sendMessage({ type: "DELEGATION_DONE", ok: true }).
        catch(() => {});
        logger.debug(
          "[VK-bg] unlock delegation (HW) OK -- addr:",
          ctx.redactAddress(hw.address)
        );
        sendResponse({ ok: true });
      } catch (e) {
        logger.warn("[VK-bg] SIGN_UNLOCK_DELEGATION error:", e?.message);
        sendResponse({ ok: false, error: e?.message || "Erreur" });
      }
    })();
    return true;
  });




  dispatch.set("PAIR_SYNC_CACHED_PASSWORD", (message, _sender, sendResponse) => {
    (async () => {
      try {
        ctx.setCachedPassword(message.password);



        const sk = message.secretKey || (await ctx.getStoredSecretKey());

        if (sk) {
          await ctx.cacheSecretKeyInSession(sk);
          const hw = await ctx.getHiddenWalletFromSecretKey(sk);
          logger.debug("[VK-bg] PAIR_SYNC_CACHED_PASSWORD: address=", ctx.redactAddress(hw.address), "SK:ok (sk-only identity)");
        } else {
          logger.warn("[VK-bg] PAIR_SYNC_CACHED_PASSWORD: SK still missing — re-pair required");
        }

        ctx.scheduleIpfsUpload();
        sendResponse({ ok: true });
      } catch (e) {
        logger.warn("[VK-bg] PAIR_SYNC_CACHED_PASSWORD error:", e?.message);
        sendResponse({ ok: false, error: e?.message });
      }
    })();
    return true;
  });


  dispatch.set("CONNECT_EXTENSION_FROM_WEBAPP", (message, _sender, sendResponse) => {
    chrome.runtime.
    sendMessage({ type: "UNLOCK_FROM_IPFS", password: message.password }).
    then(sendResponse).
    catch((e) =>
    sendResponse({ ok: false, error: e && e.message || "Erreur" })
    );
    return true;
  });


  dispatch.set("UNLOCK_FROM_IPFS", (message, _sender, sendResponse) => {
    (async () => {
      const rateCheck = await ctx.checkUnlockRateLimit();
      if (rateCheck.blocked) {
        logger.warn("[VK-bg] UNLOCK_FROM_IPFS rate limited:", rateCheck.reason);
        sendResponse({ ok: false, error: rateCheck.reason, retryAfterMs: rateCheck.retryAfterMs });
        return;
      }
      logger.debug("[VK-bg] UNLOCK_FROM_IPFS start");

      let secretKey = await ctx.getStoredSecretKey();
      if (!secretKey && message.password) {
        // Key-less account: read its passage state now. Read-only, never throws; a failed read leaves
        // the state unknown, which makes the pointer write guard refuse writes (passage.js).
        await ctx.refreshKeylessPassageState(message.password);
      }
      const legacyHw = ctx.getHiddenWalletLegacy(message.password);
      const legacyHwSk = secretKey ?
      ctx.getHiddenWalletLegacy(message.password, secretKey) :
      legacyHw;
      const hw = secretKey ?
      await ctx.getHiddenWalletFromSecretKey(secretKey) :
      legacyHw;
      const walletAddress = hw.address.toLowerCase();
      const legacyAddress = legacyHwSk.address.toLowerCase();
      const needsHwMigration = secretKey && legacyAddress !== walletAddress;
      const legacyWcAddress = null;
      try {
        await chrome.storage.session.set({ vaultKeeperWalletAddress: walletAddress });
      } catch (_) {}
      logger.debug(
        "[VK-bg] ctx.fetchVaultFromIpfs, HW:",
        ctx.redactAddress(walletAddress)
      );

      if (walletAddress) {
        let hasUnlockSig = !!(await ctx.getStoredUnlockDelegation(walletAddress));
        let hasCachedSig = false;
        try {
          const sc = await chrome.storage.session.get(
            "vaultKeeperCachedSignature"
          );
          hasCachedSig = !!(
          sc?.vaultKeeperCachedSignature?.signature &&
          sc.vaultKeeperCachedSignature.address?.toLowerCase() ===
          walletAddress);

        } catch (_) {}

        if (message.password) {
          const silentSig = await hw.signMessage({
            message: "VaultKeepR:" + ctx.getChecksumAddress(walletAddress)
          });
          await ctx.setStoredUnlockDelegation(walletAddress, silentSig);


          await chrome.storage.session.set({
            vaultKeeperCachedSignature: {
              address: walletAddress,
              signature: silentSig,
              ts: Date.now()
            }
          });
          hasUnlockSig = true;
          hasCachedSig = true;
          logger.debug("[VK-bg] Pure NFC Identity verified and auto-signed.");
        }

        if (!hasUnlockSig && !hasCachedSig) {
          logger.warn(
            "[VK-bg] no auth credentials and no password -- cannot proceed"
          );
          sendResponse({
            ok: false,
            error:
            "Aucune authentification disponible. Deverrouillez avec votre mot de passe."
          });
          return;
        }
      }


      let fetchResult = await ctx.fetchVaultFromIpfs({ walletAddress });
      let migratedFromLegacy = false;


      if (fetchResult.error && secretKey) {
        const legacyHwAddress = legacyHw.address.toLowerCase();
        if (legacyHwAddress !== walletAddress) {
          logger.debug(
            "[VK-bg] Vault introuvable sous HW+SK, tentative sans SK:",
            ctx.redactAddress(legacyHwAddress)
          );
          const noSkSig = await legacyHw.signMessage({
            message: "VaultKeepR:" + ctx.getChecksumAddress(legacyHwAddress)
          });
          await ctx.setStoredUnlockDelegation(legacyHwAddress, noSkSig);
          await chrome.storage.session.set({
            vaultKeeperCachedSignature: {
              address: legacyHwAddress,
              signature: noSkSig,
              ts: Date.now()
            }
          });
          fetchResult = await ctx.fetchVaultFromIpfs({
            walletAddress: legacyHwAddress
          });
          if (!fetchResult.error) {
            migratedFromLegacy = true;
            logger.debug(
              "[VK-bg] Vault trouve sous adresse HW legacy (sans SK) -- migration vers HW+SK"
            );
          }
        }
      }


      if (fetchResult.error && needsHwMigration) {
        logger.debug(
          "[VK-bg] [H-3] Vault introuvable sous v2 Argon2id, tentative v1 keccak256+SK:",
          ctx.redactAddress(legacyAddress)
        );
        const legacySig = await legacyHwSk.signMessage({
          message: "VaultKeepR:" + ctx.getChecksumAddress(legacyHwSk.address)
        });
        await ctx.setStoredUnlockDelegation(legacyHwSk.address, legacySig);
        await chrome.storage.session.set({
          vaultKeeperCachedSignature: {
            address: legacyHwSk.address,
            signature: legacySig,
            ts: Date.now()
          }
        });
        fetchResult = await ctx.fetchVaultFromIpfs({
          walletAddress: legacyAddress
        });
        if (!fetchResult.error) {
          migratedFromLegacy = true;
          logger.debug(
            "[VK-bg] Vault trouve sous adresse v1 (keccak256+SK) -- migration vers v2 Argon2id"
          );
        }
      }


      if (
      fetchResult.error &&
      legacyWcAddress &&
      legacyWcAddress !== walletAddress)
      {
        logger.debug(
          "[VK-bg] Vault introuvable sous HW, tentative avec adresse WC legacy:",
          ctx.redactAddress(legacyWcAddress)
        );
        fetchResult = await ctx.fetchVaultFromIpfs({
          walletAddress: legacyWcAddress
        });
        if (!fetchResult.error) {
          migratedFromLegacy = true;
          logger.debug(
            "[VK-bg] Vault trouve sous adresse WC legacy -- migration vers HW+SK"
          );
        }
      }
















      if (!secretKey && !fetchResult.error) {
        logger.warn(
          "[VK-bg] UNLOCK_FROM_IPFS: pas de SK sur ce device — utilisation du chemin legacy (AA address peut différer du sender). Faites un QR pair pour réconcilier."
        );
      }

      logger.debug(
        "[VK-bg] fetchResult:",
        fetchResult.error ? "err:" + fetchResult.error : "raw ok",
        migratedFromLegacy ? "(migre)" : ""
      );
      if (fetchResult.error) {




        logger.debug(
          "[VK-bg-unlock] IPFS fetch failed, trying local backup as fallback"
        );
        const local = await ctx.tryDecryptLocalBackup(message.password);
        if (local && Array.isArray(local.entries) && local.entries.length > 0) {
          logger.debug(
            "[VK-bg-unlock] recovered from local backup after IPFS failure:",
            local.entries.length,
            "entries"
          );
          await chrome.storage.session.set({
            vaultEntries: local.entries,
            vaultLocked: false
          });

          ctx.setCachedPassword(message.password);
          await chrome.storage.local.set({
            [ctx.CUSTOM_FOLDERS_KEY]: local.folders || []
          });
          await seedPrfCacheAfterRestore(local.entries);



          await ctx.resetUnlockRateLimit();
          sendResponse({ ok: true, recoveredFrom: "local-backup" });
          return;
        }
        sendResponse({ ok: false, error: fetchResult.error });
        return;
      }
      const raw = fetchResult.raw;
      const payload = JSON.parse(raw);
      const version = payload?.version ?? 1;
      const ipfsUpdatedAt = payload?.updatedAt ?? 0;
      logger.debug("[VK-bg] payload version:", version, "ipfsUpdatedAt:", ipfsUpdatedAt);











      const localBackup = await ctx.tryDecryptLocalBackup(message.password);
      let localUpdatedAt = 0;
      if (localBackup?.exportedAt) {
        const t = Date.parse(localBackup.exportedAt);
        if (Number.isFinite(t)) localUpdatedAt = t;
      }
      logger.debug("[VK-bg-unlock] vault source comparison", {
        ipfsUpdatedAt,
        localUpdatedAt,
        localEntriesCount: localBackup?.entries?.length ?? 0
      });







      if (
      localBackup &&
      Array.isArray(localBackup.entries) &&
      localBackup.entries.length > 0 &&
      localUpdatedAt > ipfsUpdatedAt)
      {
        logger.debug(
          "[VK-bg-unlock] local backup is newer than IPFS vault — using local backup",
          {
            localUpdatedAt,
            ipfsUpdatedAt
          }
        );
        await chrome.storage.session.set({
          vaultEntries: localBackup.entries,
          vaultLocked: false
        });

        ctx.setCachedPassword(message.password);
        await chrome.storage.local.set({
          [ctx.CUSTOM_FOLDERS_KEY]: localBackup.folders || []
        });
        await seedPrfCacheAfterRestore(localBackup.entries);
        sendResponse({ ok: true, recoveredFrom: "local-backup" });
        return;
      }
      // On a PRF account the secret key opens the payload whatever is typed here, so the
      // typed password is checked against the local encrypted backup before anything is
      // cached. Refuse first: a wrong password must not be stored, nor re-encrypt the backup.
      if (version >= 3) {
        const backupCheck = await ctx.checkLocalBackupPassword(message.password);
        if (backupCheck === "wrong-password") {
          if (message.allowDeviceKey === true) {
            // The user explicitly asked to open with this device's key and let the typed
            // password become the local backup password. The secret key still opens the
            // payload; the backup is re-sealed after decryption, never before.
            logger.warn(
              "[VK-bg-unlock] typed password does not open the local backup — opening with the device key, backup will be re-sealed"
            );
          } else {
            logger.warn(
              "[VK-bg-unlock] typed password does not open the local backup — refusing"
            );
            sendResponse({ ok: false, error: "Mot de passe incorrect." });
            return;
          }
        }
        if (backupCheck === "unreadable") {
          // The secret key can still open the vault: a backup this build cannot parse is
          // not a reason to keep the user out. It is logged, not replaced silently.
          logger.warn(
            "[VK-bg-unlock] local backup unreadable — unlocking anyway, backup left untouched"
          );
        }
      }

      try {
        let entries;
        if (version >= 3) {
          let signature = await ctx.getStoredUnlockDelegation(walletAddress);
          if (!signature) {
            try {
              const sc = await chrome.storage.session.get(
                "vaultKeeperCachedSignature"
              );
              const cached = sc?.vaultKeeperCachedSignature;
              if (
              cached?.signature &&
              cached.address?.toLowerCase() === walletAddress)
              {
                signature = cached.signature;
              }
            } catch (_) {}
          }
          if (!signature && message.password) {
            logger.debug(
              "[VK-bg] v3: signature manquante, sign local avec HW"
            );
            signature = await hw.signMessage({
              message: "VaultKeepR:" + ctx.getChecksumAddress(walletAddress)
            });
            await ctx.setStoredUnlockDelegation(walletAddress, signature);
          }
          if (!signature) {
            sendResponse({
              ok: false,
              error: "Impossible de signer. Reessayez."
            });
            return;
          }
          try {
            const dec = await ctx.decryptVaultPayload(
              raw,
              message.password,
              signature
            );
            entries = dec.entries;
            await chrome.storage.session.set({
              vaultEntries: dec.entries,
              vaultLocked: false,
              vaultKeeperCachedSignature: {
                address: walletAddress,
                signature,
                ts: Date.now()
              }
            });

            ctx.setCachedPassword(message.password);
            let backupResealed = false;
            if (message.allowDeviceKey === true) {
              // The device key opened the vault and the typed password becomes the local
              // backup password, as the user was told. A failed re-seal must not cost the
              // unlock: it is logged and reported, the vault stays open.
              try {
                await saveLocalBackup(dec.entries, message.password);
                backupResealed = true;
              } catch (e) {
                logger.warn(
                  "[VK-bg-unlock] re-sealing the local backup failed:",
                  e?.message
                );
              }
            }
            await chrome.storage.local.set({
              [ctx.CUSTOM_FOLDERS_KEY]: dec.folders || []
            });
            await ctx.restoreIpfsMetadata(dec, walletAddress);
            await seedPrfCacheAfterRestore(dec.entries);
            const sorted3 = [...dec.entries].sort((a, b) =>
            String(a.id).localeCompare(String(b.id))
            );
            setLastIpfsUploadSnapshot(JSON.stringify(sorted3));
            await ctx.resetUnlockRateLimit();
            sendResponse(backupResealed ? { ok: true, backupResealed: true } : { ok: true });
            if (migratedFromLegacy) {
              logger.debug(
                "[VK-bg] Phase 4: re-upload vault sous adresse HW:",
                ctx.redactAddress(walletAddress)
              );
              ctx.uploadToIpfsFromExtension(message.password, {
                noOpenTab: true
              }).catch((e) =>
              logger.warn(
                "[VK-bg] migration re-upload failed:",
                e?.message
              )
              );
            }
            return;
          } catch (e2) {
            await ctx.setStoredUnlockDelegation(walletAddress, null).catch(
              () => {}
            );
            await chrome.storage.session.
            remove("vaultKeeperCachedSignature").
            catch(() => {});

            sendResponse({
              ok: false,
              error:
              "Dechiffrement v3 echoue -- signature incompatible. Reessayez."
            });
            return;
          }
        }
        const dec = await ctx.decryptPasswordPayload(raw, message.password);
        entries = dec.entries;
        await chrome.storage.session.set({
          vaultEntries: dec.entries,
          vaultLocked: false
        });

        ctx.setCachedPassword(message.password);
        await chrome.storage.local.set({
          [ctx.CUSTOM_FOLDERS_KEY]: dec.folders || []
        });
        await seedPrfCacheAfterRestore(dec.entries);
        await ctx.restoreIpfsMetadata(dec, null);
        const sorted4 = [...dec.entries].sort((a, b) =>
        String(a.id).localeCompare(String(b.id))
        );
        setLastIpfsUploadSnapshot(JSON.stringify(sorted4));
        await ctx.resetUnlockRateLimit();
        sendResponse({ ok: true });
        if (migratedFromLegacy) {
          logger.debug(
            "[VK-bg] Phase 4: re-upload vault sous adresse HW:",
            ctx.redactAddress(walletAddress)
          );
          ctx.uploadToIpfsFromExtension(message.password, {
            noOpenTab: true
          }).catch((e) =>
          logger.warn("[VK-bg] migration re-upload failed:", e?.message)
          );
        }

        // Only a vault found at the legacy address is moved. A vault already at the current address is
        // left alone: uploading it on every unlock could overwrite newer cloud data.
        if (needsHwMigration && migratedFromLegacy) {
          logger.debug(
            "[VK-bg] [H-3] Hidden Wallet migration: v1",
            ctx.redactAddress(legacyAddress),
            "-> v2",
            ctx.redactAddress(walletAddress)
          );
          try {
            const newUnlockMsg =
            "VaultKeepR:" + ctx.getChecksumAddress(hw.address);
            const newUnlockSig = await hw.signMessage({
              message: newUnlockMsg
            });
            await ctx.setStoredUnlockDelegation(hw.address, newUnlockSig);
            await chrome.storage.session.set({
              vaultKeeperCachedSignature: {
                address: hw.address,
                signature: newUnlockSig,
                ts: Date.now()
              }
            });
            await ctx.uploadToIpfsFromExtension(message.password, {
              noOpenTab: true
            });
            logger.debug(
              "[VK-bg] [H-3] Migration complete: vault re-uploaded under v2 address"
            );
          } catch (migErr) {
            logger.warn(
              "[VK-bg] [H-3] Migration failed (will retry on next unlock):",
              migErr?.message
            );
          }
        }
        return;
      } catch (e) {
        sendResponse({
          ok: false,
          error:
          e && (e.message || e.toString()) ||
          "Mot de passe incorrect ou coffre invalide."
        });
      }
    })();
    return true;
  });






  dispatch.set("SET_BACKUP_PASSWORD", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const backupPwd = (message?.password || "").trim();
        if (!backupPwd || backupPwd.length < MIN_BACKUP_PASSWORD_LENGTH) {
          sendResponse({
            ok: false,
            error: `Au moins ${MIN_BACKUP_PASSWORD_LENGTH} caracteres requis.`
          });
          return;
        }

        const secret = await ctx.getCachedPasswordAsync();
        if (typeof secret !== "string" || secret.length === 0) {
          sendResponse({ ok: false, error: "no-cached-password (unlock first)" });
          return;
        }



        const sk = await ctx.getStoredSecretKey();
        const recoveryVault = {
          version: 1,
          createdAt: new Date().toISOString(),
          entries: [
          { id: "__recovery__", username: "__recovery__", password: secret, url: "" }],

          folders: []
        };
        const envelope = await exportEncryptedVault(recoveryVault, backupPwd, sk || undefined);
        await chrome.storage.local.set({ [BACKUP_RECOVERY_KEY]: envelope });
        logger.debug("[VK-bg] backup recovery envelope written");
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e && (e.message || e.toString()) || "Erreur" });
      }
    })();
    return true;
  });


  dispatch.set("GET_BACKUP_PASSWORD_STATUS", (_message, _sender, sendResponse) => {
    (async () => {
      try {
        const r = await chrome.storage.local.get(BACKUP_RECOVERY_KEY);
        sendResponse({ hasBackupPassword: !!r?.[BACKUP_RECOVERY_KEY] });
      } catch {
        sendResponse({ hasBackupPassword: false });
      }
    })();
    return true;
  });


  dispatch.set("REMOVE_BACKUP_PASSWORD", (_message, _sender, sendResponse) => {
    (async () => {
      try {
        await chrome.storage.local.remove(BACKUP_RECOVERY_KEY);
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e && (e.message || e.toString()) || "Erreur" });
      }
    })();
    return true;
  });







  dispatch.set("UNLOCK_WITH_BACKUP_PASSWORD", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const backupPwd = (message?.password || "").trim();
        if (!backupPwd) {
          sendResponse({ ok: false, error: "Mot de passe requis." });
          return;
        }
        const r = await chrome.storage.local.get(BACKUP_RECOVERY_KEY);
        const envelope = r?.[BACKUP_RECOVERY_KEY];
        if (typeof envelope !== "string" || !isEncryptedExport(envelope)) {
          sendResponse({ ok: false, error: "Aucun mot de passe de secours configuré." });
          return;
        }
        let result;
        try {
          result = await importEncryptedVault(envelope, backupPwd);
        } catch {
          sendResponse({ ok: false, error: "Mot de passe de secours incorrect." });
          return;
        }
        const recoveryEntry = (result?.vault?.entries || []).find(
          (e) => e?.id === "__recovery__"
        );
        const recoveredSecret = recoveryEntry?.password;
        if (typeof recoveredSecret !== "string" || recoveredSecret.length === 0) {
          sendResponse({ ok: false, error: "Enveloppe de récupération corrompue." });
          return;
        }



        if (result?.secretKey) {
          try {
            await ctx.cacheSecretKeyInSession(result.secretKey);
          } catch (e) {
            logger.warn("[VK-bg] backup unlock: secretKey restore failed:", e?.message);
          }
        }

        ctx.setCachedPassword(recoveredSecret);
        logger.debug("[VK-bg] backup unlock: secret recovered, trying local backup");

        const local = await ctx.tryDecryptLocalBackup(recoveredSecret);
        if (local && Array.isArray(local.entries) && local.entries.length > 0) {
          await chrome.storage.session.set({
            vaultEntries: local.entries,
            vaultLocked: false
          });
          await chrome.storage.local.set({
            [ctx.CUSTOM_FOLDERS_KEY]: local.folders || []
          });
          await seedPrfCacheAfterRestore(local.entries);
          await ctx.resetUnlockRateLimit();
          sendResponse({ ok: true, recoveredFrom: "local-backup" });
          return;
        }

        logger.debug("[VK-bg] backup unlock: local backup empty, trying IPFS");
        const fetchResult = await ctx.fetchVaultFromIpfs({});
        if (fetchResult?.raw) {
          const raw = fetchResult.raw;
          const payload = JSON.parse(raw);
          const version = payload?.version ?? 1;
          let dec;
          if (version >= 3) {
            dec = await ctx.decryptVaultPayload(raw, recoveredSecret);
          } else {
            dec = await ctx.decryptPasswordPayload(raw, recoveredSecret);
          }
          if (Array.isArray(dec?.entries) && dec.entries.length > 0) {
            await chrome.storage.session.set({
              vaultEntries: dec.entries,
              vaultLocked: false
            });
            await chrome.storage.local.set({
              [ctx.CUSTOM_FOLDERS_KEY]: dec.folders || []
            });
            await seedPrfCacheAfterRestore(dec.entries);
            await ctx.resetUnlockRateLimit();
            sendResponse({ ok: true, recoveredFrom: "ipfs" });
            return;
          }
        }
        sendResponse({ ok: false, error: "Vault introuvable localement et sur IPFS." });
      } catch (e) {
        sendResponse({ ok: false, error: e && (e.message || e.toString()) || "Erreur" });
      }
    })();
    return true;
  });
}