// @vitest-environment jsdom
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import {
  SETTINGS_CHANGED_EVENT,
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  effectiveSettings,
  loadSettings,
  parseSettings,
  saveSettings,
  useSettings
} from "../../../app/vault/screens/settingsStore";

function Probe({ onRender }: { onRender(api: ReturnType<typeof useSettings>): void }) {
  const api = useSettings();
  onRender(api);
  return null;
}

describe("settingsStore", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("defaults are explicit", () => {
    expect(defaultSettings()).toEqual({
      autoLockMs: 900_000,
      lockOnHidden: true,
      clipboardClearMs: 30_000,
      panicMode: false
    });
  });

  it("effectiveSettings leaves stored settings untouched when panic mode is off", () => {
    const s = { ...defaultSettings(), autoLockMs: 3_600_000, lockOnHidden: false, clipboardClearMs: 120_000 };
    expect(effectiveSettings(s)).toEqual(s);
  });

  it("effectiveSettings forces the strongest hardening values when panic mode is on", () => {
    const s = { ...defaultSettings(), autoLockMs: 3_600_000, lockOnHidden: false, clipboardClearMs: 120_000, panicMode: true };
    expect(effectiveSettings(s)).toEqual({
      ...s,
      autoLockMs: 60_000,
      lockOnHidden: true,
      clipboardClearMs: 10_000
    });
  });

  it("effectiveSettings never relaxes values that are already stronger", () => {
    const s = { ...defaultSettings(), autoLockMs: 30_000, clipboardClearMs: 5_000, panicMode: true };
    const eff = effectiveSettings(s);
    expect(eff.autoLockMs).toBe(30_000);
    expect(eff.clipboardClearMs).toBe(5_000);
  });

  it("effectiveSettings forces panic caps when stored values disable the protections (0 = never/off)", () => {
    const s = { ...defaultSettings(), autoLockMs: 0, lockOnHidden: false, clipboardClearMs: 0, panicMode: true };
    expect(effectiveSettings(s)).toEqual({
      ...s,
      autoLockMs: 60_000,
      lockOnHidden: true,
      clipboardClearMs: 10_000
    });
  });

  it("keeps panic overrides while allowing normal settings changes, then restores stored values on disable", () => {
    saveSettings({ ...defaultSettings(), autoLockMs: 900_000, lockOnHidden: false, clipboardClearMs: 30_000, panicMode: true });
    expect(effectiveSettings(loadSettings())).toMatchObject({
      autoLockMs: 60_000,
      lockOnHidden: true,
      clipboardClearMs: 10_000
    });
    saveSettings({ ...loadSettings(), autoLockMs: 300_000 });
    expect(effectiveSettings(loadSettings()).autoLockMs).toBe(60_000);
    saveSettings({ ...loadSettings(), panicMode: false });
    expect(loadSettings()).toMatchObject({
      autoLockMs: 300_000,
      lockOnHidden: false,
      clipboardClearMs: 30_000,
      panicMode: false
    });
    expect(effectiveSettings(loadSettings()).autoLockMs).toBe(300_000);
  });

  it("parseSettings returns defaults for non-object raw values", () => {
    expect(parseSettings(null)).toEqual(defaultSettings());
    expect(parseSettings(undefined)).toEqual(defaultSettings());
    expect(parseSettings("junk")).toEqual(defaultSettings());
    expect(parseSettings(42)).toEqual(defaultSettings());
    expect(parseSettings([1, 2])).toEqual(defaultSettings());
  });

  it("parseSettings fills missing fields with defaults and ignores unknown fields", () => {
    expect(parseSettings({})).toEqual(defaultSettings());
    expect(parseSettings({ locale: "fr" })).toEqual(defaultSettings());
  });

  it("parseSettings replaces fields of incorrect type with defaults", () => {
    const parsed = parseSettings({
      autoLockMs: "soon",
      lockOnHidden: "yes",
      clipboardClearMs: Number.NaN
    });
    expect(parsed).toEqual(defaultSettings());
  });

  it("parseSettings keeps valid values including zero = never", () => {
    const parsed = parseSettings({
      autoLockMs: 0,
      lockOnHidden: false,
      clipboardClearMs: 0
    });
    expect(parsed).toEqual({ autoLockMs: 0, lockOnHidden: false, clipboardClearMs: 0, panicMode: false });
  });

  it("parseSettings rejects negative durations and floors fractional ms", () => {
    expect(parseSettings({ autoLockMs: -5 }).autoLockMs).toBe(900_000);
    expect(parseSettings({ clipboardClearMs: -1 }).clipboardClearMs).toBe(30_000);
    expect(parseSettings({ autoLockMs: 1500.9 }).autoLockMs).toBe(1500);
  });

  it("loadSettings returns defaults when nothing is stored", () => {
    expect(loadSettings()).toEqual(defaultSettings());
  });

  it("loadSettings returns defaults on malformed JSON without throwing", () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, "{not json");
    expect(loadSettings()).toEqual(defaultSettings());
  });

  it("loadSettings fuses stored partial data with defaults", () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ lockOnHidden: false }));
    const loaded = loadSettings();
    expect(loaded.lockOnHidden).toBe(false);
    expect(loaded.autoLockMs).toBe(900_000);
    expect(loaded.clipboardClearMs).toBe(30_000);
  });

  it("saveSettings persists and dispatches the changed event", () => {
    const listener = vi.fn();
    window.addEventListener(SETTINGS_CHANGED_EVENT, listener);
    try {
      const s = { ...defaultSettings(), autoLockMs: 60_000 };
      saveSettings(s);
      expect(window.localStorage.getItem(SETTINGS_STORAGE_KEY)).toContain('"autoLockMs":60000');
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(SETTINGS_CHANGED_EVENT, listener);
    }
  });

  it("saveSettings and loadSettings round-trip", () => {
    const s = { ...defaultSettings(), autoLockMs: 120_000 };
    saveSettings(s);
    expect(loadSettings()).toEqual(s);
  });

  it("loadSettings strips a legacy hibpApiKey secret from storage", () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ autoLockMs: 300_000, lockOnHidden: false, clipboardClearMs: 5_000, hibpApiKey: "leaked-key" })
    );
    const loaded = loadSettings();
    expect(loaded).toEqual({ autoLockMs: 300_000, lockOnHidden: false, clipboardClearMs: 5_000, panicMode: false });
    const stored = JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY)!);
    expect(stored).not.toHaveProperty("hibpApiKey");
    expect(stored.autoLockMs).toBe(300_000);
  });

  it("useSettings initializes from storage and update merges, persists and re-renders", () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ autoLockMs: 300_000 }));
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const ref: { current: ReturnType<typeof useSettings> | null } = { current: null };
    try {
      act(() => {
        root.render(React.createElement(Probe, { onRender: (api: ReturnType<typeof useSettings>) => { ref.current = api; } }));
      });
      const api = ref.current!;
      expect(api.settings.autoLockMs).toBe(300_000);
      expect(api.settings.clipboardClearMs).toBe(30_000);

      const listener = vi.fn();
      window.addEventListener(SETTINGS_CHANGED_EVENT, listener);
      try {
        act(() => {
          api.update({ autoLockMs: 60_000 });
        });
      } finally {
        window.removeEventListener(SETTINGS_CHANGED_EVENT, listener);
      }
      const updated = ref.current!;
      expect(updated.settings.autoLockMs).toBe(60_000);
      expect(updated.settings.clipboardClearMs).toBe(30_000);
      expect(listener).toHaveBeenCalledTimes(1);
      const stored = JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY)!);
      expect(stored.autoLockMs).toBe(60_000);
      expect(stored.clipboardClearMs).toBe(30_000);
    } finally {
      root.unmount();
      container.remove();
    }
  });

  it("useSettings updates another live hook on same-tab changes and storage events", () => {
    const mount = () => {
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = createRoot(container);
      const ref: { current: ReturnType<typeof useSettings> | null } = { current: null };
      act(() => {
        root.render(React.createElement(Probe, { onRender: (api: ReturnType<typeof useSettings>) => { ref.current = api; } }));
      });
      return {
        ref,
        unmount: () => {
          root.unmount();
          container.remove();
        }
      };
    };
    const first = mount();
    const second = mount();
    try {
      act(() => {
        saveSettings({ ...defaultSettings(), panicMode: true, autoLockMs: 60_000 });
      });
      expect(second.ref.current!.settings.panicMode).toBe(true);
      expect(second.ref.current!.settings.autoLockMs).toBe(60_000);

      act(() => {
        window.localStorage.setItem(
          SETTINGS_STORAGE_KEY,
          JSON.stringify({ ...defaultSettings(), panicMode: false, autoLockMs: 300_000 })
        );
        window.dispatchEvent(new StorageEvent("storage", { key: SETTINGS_STORAGE_KEY }));
      });
      expect(first.ref.current!.settings.panicMode).toBe(false);
      expect(first.ref.current!.settings.autoLockMs).toBe(300_000);
    } finally {
      first.unmount();
      second.unmount();
    }
  });
});
