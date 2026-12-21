import { useCallback, useEffect, useRef, useState } from "react";
import { effectiveSettings, loadSettings } from "./settingsStore";

export type CopyFlashStatus = "copied" | "failed";

interface CopyFlashSlot {
  key: string;
  status: CopyFlashStatus;
}

export interface CopyOptions {
  clear?: boolean;
}

export interface UseCopyFlashOptions {
  flashMs?: number;
  clipboardClearMs?: number | (() => number);
}

let clipboardClearTimer: number | null = null;

export function cancelPendingClipboardClear(): void {
  if (clipboardClearTimer !== null) {
    window.clearTimeout(clipboardClearTimer);
    clipboardClearTimer = null;
  }
}

export function defaultClipboardClearMs(): number {
  return effectiveSettings(loadSettings()).clipboardClearMs;
}

export function resolveClipboardClearMs(opts?: UseCopyFlashOptions): number {
  const raw = opts?.clipboardClearMs ?? defaultClipboardClearMs;
  const value = typeof raw === "function" ? raw() : raw;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

export function scheduleClipboardClear(delayMs: number): void {
  cancelPendingClipboardClear();
  clipboardClearTimer = window.setTimeout(() => {
    clipboardClearTimer = null;
    try {
      void navigator.clipboard.writeText("").catch(() => {});
    } catch {}
  }, delayMs);
}

/** Arm the configured wipe after a successful sensitive copy made outside the hook. */
export function scheduleDefaultClipboardClear(): void {
  cancelPendingClipboardClear();
  const clearMs = resolveClipboardClearMs();
  if (clearMs > 0) scheduleClipboardClear(clearMs);
}

export function flashElapsed(now: number, start: number, flashMs: number): boolean {
  return now - start >= flashMs;
}

export function useCopyFlash(opts?: UseCopyFlashOptions) {
  const [slot, setSlot] = useState<CopyFlashSlot | null>(null);
  const timerRef = useRef<number | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const flashMs = opts?.flashMs ?? 1500;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const armTimer = useCallback(() => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setSlot(null);
    }, flashMs);
  }, [clearTimer, flashMs]);

  useEffect(() => clearTimer, [clearTimer]);

  const copy = useCallback(
    async (text: string, label: string, copyOpts?: CopyOptions): Promise<boolean> => {
      let succeeded = false;
      try {
        await navigator.clipboard.writeText(text);
        succeeded = true;
      } catch {
        succeeded = false;
      }
      setSlot({ key: label, status: succeeded ? "copied" : "failed" });
      armTimer();
      if (succeeded) {
        cancelPendingClipboardClear();
        const effective = effectiveSettings(loadSettings());
        const clearMs = resolveClipboardClearMs(optsRef.current);
        if (((copyOpts?.clear ?? false) || effective.panicMode) && clearMs > 0) scheduleClipboardClear(clearMs);
      }
      return succeeded;
    },
    [armTimer]
  );

  const copyWithFlash = useCallback(
    (key: string) => {
      setSlot({ key, status: "copied" });
      armTimer();
    },
    [armTimer]
  );

  return {
    copied: slot && slot.status === "copied" ? slot.key : null,
    failed: slot && slot.status === "failed" ? slot.key : null,
    copy,
    copyWithFlash
  };
}
