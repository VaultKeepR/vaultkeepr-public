/**
 * Clipboard auto-clear request, used by the content-script overlays and by the
 * `clipboard` fill strategy in `fill-handler.ts`.
 *
 * The background owns the policy: it reads the Settings toggle and panic mode,
 * picks the delay, arms a precise timer and messages the tabs back. Callers
 * therefore only need to fire the request, not to know the delay.
 */

export const SCHEDULE_CLIPBOARD_CLEAR = "SCHEDULE_CLIPBOARD_CLEAR";

/** Ask the background to wipe the clipboard once the configured delay elapses. */
export function requestClipboardClear(): void {
  try {
    const pending = chrome.runtime.sendMessage({ type: SCHEDULE_CLIPBOARD_CLEAR });
    // No receiver (torn-down background) rejects; nothing to do about it here.
    if (pending && typeof pending.catch === "function") {
      pending.catch(() => {});
    }
  } catch {
    // chrome.runtime unavailable in this context.
  }
}
