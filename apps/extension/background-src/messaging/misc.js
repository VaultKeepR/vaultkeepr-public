








import { logger } from "@vaultkeepr/logger";
import { getCachedPasswordAsync, getStoredSecretKey } from "../storage.js";






/** chrome.storage.local flag written by the Settings toggles. */
const CLIPBOARD_CLEAR_SETTING_KEY = "vaultKeeperClipboardClear";

/** Panic mode forces a shorter delay; same flag the popup and overlays read. */
const PANIC_MODE_SETTING_KEY = "vaultKeeperPanicMode";
const PANIC_CLIPBOARD_CLEAR_MS = 5_000;

/** Kept at 15 s, matching the shipped behaviour and the existing tests. */
const CLIPBOARD_CLEAR_DEFAULT_MS = 15_000;

const CLIPBOARD_CLEAR_MIN_MS = 5_000;
const CLIPBOARD_CLEAR_MAX_MS = 120_000;

/** chrome.alarms clamps anything shorter, so it only ever serves as a backstop. */
const CLIPBOARD_CLEAR_ALARM = "vaultKeeperClipboardClear";
const CLIPBOARD_ALARM_FLOOR_MS = 60_000;

/** Pending precise wipe timer; the alarm of the same purpose is only a backstop. */
let clipboardClearTimer = null;

/**
 * Arm the clipboard wipe.
 *
 * `setTimeout` gives the real delay: the alarms API silently clamps sub-30 s
 * delays upward, so relying on the alarm alone would clear 15 s (and 5 s in
 * panic mode) late. The alarm is armed at the same time as a backstop, in case
 * the service worker is torn down before the timer fires.
 */
function armClipboardClear(delayMs) {
  if (clipboardClearTimer) {
    clearTimeout(clipboardClearTimer);
  }
  clipboardClearTimer = setTimeout(() => {
    clipboardClearTimer = null;
    clearClipboardInTabs();
  }, delayMs);

  try {
    chrome.alarms.create(CLIPBOARD_CLEAR_ALARM, {
      delayInMinutes: Math.max(delayMs, CLIPBOARD_ALARM_FLOOR_MS) / 60_000
    });
  } catch {
    // Alarms unavailable: the timer above still covers a live worker.
  }
}

/**
 * Message every tab so any live content script wipes the clipboard. The alarm
 * path in `navigation.js` only reaches the active tab of the current window,
 * which misses the case where focus moved to another app or window.
 */
function clearClipboardInTabs() {
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      if (!tab.id) continue;
      try {
        chrome.tabs.sendMessage(tab.id, { type: "CLEAR_CLIPBOARD" }).catch(() => {});
      } catch {}
    }
  });
}

/** Cancel a pending wipe, e.g. when the user disables the feature mid-countdown. */
export function cancelClipboardClear() {
  if (clipboardClearTimer) {
    clearTimeout(clipboardClearTimer);
    clipboardClearTimer = null;
  }
  try {
    chrome.alarms.clear(CLIPBOARD_CLEAR_ALARM);
  } catch {}
}

/** Resolve the delay to use, or null when the user disabled auto-clear. */
async function resolveClearDelay(requested) {
  const r = await chrome.storage.local
    .get([CLIPBOARD_CLEAR_SETTING_KEY, PANIC_MODE_SETTING_KEY])
    .catch(() => ({}));
  const panic = r[PANIC_MODE_SETTING_KEY] === "true";
  // Panic mode forces auto-clear on: it outranks the Settings toggle, matching
  // the popup's `scheduleClipboardClear`.
  if (r[CLIPBOARD_CLEAR_SETTING_KEY] === "false" && !panic) return null;

  const raw = Number(requested);
  const base = Number.isFinite(raw) && raw > 0 ? raw : CLIPBOARD_CLEAR_DEFAULT_MS;
  // Panic mode overrides the caller's delay rather than the other way round.
  const delay = panic ? Math.min(base, PANIC_CLIPBOARD_CLEAR_MS) : base;
  return Math.max(CLIPBOARD_CLEAR_MIN_MS, Math.min(delay, CLIPBOARD_CLEAR_MAX_MS));
}

export function registerMiscHandlers(dispatch, ctx) {

  dispatch.set("SCHEDULE_CLIPBOARD_CLEAR", (message, sender, sendResponse) => {
    (async () => {
      const delayMs = await resolveClearDelay(message.delayMs);
      if (delayMs === null) {
        // Auto-clear is off. Do not arm a new timer, but leave any wipe already
        // armed for an earlier copy in place: that secret is still sitting in
        // the clipboard, and the opt-out only covers copies made from now on.
        sendResponse({ ok: true, skipped: "disabled" });
        return;
      }
      armClipboardClear(delayMs);
      sendResponse({ ok: true, delayMs });
    })();
    return true;
  });


  dispatch.set("CLEAR_CLIPBOARD_NOW", (message, sender, sendResponse) => {
    cancelClipboardClear();
    clearClipboardInTabs();
    sendResponse({ ok: true });
    return false;
  });


  dispatch.set("NEVER_SAVE_SITE", (message, sender, sendResponse) => {
    (async () => {
      try {
        const key = "vk_never_save_sites";
        const r = await chrome.storage.local.get(key);
        const list = Array.isArray(r[key]) ? r[key] : [];
        const host = String(message.host).toLowerCase();
        if (!list.includes(host)) {
          list.push(host);
          await chrome.storage.local.set({ [key]: list });
        }
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message });
      }
    })();
    return true;
  });




  dispatch.set("GET_NEVER_SAVE_SITES", (message, sender, sendResponse) => {
    chrome.storage.local.
    get("vk_never_save_sites").
    then((r) => {
      const list = Array.isArray(r.vk_never_save_sites) ?
      r.vk_never_save_sites :
      [];
      sendResponse({ ok: true, sites: list });
    }).
    catch((e) => sendResponse({ ok: false, error: e?.message }));
    return true;
  });



  dispatch.set("REMOVE_NEVER_SAVE_SITE", (message, sender, sendResponse) => {
    (async () => {
      try {
        const key = "vk_never_save_sites";
        const r = await chrome.storage.local.get(key);
        const list = Array.isArray(r[key]) ? r[key] : [];
        const host = String(message.host).toLowerCase();
        const next = list.filter((h) => h !== host);
        await chrome.storage.local.set({ [key]: next });
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message });
      }
    })();
    return true;
  });


  dispatch.set("GET_EXTENSION_CONNECTED", (message, sender, sendResponse) => {

    (async () => {
      const [pwd, sk] = await Promise.all([
        getCachedPasswordAsync(),
        getStoredSecretKey()
      ]);
      sendResponse({ connected: !!(pwd || sk) });
    })();
    return true;
  });


  dispatch.set("GET_WEBSITE_RULES", (message, sender, sendResponse) => {
    try {
      const hostname = String(message.hostname || "").toLowerCase();



      const bundled = ctx.websiteRulesBundled;
      sendResponse({
        ok: true,
        hostname,
        rules: bundled,
        source: "bundled"
      });
    } catch (e) {
      sendResponse({ ok: false, error: e?.message || "Rules load failed" });
    }
    return false;
  });


  dispatch.set("VK_DETECTION_STATS_FLUSH", (message, sender, sendResponse) => {
    try {

      var snapshot = message.stats || {};
      var key = "vk_stats_" + Date.now();
      chrome.storage.local.set({ [key]: snapshot }, function () {

        chrome.storage.local.get(null, function (all) {
          var statKeys = Object.keys(all).filter(function (k) {
            return k.startsWith("vk_stats_");
          });
          if (statKeys.length > 50) {
            var toRemove = statKeys.
            sort().
            slice(0, statKeys.length - 50);
            chrome.storage.local.remove(toRemove);
          }
        });
      });
      sendResponse({ ok: true });
    } catch (e) {
      sendResponse({ ok: false, error: e && e.message || "Flush failed" });
    }
    return false;
  });
}