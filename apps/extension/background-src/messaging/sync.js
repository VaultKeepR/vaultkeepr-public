








import { getSyncConflict, clearSyncConflict, getLocalBackupBlob } from "../storage.js";
import {
  performExtensionIpfsAutosave,
  fetchVaultFromIpfs,
  diagnoseRemoteVault,
  pollCidAndSyncFromTab,
  startAutoSyncAlarm } from
"../vault-sync.js";






export function registerSyncHandlers(dispatch, ctx) {

  dispatch.set("GET_SYNC_CONFLICT", (message, _sender, sendResponse) => {
    const addr = (message.address || "").toLowerCase();
    if (!addr) {
      sendResponse(null);
      return false;
    }
    getSyncConflict(addr).then(sendResponse);
    return true;
  });


  dispatch.set("SYNC_DIAG", (_message, _sender, sendResponse) => {
    diagnoseRemoteVault()
      .then(sendResponse)
      .catch((e) => sendResponse({ ok: false, error: e?.message || "diag_failed" }));
    return true;
  });

  dispatch.set("RESOLVE_SYNC_CONFLICT", (message, _sender, sendResponse) => {
    const addr = (message.address || "").toLowerCase();
    if (!addr) {
      sendResponse({ ok: false, error: "missing address" });
      return false;
    }
    clearSyncConflict(addr).then(() => sendResponse({ ok: true }));
    return true;
  });


  dispatch.set("GET_STORACHA_SYNC", (message, _sender, sendResponse) => {
    chrome.storage.local.
    get(ctx.STORACHA_SYNC_KEY).
    then((r) => sendResponse(r[ctx.STORACHA_SYNC_KEY] || null));
    return true;
  });


  dispatch.set("GET_LAST_UPLOAD_STATUS", (message, _sender, sendResponse) => {
    chrome.storage.local.
    get([ctx.UPLOAD_STATUS_KEY, ctx.STORACHA_SYNC_KEY]).
    then((r) => {
      const status = r[ctx.UPLOAD_STATUS_KEY] || null;
      const knownCid = r[ctx.STORACHA_SYNC_KEY]?.vaultCid || null;
      if (status) {
        const state = status.state || (status.ok ? "saved" : "failed");
        return sendResponse({ ...status, state, cid: status.cid || knownCid });
      }
      sendResponse(knownCid ? { state: "saved", ok: true, cid: knownCid, error: null, ts: null } : null);
    });
    return true;
  });


  dispatch.set("GET_HAS_LOCAL_BACKUP", (message, _sender, sendResponse) => {


    getLocalBackupBlob().
    then((blob) => sendResponse({ hasBackup: !!blob }));
    return true;
  });


  dispatch.set("SYNC_STORACHA_FROM_TAB", (message, _sender, sendResponse) => {
    chrome.storage.local.
    get(ctx.STORACHA_SYNC_KEY).
    then((r) => sendResponse(r[ctx.STORACHA_SYNC_KEY] || null));
    return true;
  });


  dispatch.set("REQUEST_IPFS_AUTOSAVE", (message, _sender, sendResponse) => {
    performExtensionIpfsAutosave().
    then((r) => sendResponse(r)).
    catch((e) =>
    sendResponse({ ok: false, error: e && e.message || String(e) })
    );
    return true;
  });


  dispatch.set("LOAD_FROM_IPFS", (message, _sender, sendResponse) => {


    fetchVaultFromIpfs().
    then(sendResponse).
    catch((e) => sendResponse({ ok: false, error: e?.message || "Erreur" }));
    return true;
  });




  dispatch.set("RESTART_AUTO_SYNC_ALARM", (message, _sender, sendResponse) => {
    startAutoSyncAlarm().
    then(() => sendResponse({ ok: true })).
    catch((e) => sendResponse({ ok: false, error: e?.message || "Erreur" }));
    return true;
  });


  dispatch.set("SYNC_FROM_IPFS", (message, _sender, sendResponse) => {
    const manual = !!message.manual;
    pollCidAndSyncFromTab({ manual }).
    then((result) => {
      if (manual) {
        sendResponse(
          result && typeof result === "object" ?
          result :
          { ok: false, error: "unknown" }
        );
      } else {
        sendResponse({ ok: true });
      }
    }).
    catch((e) =>
    sendResponse(
      manual ?
      { ok: false, error: e && e.message || "Erreur" } :
      { ok: true }
    )
    );
    return true;
  });
}