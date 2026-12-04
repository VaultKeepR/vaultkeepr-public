import { useEffect, useState } from "react";

/**
 * Panic mode (extension): one switch that forces the strongest local
 * hardening. Unlike the web app, the extension stores settings as string
 * flags in chrome.storage.local — panic mode follows the same convention.
 *
 * Forced while active:
 * - clipboard auto-clear delay drops to PANIC_CLIPBOARD_CLEAR_MS
 * - entry list titles/usernames are blurred (revealed on hover)
 * - generated-password history is purged (on toggle, both ways)
 * Turning it OFF locks the vault first (handled in SettingsView).
 */
export const PANIC_STORAGE_KEY = "vaultKeeperPanicMode";
export const PANIC_CLIPBOARD_CLEAR_MS = 5_000;

export async function isPanicMode(): Promise<boolean> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return false;
  const r = await chrome.storage.local.get(PANIC_STORAGE_KEY);
  return r[PANIC_STORAGE_KEY] === "true";
}

export async function setPanicMode(on: boolean): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [PANIC_STORAGE_KEY]: String(on) });
}

export function usePanicMode(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    isPanicMode().then((v) => {
      if (alive) setOn(v);
    });
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return () => { alive = false; };
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === "local" && PANIC_STORAGE_KEY in changes) {
        setOn(changes[PANIC_STORAGE_KEY].newValue === "true");
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);
  return on;
}
