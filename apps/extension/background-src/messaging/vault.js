









import { scheduleIpfsUpload } from "../vault-sync.js";
import { tryAutoRestoreFromBackup } from "../vault-sync.js";
import { getVaultEntries, getPendingOps, clearPendingOps } from "../storage.js";
import { isDomainWhitelisted, mergeOrgEntries } from "../orgDomains.js";
import {
  resolveAutosaveTarget,
  sessionGet,
  stagePendingOrgSave,
  buildOrgEntriesFromPayloads,
  ORG_AUTOSAVE_PREFS_KEY,
  ORG_DOMAINS_KEY,
  ORG_ENTRIES_KEY
} from "../org-autosave.js";
import { logger } from "@vaultkeepr/logger";






export function registerVaultHandlers(dispatch, ctx) {

  dispatch.set("GET_VAULT_ENTRIES", (message, sender, sendResponse) => {
    logger.debug("[VK-bg-get] GET_VAULT_ENTRIES received");




    tryAutoRestoreFromBackup().
    then((restored) => {
      logger.debug("[VK-bg-get] tryAutoRestoreFromBackup result:", restored);
    }).
    catch((e) => {
      logger.error("[VK-bg-get] tryAutoRestoreFromBackup threw:", e);
    }).
    finally(() => {
      getVaultEntries().then(async (res) => {
        try {
          const tabUrl = sender?.tab?.url || "";
          if (!res.locked && tabUrl) {
            const session = await chrome.storage.session.get([ORG_ENTRIES_KEY, ORG_DOMAINS_KEY]);
            res.entries = mergeOrgEntries({
              personal: Array.isArray(res.entries) ? res.entries : [],
              org: Array.isArray(session[ORG_ENTRIES_KEY]) ? session[ORG_ENTRIES_KEY] : [],
              pageUrl: tabUrl,
              orgDomains: session[ORG_DOMAINS_KEY]
            });
          }
        } catch (mergeErr) {
          logger.warn("[VK-bg-get] org merge skipped:", mergeErr?.message || String(mergeErr));
        }
        sendResponse(res);
      });
    });
    return true;
  });


  dispatch.set("GET_PENDING_OPS", (message, sender, sendResponse) => {
    getPendingOps().then(sendResponse);
    return true;
  });


  dispatch.set("CLEAR_PENDING_OPS", (message, sender, sendResponse) => {
    clearPendingOps().then(() => {
      if (message.entries && Array.isArray(message.entries)) {
        chrome.storage.session.set({ vaultEntries: message.entries });
      }
      sendResponse({ ok: true });
    });
    return true;
  });


  const routeEntrySave = async (message, sender, sendResponse, mode) => {
    const data = message && typeof message.data === "object" && message.data ? message.data : {};
    try {
      const prefs = await sessionGet(ORG_AUTOSAVE_PREFS_KEY);
      const pageUrl = sender?.tab?.url || sender?.url || (typeof data.url === "string" ? data.url : "");
      let whitelisted = false;
      if (pageUrl) {
        const session = await chrome.storage.session.get(ORG_DOMAINS_KEY);
        whitelisted = isDomainWhitelisted(
          pageUrl,
          Array.isArray(session[ORG_DOMAINS_KEY]) ? session[ORG_DOMAINS_KEY] : []
        );
      }
      const target = resolveAutosaveTarget({ prefs, isWhitelisted: whitelisted });
      if (target.target === "org") {
        const payload = buildOrgEntriesFromPayloads([{ ...data }]);
        await stagePendingOrgSave({
          payload,
          vaultId: target.vaultId,
          url: pageUrl,
          ts: Date.now()
        });
        try {
          void chrome.runtime.sendMessage({ type: "VK_EXEC_ORG_SAVE", payload }).catch(() => {});
        } catch {}
        logger.debug("[VK-bg] entry routed to org vault", { vaultId: target.vaultId });
        sendResponse({ ok: true, saved: "org-pending", vaultId: target.vaultId });
        return;
      }
    } catch (routeErr) {
      logger.warn("[VK-bg] org autosave routing skipped:", routeErr?.message || String(routeErr));
    }
    ctx.saveEntryToVault(data, mode).
    then((res) => {
      scheduleIpfsUpload();
      sendResponse(typeof res === "object" ? res : { ok: !!res });
    }).
    catch((e) => {
      logger.error(`[VK-bg] ${mode === "add" ? "ADD_ENTRY" : "SAVE_ENTRY"} failed:`, e?.message || String(e));
      sendResponse({ ok: false, error: e?.message || "save-failed" });
    });
  };

  dispatch.set("SAVE_ENTRY", (message, sender, sendResponse) => {
    routeEntrySave(message, sender, sendResponse, "save");
    return true;
  });

  dispatch.set("ADD_ENTRY", (message, sender, sendResponse) => {
    routeEntrySave(message, sender, sendResponse, "add");
    return true;
  });


  dispatch.set("ADD_CARD", (message, sender, sendResponse) => {
    const d = message.data;
    const entry = {
      url: d.url || "",
      username: d.cardholderName || "",
      password: d.fullNumber || "",
      folder: "cartes",
      notes: JSON.stringify({
        brand: d.brand || null,
        last4: d.last4 || "",
        cardholderName: d.cardholderName || "",
        expiry: d.expiry || "",
        cvv: d.cvv || ""
      })
    };
    ctx.saveEntryToVault(entry, "add").
    then((res) => {
      scheduleIpfsUpload();
      sendResponse(typeof res === "object" ? res : { ok: !!res });
    }).
    catch((e) => {
      logger.error("[VK-bg] ADD_CARD failed:", e?.message || String(e));
      sendResponse({ ok: false, error: e?.message || "add-card-failed" });
    });
    return true;
  });


  dispatch.set("ADD_IDENTITY", (message, sender, sendResponse) => {
    const d = message.data || {};
    const identity = d.identity && typeof d.identity === "object" ? d.identity : {};
    const fullName = d.fullName || d.firstName || "";
    const normEmail = String(identity.email || "").trim().toLowerCase();
    const ID_FOLDERS = new Set(["identités", "identites", "identities", "identity"]);
    const parseNotes = (e) => {
      try {
        return JSON.parse(e.notes || "{}") || {};
      } catch {
        return {};
      }
    };

    (async () => {
      const sess = await chrome.storage.session.get(["vaultEntries"]);
      const current = Array.isArray(sess.vaultEntries) ? sess.vaultEntries : [];
      const existing = current.find((e) => {
        if (!ID_FOLDERS.has(String(e.folder || "").toLowerCase())) return false;
        const oldEmail = String(parseNotes(e).email || "").trim().toLowerCase();
        if (normEmail && oldEmail) return oldEmail === normEmail;
        if (fullName && e.username) return e.username === fullName;
        return false;
      });

      if (existing) {
        const merged = { ...parseNotes(existing) };
        for (const [k, v] of Object.entries(identity)) {
          if (v != null && String(v).trim() !== "") merged[k] = String(v);
        }
        const nextUsername = fullName || existing.username || "";
        const nextNotes = JSON.stringify(merged);
        if ((existing.username || "") === nextUsername && (existing.notes || "") === nextNotes) {
          sendResponse({ ok: true, deduped: true });
          return;
        }
        await ctx.updateOrDeleteEntry({
          id: existing.id,
          url: existing.url || d.url || "",
          username: nextUsername,
          password: "",
          folder: "identites",
          notes: nextNotes
        }, "update");
        scheduleIpfsUpload();
        sendResponse({ ok: true, updated: true });
        return;
      }

      const entry = {
        url: d.url || "",
        username: fullName || "",
        password: "",
        folder: "identites",
        notes: JSON.stringify(identity)
      };
      await ctx.saveEntryToVault(entry, "add").
      then((res) => {
        scheduleIpfsUpload();
        sendResponse(typeof res === "object" ? res : { ok: !!res });
      });
    })().
    catch((e) => {
      logger.error("[VK-bg] ADD_IDENTITY failed:", e?.message || String(e));
      sendResponse({ ok: false, error: e?.message || "add-identity-failed" });
    });
    return true;
  });


  dispatch.set("UPDATE_ENTRY", (message, sender, sendResponse) => {
    ctx.updateOrDeleteEntry(message.data, "update").
    then((res) => {
      scheduleIpfsUpload();
      sendResponse(typeof res === "object" ? res : { ok: !!res });
    }).
    catch((e) => {
      logger.error("[VK-bg] UPDATE_ENTRY failed:", e?.message || String(e));
      sendResponse({ ok: false, error: e?.message || "update-failed" });
    });
    return true;
  });


  dispatch.set("DELETE_ENTRY", (message, sender, sendResponse) => {
    ctx.updateOrDeleteEntry(message.data, "delete").
    then((res) => {
      scheduleIpfsUpload();
      sendResponse(typeof res === "object" ? res : { ok: !!res });
    }).
    catch((e) => {
      logger.error("[VK-bg] DELETE_ENTRY failed:", e?.message || String(e));
      sendResponse({ ok: false, error: e?.message || "delete-failed" });
    });
    return true;
  });
}