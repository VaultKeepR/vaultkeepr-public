"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "@vaultkeepr/logger";

export interface Settings {
  autoLockMs: number;
  lockOnHidden: boolean;
  clipboardClearMs: number;
  panicMode: boolean;
}

export const SETTINGS_STORAGE_KEY = "vk-settings";
export const SETTINGS_CHANGED_EVENT = "vk-settings-changed";

export function defaultSettings(): Settings {
  return {
    autoLockMs: 900_000,
    lockOnHidden: true,
    clipboardClearMs: 30_000,
    panicMode: false
  };
}

/** Panic-mode overrides: the strongest value always wins. */
const PANIC_OVERRIDES = {
  autoLockMs: 60_000,
  clipboardClearMs: 10_000
} as const;

/**
 * Tailwind classes for panic-mode list masking. Put `group` on the row
 * container so hover and keyboard focus reveal the whole row.
 */
export const PANIC_BLUR_CLASS = "blur-[4px] transition-[filter] group-hover:blur-none group-focus-within:blur-none";

/**
 * Effective runtime settings: when panicMode is on, hardening values are
 * forced regardless of what the user stored (their stored values are kept
 * intact and restored when panic mode is turned off). Zero means disabled or
 * never, so panic mode must force its cap instead of treating zero as the
 * strongest value.
 */
export function effectiveSettings(s: Settings): Settings {
  if (!s.panicMode) return s;
  const capped = (value: number, panicMax: number) => (value > 0 ? Math.min(value, panicMax) : panicMax);
  return {
    ...s,
    autoLockMs: capped(s.autoLockMs, PANIC_OVERRIDES.autoLockMs),
    lockOnHidden: true,
    clipboardClearMs: capped(s.clipboardClearMs, PANIC_OVERRIDES.clipboardClearMs)
  };
}

function parseNonNegativeMs(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

export function parseSettings(raw: unknown): Settings {
  const base = defaultSettings();
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;
  return {
    autoLockMs: parseNonNegativeMs(obj.autoLockMs, base.autoLockMs),
    lockOnHidden: typeof obj.lockOnHidden === "boolean" ? obj.lockOnHidden : base.lockOnHidden,
    clipboardClearMs: parseNonNegativeMs(obj.clipboardClearMs, base.clipboardClearMs),
    panicMode: typeof obj.panicMode === "boolean" ? obj.panicMode : base.panicMode
  };
}

/**
 * Migration: older versions persisted an unused HIBP API key in plain
 * localStorage. Rewrite the stored object without it so the secret is gone.
 */
function stripLegacySecrets(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === "object" && "hibpApiKey" in parsed) {
      delete parsed.hibpApiKey;
      return JSON.stringify(parsed);
    }
  } catch (e) { logger.warn("[web] stored settings secret strip failed:", (e as Error)?.message); }
  return null;
}

export function loadSettings(): Settings {
  try {
    if (typeof window === "undefined") return defaultSettings();
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaultSettings();
    const stripped = stripLegacySecrets(raw);
    if (stripped !== null) {
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, stripped);
      } catch (e) { logger.warn("[web] settings save after secret strip failed:", (e as Error)?.message); }
      return parseSettings(JSON.parse(stripped));
    }
    return parseSettings(JSON.parse(raw));
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(s: Settings): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(s));
    window.dispatchEvent(new CustomEvent(SETTINGS_CHANGED_EVENT));
  } catch {}
}

export function useSettings(): { settings: Settings; update(patch: Partial<Settings>): void } {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const settingsRef = useRef<Settings>(settings);

  useEffect(() => {
    const sync = () => {
      const loaded = loadSettings();
      settingsRef.current = loaded;
      setSettings(loaded);
    };
    sync();
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === SETTINGS_STORAGE_KEY) sync();
    };
    window.addEventListener(SETTINGS_CHANGED_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SETTINGS_CHANGED_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);
  }, []);

  return { settings, update };
}
