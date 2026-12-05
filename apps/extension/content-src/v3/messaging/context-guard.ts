




















import { logger } from "@vaultkeepr/logger";


export function isExtensionContextAlive(): boolean {
  try {
    return (
      typeof chrome !== "undefined" &&
      !!chrome &&
      typeof chrome.runtime !== "undefined" &&
      !!chrome.runtime &&
      typeof chrome.runtime.id !== "undefined" &&
      !!chrome.runtime.id);

  } catch {
    return false;
  }
}

let _reloadScheduled = false;
let _lastReloadAt = 0;
const RELOAD_COOLDOWN_MS = 10_000;
const RELOAD_COOLDOWN_KEY = "vk_last_ctx_reload_at";
const CONTEXT_INVALIDATED_RE = /context invalidated|extension context/i;

function readLastReloadAt(): number {
  let last = _lastReloadAt;
  try {
    const stored = sessionStorage.getItem(RELOAD_COOLDOWN_KEY);
    if (stored) last = Math.max(last, parseInt(stored, 10) || 0);
  } catch {
  }
  return last;
}

function writeLastReloadAt(at: number): void {
  try {
    sessionStorage.setItem(RELOAD_COOLDOWN_KEY, String(at));
  } catch {
  }
}






export function recoverExtensionContext(): void {
  if (_reloadScheduled) return;
  const now = Date.now();
  if (now - readLastReloadAt() < RELOAD_COOLDOWN_MS) return;
  _reloadScheduled = true;
  _lastReloadAt = now;
  writeLastReloadAt(now);
  logger.warn("[VK] Extension context invalidated — reloading tab to recover");
  try {
    if (typeof location !== "undefined" && location.reload) {

      setTimeout(() => {
        _reloadScheduled = false;
        try {
          location.reload();
        } catch {

        }
      }, 0);
    } else {
      _reloadScheduled = false;
    }
  } catch {
    _reloadScheduled = false;
  }
}









export function safeSendMessage(
message: Record<string, unknown>,
callback?: (response: unknown) => void)
: boolean {
  if (!isExtensionContextAlive()) {
    recoverExtensionContext();
    return false;
  }
  try {
    chrome.runtime.sendMessage(message, (response: unknown) => {

      try {
        if (chrome.runtime.lastError) {
          const msg = chrome.runtime.lastError?.message || "";
          if (CONTEXT_INVALIDATED_RE.test(msg) || !isExtensionContextAlive()) {
            recoverExtensionContext();
          } else {
            logger.debug("[VK] message failed (non-fatal):", msg);
          }
          return;
        }
      } catch {

      }
      callback?.(response);
    });
    return true;
  } catch {
    recoverExtensionContext();
    return false;
  }
}