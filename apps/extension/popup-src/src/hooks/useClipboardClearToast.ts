import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useLocale } from "../context/LocaleContext";
import { setClipboardClearListener } from "../lib/secureClipboard";

/**
 * The popup's "Clear now" toast (ticket C20).
 *
 * Mounted once in `App`: every popup copy funnels through `copyWithAutoClear`,
 * so a single listener covers every copy site. The toast carries the armed
 * delay as its duration, so it dismisses itself when the background wipes the
 * clipboard, and its action defers to the background's CLEAR_CLIPBOARD_NOW
 * handler, which also cancels the armed timer. Repeated copies reuse the same
 * toast id: sonner replaces the toast instead of stacking one per copy.
 */
export function useClipboardClearToast(): void {
  const { t } = useLocale();
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    setClipboardClearListener((delayMs) => {
      const seconds = Math.max(1, Math.round(delayMs / 1000));
      toast(
        tRef.current("common.clipboardClearCountdown").replace("{n}", String(seconds)),
        {
          id: "vk-clipboard-clear",
          duration: delayMs,
          action: {
            label: tRef.current("common.clipboardClearNow"),
            onClick: () => {
              try {
                const pending = chrome.runtime.sendMessage({ type: "CLEAR_CLIPBOARD_NOW" });
                if (pending && typeof pending.catch === "function") {
                  pending.catch(() => {});
                }
              } catch {
                // Background unreachable: the armed timer still wipes.
              }
            }
          }
        }
      );
    });
    return () => setClipboardClearListener(null);
  }, []);
}