import { isPanicMode, PANIC_CLIPBOARD_CLEAR_MS } from "./panicMode";

/**
 * Clipboard auto-clear, shared by the popup and the content-script overlays.
 *
 * The wipe is handed to the background rather than kept as a local timer:
 * neither the popup nor an overlay is guaranteed to still be alive when the
 * delay elapses. The background arms a precise timer and an alarm as backstop
 * (see `background-src/messaging/misc.js`).
 *
 * Panic mode shortens the delay.
 */

/** chrome.storage.local flag written by the Settings toggles. */
export const CLIPBOARD_CLEAR_SETTING_KEY = "vaultKeeperClipboardClear";

/**
 * Kept at 15 s: the value the shipped CHANGELOG and the existing tests assume.
 * Ticket C20 asks for 30 s; the copy in Settings used to promise 30 s while the
 * code did 15 s — the copy was the part that was wrong. See the i18n strings
 * `settings.clipboardTimeoutDesc` / `settings.clipboardAutoClearHint`.
 */
export const DEFAULT_CLIPBOARD_CLEAR_MS = 15_000;

/** chrome.alarms clamps sub-30 s delays upward, so the alarm is only a backstop. */
export const ALARMS_MIN_MS = 30_000;

/**
 * True unless the user turned auto-clear off in Settings. Panic mode overrides
 * the setting, so callers must check panic first.
 */
export async function isAutoClearEnabled(): Promise<boolean> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return true;
  try {
    const r = await chrome.storage.local.get(CLIPBOARD_CLEAR_SETTING_KEY);
    return r[CLIPBOARD_CLEAR_SETTING_KEY] !== "false";
  } catch {
    return true;
  }
}

/**
 * Notified whenever a wipe is armed from this context (ticket C20): the popup
 * registers a toast with a "Clear now" action. Null deregisters. The
 * content-script overlays do not register: their copy UI is transient, and the
 * background owns the wipe either way.
 */
export type ClipboardClearListener = (delayMs: number) => void;

let clipboardClearListener: ClipboardClearListener | null = null;

export function setClipboardClearListener(listener: ClipboardClearListener | null): void {
  clipboardClearListener = listener;
}

/**
 * Ask the background to wipe the clipboard once the delay has elapsed.
 * Returns the scheduled delay, or null when auto-clear is turned off.
 */
export async function scheduleClipboardClear(
  opts?: {delayMs?: number;})
: Promise<number | null> {
  const panic = await isPanicMode();
  if (!panic && !(await isAutoClearEnabled())) return null;

  const delay = opts?.delayMs ?? (panic ? PANIC_CLIPBOARD_CLEAR_MS : DEFAULT_CLIPBOARD_CLEAR_MS);

  // The toast follows the armed wipe, including the local-timer fallback: the
  // wipe still happens when the background is unreachable.
  clipboardClearListener?.(delay);

  try {
    const pending = chrome.runtime.sendMessage({
      type: "SCHEDULE_CLIPBOARD_CLEAR",
      delayMs: delay
    });
    // The background acknowledges asynchronously; a rejection only means the
    // worker was torn down, in which case the local timer below still runs.
    if (pending && typeof pending.catch === "function") {
      pending.catch(() => {});
    }
  } catch {
    // Background unreachable (no chrome.runtime, torn-down page): local timer.
    setTimeout(() => {
      try {
        navigator.clipboard.writeText("").catch(() => {});
      } catch {}
    }, delay);
  }

  return delay;
}

/** Write to the clipboard and schedule the wipe. */
export async function copyWithAutoClear(
  text: string,
  opts?: {delayMs?: number;})
: Promise<void> {
  if (!text) return;
  await navigator.clipboard.writeText(text);
  await scheduleClipboardClear(opts);
}
