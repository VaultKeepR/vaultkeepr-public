








import {
  sanitizeForChromeMessage,
  urlMatchesEntry } from
"./utils.js";
import { STORAGE_KEYS, getVaultEntries } from "./storage.js";

import { logger } from "@vaultkeepr/logger";





function pickBestEntry(entries, pageUrl) {
  if (!entries.length) return null;
  if (entries.length === 1) return entries[0];
  try {
    const pageHost = new URL(pageUrl).hostname.replace(/^www\./, "").toLowerCase();
    const scored = entries.map((e) => {
      let score = 0;
      try {
        const raw = e.url?.startsWith("http") ? e.url : "https://" + e.url;
        const entryHost = new URL(raw).hostname.replace(/^www\./, "").toLowerCase();

        if (entryHost === pageHost) score += 100;else

        if (pageHost.endsWith("." + entryHost)) {
          const depth = pageHost.split(".").length - entryHost.split(".").length;
          score += 50 + Math.min(depth, 5) * 5;
        } else

        if (entryHost.endsWith("." + pageHost)) score += 30;

        if (e.lastUsedAt) {
          const daysSinceUse = (Date.now() - new Date(e.lastUsedAt).getTime()) / 86400000;
          if (daysSinceUse < 1) score += 30;else
          if (daysSinceUse < 7) score += 20;else
          if (daysSinceUse < 30) score += 10;
        }
      } catch {}
      return { entry: e, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0].entry;
  } catch {
    return entries[0];
  }
}


const UPLOAD_STATUS_KEY = STORAGE_KEYS.UPLOAD_STATUS;

let globalSyncState = "idle";
let globalSyncError = null;
let lastSyncSuccessTime = null;
const tabMatchCounts = new Map();
let successBadgeTimer = null;







async function countMatchingEntries(url) {
  if (!url) return 0;
  const { entries, locked } = await getVaultEntries();
  if (locked || !entries.length) return 0;
  return entries.filter((e) => urlMatchesEntry(e.url, url)).length;
}




async function refreshTabBadge(tabId, url) {
  const count = await countMatchingEntries(url);
  tabMatchCounts.set(tabId, count);
  void updateUI(tabId);
}





async function updateUI(targetTabId) {
  try {
    const tabs = targetTabId ?
    [{ id: targetTabId }] :
    await chrome.tabs.query({ active: true, currentWindow: true });

    for (const tab of tabs) {
      const tabId = tab.id;
      if (!tabId) continue;

      const count = tabMatchCounts.get(tabId) || 0;
      let text = "";
      let color = "";
      let title = "VaultKeepR";

      if (globalSyncState === "error") {
        text = "!";
        color = "#ef4444";
        title = `VaultKeepR -- Erreur de sync : ${globalSyncError || "verifiez votre connexion"}`;
      } else if (globalSyncState === "syncing") {
        text = "\u25cf";
        color = "#3b82f6";
        title = "VaultKeepR -- Synchronisation IPFS en cours...";
      } else if (count > 0) {
        // No numbers anywhere on the toolbar — user rejected the credentials
        // counter, badge AND tooltip (BW/PP keep both clean).
        text = "";
        title = "VaultKeepR -- identifiants disponibles pour ce site";
      } else if (globalSyncState === "success") {
        text = "\u2713";
        color = "#22c55e";
        const timeStr = lastSyncSuccessTime ?
        ` a ${new Date(lastSyncSuccessTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` :
        "";
        title = `VaultKeepR -- Coffre synchronise${timeStr}`;
      }

      await chrome.action.setBadgeText({ tabId, text });
      if (color) await chrome.action.setBadgeBackgroundColor({ tabId, color });
      await chrome.action.setTitle({ tabId, title });
    }
  } catch (e) {
    if (typeof __DEV__ !== "undefined" && __DEV__)
    logger.warn("[VK-nav] updateUI failed:", e);
  }
}






function setGlobalSyncState(state, error = null) {
  globalSyncState = state;
  globalSyncError = error;
  if (state === "success") {
    lastSyncSuccessTime = Date.now();
    if (successBadgeTimer) clearTimeout(successBadgeTimer);
    successBadgeTimer = setTimeout(() => {
      globalSyncState = "idle";
      void updateUI();
    }, 5000);




    try {
      void chrome.alarms.create("vk-success-badge-clear", {
        delayInMinutes: 0.5
      });
    } catch (_) {}
  } else if (state !== "idle") {
    if (successBadgeTimer) clearTimeout(successBadgeTimer);
  }
  void updateUI();
}





// Enregistre le résultat du dernier envoi : c'est le CID affiché dans Réglages.
// Aucune notification ici (une synchro automatique ne doit pas notifier à chaque envoi).
function recordUploadStatus(result) {
  const state = result.state || (result.ok ? "saved" : "failed");
  const status = {
    state,
    ok: state === "saved",
    cid: result.cid || null,
    error: state === "failed" ? result.error || "Upload échoué" : null,
    ts: Date.now()
  };
  chrome.storage.local.set({ [UPLOAD_STATUS_KEY]: status });
  if (state === "pending") setGlobalSyncState("syncing");
  else if (state === "saved") setGlobalSyncState("success");
  else setGlobalSyncState("error", status.error);
  return status;
}

function notifyUploadResult(result) {
  recordUploadStatus(result);
  const state = result.state || (result.ok ? "saved" : "failed");
  if (state === "pending") return;

  const title = state === "saved" ?
  "Vault enregistre sur IPFS" :
  "Echec de l'enregistrement";
  const message = state === "saved" ?
  "CID : " + (result.cid || "\u2014") :
  result.error || "Erreur inconnue";
  try {
    const notifOpts = { type: "basic", title, message };
    const manifest = chrome.runtime.getManifest();
    const icons = manifest?.icons;
    if (icons) {
      const iconPath = icons["128"] || icons["48"] || icons["16"];
      if (iconPath) notifOpts.iconUrl = chrome.runtime.getURL(iconPath);
    }
    chrome.notifications.create("vault-upload-" + Date.now(), notifOpts);
  } catch (notifErr) {
    if (typeof __DEV__ !== "undefined" && __DEV__)
    logger.warn("[VK-nav] Notification failed:", notifErr);
  }
}



function setupTabListeners() {

  chrome.tabs.onActivated.addListener(async (activeInfo) => {
    try {
      const tab = await chrome.tabs.get(activeInfo.tabId);
      if (tab?.url) {
        await refreshTabBadge(activeInfo.tabId, tab.url);
      }
    } catch (_) {}
  });


  chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (changeInfo.url || changeInfo.status === "complete") {
      const url = changeInfo.url || tab.url;
      if (url) {
        await refreshTabBadge(tabId, url);
      }
    }

    if (changeInfo.status === "loading" || changeInfo.url) {
      chrome.action.setBadgeText({ tabId, text: "" });
    }
  });


  chrome.tabs.onRemoved.addListener((tabId) => {
    tabMatchCounts.delete(tabId);
  });
}



function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "vk-autofill",
      title: "VaultKeepR -- Autofill",
      contexts: ["editable"]
    });
    chrome.contextMenus.create({
      id: "vk-generate-password",
      title: "VaultKeepR -- Generate password",
      contexts: ["editable"]
    });
  });

  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (!tab?.id) return;

    if (info.menuItemId === "vk-autofill") {
      const { entries, locked } = await getVaultEntries();
      if (locked || !entries.length) return;
      const matching = entries.filter((e) => urlMatchesEntry(e.url, tab.url));
      const entry = pickBestEntry(matching, tab.url);
      if (!entry) return;
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: "FILL",
          username: entry.username || "",
          password: entry.password || "",
          entryUrl: entry.url || ""
        });
      } catch (_) {}
    } else if (info.menuItemId === "vk-generate-password") {











      try {
        await chrome.tabs.sendMessage(tab.id, { type: "VK_OPEN_GENERATE" });
      } catch (_) {
        try {
          await chrome.action.openPopup();
        } catch (__) {
          chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
        }
      }
    }
  });
}



function setupCommands() {
  chrome.commands.onCommand.addListener(async (command) => {
    if (command === "autofill-login") {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      });
      if (!tab?.id || !tab.url) return;
      const { entries, locked } = await getVaultEntries();
      if (locked || !entries.length) return;
      const matching = entries.filter((e) => urlMatchesEntry(e.url, tab.url));
      const entry = pickBestEntry(matching, tab.url);
      if (!entry) return;
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: "FILL",
          username: entry.username || "",
          password: entry.password || "",
          entryUrl: entry.url || ""
        });
      } catch (_) {}
    } else if (command === "open-generator") {
















      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      });
      if (activeTab?.id) {
        try {
          await chrome.tabs.sendMessage(activeTab.id, { type: "VK_OPEN_GENERATE" });
          return;
        } catch (_) {

        }
      }
      try {
        await chrome.action.openPopup();
      } catch (_) {
        chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
      }
    }
  });
}



function setupOnInstalled() {
  chrome.runtime.onInstalled.addListener(() => {
    setupContextMenus();
    void updateUI();
  });
}



function setupClipboardAlarm() {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "vaultKeeperClipboardClear") {

      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        for (const tab of tabs) {
          if (!tab.id) continue;
          chrome.tabs.
          sendMessage(tab.id, { type: "CLEAR_CLIPBOARD" }).
          catch(() => {});
        }
      });
    } else if (alarm.name === "vk-success-badge-clear") {


      globalSyncState = "idle";
      void updateUI();
    }
  });
}







export function setupNavigationHandlers() {
  setupTabListeners();
  setupContextMenus();
  setupCommands();
  setupOnInstalled();
  setupClipboardAlarm();
  void updateUI();

  logger.debug("[VK-nav] Navigation handlers initialized");
}



export {
  refreshTabBadge,
  updateUI,
  countMatchingEntries,
  setGlobalSyncState,
  notifyUploadResult,
  recordUploadStatus };