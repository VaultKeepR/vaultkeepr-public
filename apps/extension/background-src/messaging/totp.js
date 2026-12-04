







import { urlMatchesEntry } from "../utils.js";
import { getTOTPCode, getTOTPRemainingSeconds } from "@vaultkeepr/core";
import { logger } from "@vaultkeepr/logger";





export function registerTotpHandlers(dispatch) {

  dispatch.set("GET_TOTP_FOR_SITE", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const { vaultEntries, vaultLocked } =
        await chrome.storage.session.get(["vaultEntries", "vaultLocked"]);
        if (vaultLocked || !Array.isArray(vaultEntries)) {
          sendResponse(null);
          return;
        }
        let match;
        if (message.entryId) {
          match = vaultEntries.find(
            (e) => e.id === message.entryId && e.totpSecret
          );
        }
        if (!match) {
          match = vaultEntries.find(
            (e) => e.totpSecret && urlMatchesEntry(e.url, message.url)
          );
        }
        if (!match) {
          sendResponse(null);
          return;
        }

        const code = getTOTPCode(match.totpSecret, match.totpAlgorithm);
        const remaining = getTOTPRemainingSeconds();
        sendResponse({ code, remaining, period: 30, entryId: match.id });
      } catch (err) {
        logger.error("[VK-bg] GET_TOTP_FOR_SITE error:", err);
        sendResponse(null);
      }
    })();
    return true;
  });


  dispatch.set("GET_TOTPS_FOR_SITE", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const { vaultEntries, vaultLocked } =
        await chrome.storage.session.get(["vaultEntries", "vaultLocked"]);
        if (vaultLocked || !Array.isArray(vaultEntries)) {
          sendResponse({ entries: [] });
          return;
        }
        const norm = (s) => String(s || "").trim().toLowerCase();
        const wantedUsername = norm(message.username);
        const matches = vaultEntries.filter(
          (e) => e.totpSecret && urlMatchesEntry(e.url, message.url)
        );
        const sorted = matches.slice().sort((a, b) => {
          if (message.entryId) {
            if (a.id === message.entryId) return -1;
            if (b.id === message.entryId) return 1;
          }
          if (wantedUsername) {
            const aMatch = norm(a.username) === wantedUsername;
            const bMatch = norm(b.username) === wantedUsername;
            if (aMatch && !bMatch) return -1;
            if (bMatch && !aMatch) return 1;
          }
          return norm(a.username).localeCompare(norm(b.username));
        });
        if (sorted.length === 0) {
          sendResponse({ entries: [] });
          return;
        }
        const entries = sorted.map((e) => {
          const code = getTOTPCode(e.totpSecret, e.totpAlgorithm);
          return {
            id: e.id,
            label: e.username || e.url,
            url: e.url,
            code
          };
        });
        sendResponse({
          entries,
          remaining: getTOTPRemainingSeconds(),
          period: 30
        });
      } catch (err) {
        logger.error("[VK-bg] GET_TOTPS_FOR_SITE error:", err);
        sendResponse({ entries: [] });
      }
    })();
    return true;
  });
}