import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EXACT_HOST_SETTING_KEY,
  isExactHostMatchEnabled,
  loadExactHostMatchSetting,
  setExactHostMatchEnabled
} from "../../lib/exact-host-setting";
import { matchesCredentialOrigin } from "../../lib/credential-origin";
import { urlMatches } from "../../content-src/utils";
import { urlMatchesEntry } from "../../background-src/utils.js";

const originalChrome = (globalThis as Record<string, unknown>).chrome;

afterEach(() => {
  setExactHostMatchEnabled(false);
  if (originalChrome === undefined) {
    delete (globalThis as Record<string, unknown>).chrome;
  } else {
    (globalThis as Record<string, unknown>).chrome = originalChrome;
  }
  vi.restoreAllMocks();
});

describe("opt-in exact host setting", () => {
  it("defaults to off: eTLD+1 matching unchanged", () => {
    expect(isExactHostMatchEnabled()).toBe(false);
    expect(matchesCredentialOrigin("https://example.com", "https://accounts.example.com")).toBe(true);
    expect(urlMatches({ url: "https://example.com" }, "https://accounts.example.com")).toBe(true);
    expect(urlMatchesEntry("https://example.com", "https://accounts.example.com")).toBe(true);
  });

  it("applies exact-host policy to content and background callers once enabled", () => {
    setExactHostMatchEnabled(true);
    expect(isExactHostMatchEnabled()).toBe(true);
    expect(urlMatches({ url: "https://example.com" }, "https://accounts.example.com")).toBe(false);
    expect(urlMatchesEntry("https://example.com", "https://accounts.example.com")).toBe(false);
    expect(urlMatches({ url: "https://example.com" }, "https://www.example.com")).toBe(true);
    expect(urlMatchesEntry("https://example.com", "https://www.example.com")).toBe(true);
    // Explicit options override the cached setting for unit callers.
    expect(urlMatchesEntry("https://example.com", "https://accounts.example.com", { exactHost: false })).toBe(true);
    setExactHostMatchEnabled(false);
    expect(urlMatchesEntry("https://example.com", "https://accounts.example.com")).toBe(true);
  });

  it("loads the stored boolean via callback-style chrome.storage.local.get", async () => {
    const get = vi.fn((_key: string, cb: (result: Record<string, unknown>) => void) => {
      cb({ [EXACT_HOST_SETTING_KEY]: true });
    });
    (globalThis as Record<string, unknown>).chrome = { storage: { local: { get } } };
    await expect(loadExactHostMatchSetting()).resolves.toBe(true);
    expect(get).toHaveBeenCalledWith(EXACT_HOST_SETTING_KEY, expect.any(Function));
    expect(isExactHostMatchEnabled()).toBe(true);
    expect(matchesCredentialOrigin("https://example.com", "https://accounts.example.com")).toBe(false);
  });

  it("loads the stored boolean via promise-style chrome.storage.local.get", async () => {
    const get = vi.fn().mockResolvedValue({ [EXACT_HOST_SETTING_KEY]: true });
    (globalThis as Record<string, unknown>).chrome = { storage: { local: { get } } };
    await expect(loadExactHostMatchSetting()).resolves.toBe(true);
    expect(isExactHostMatchEnabled()).toBe(true);
  });

  it("keeps exact-host off when storage is absent or returns a non-boolean", async () => {
    delete (globalThis as Record<string, unknown>).chrome;
    await expect(loadExactHostMatchSetting()).resolves.toBe(false);
    const get = vi.fn((_key: string, cb: (result: Record<string, unknown>) => void) => {
      cb({ [EXACT_HOST_SETTING_KEY]: "true" });
    });
    (globalThis as Record<string, unknown>).chrome = { storage: { local: { get } } };
    await expect(loadExactHostMatchSetting()).resolves.toBe(false);
    expect(isExactHostMatchEnabled()).toBe(false);
  });

  it("ignores a stale load result when a newer change landed while it was pending", async () => {
    let pending: ((result: Record<string, unknown>) => void) | undefined;
    const get = vi.fn((_key: string, cb: (result: Record<string, unknown>) => void) => {
      pending = cb;
      return undefined;
    });
    (globalThis as Record<string, unknown>).chrome = { storage: { local: { get } } };
    const loaded = loadExactHostMatchSetting();
    // Simulates a newer update landing before the read returns.
    setExactHostMatchEnabled(true);
    pending?.({ [EXACT_HOST_SETTING_KEY]: false });
    await expect(loaded).resolves.toBe(true);
    expect(isExactHostMatchEnabled()).toBe(true);
  });

  it("a startup read finishing late cannot overwrite a newer storage change event", async () => {
    vi.resetModules();
    type Listener = (changes: Record<string, { newValue?: unknown }>, area: string) => void;
    const listeners: Listener[] = [];
    let pending: ((result: Record<string, unknown>) => void) | undefined;
    const get = vi.fn((_key: string, cb: (result: Record<string, unknown>) => void) => {
      pending = cb;
      return undefined;
    });
    (globalThis as Record<string, unknown>).chrome = {
      storage: {
        local: { get },
        onChanged: { addListener: (listener: Listener) => listeners.push(listener) }
      }
    };
    const setting = await import("../../lib/exact-host-setting");
    expect(listeners).toHaveLength(1);
    expect(pending).toBeTypeOf("function");
    // User opts in through storage while the startup read is still pending.
    listeners[0]({ [setting.EXACT_HOST_SETTING_KEY]: { newValue: true } }, "local");
    expect(setting.isExactHostMatchEnabled()).toBe(true);
    // The stale startup read now returns the former value: it must be ignored.
    pending?.({ [setting.EXACT_HOST_SETTING_KEY]: false });
    await Promise.resolve();
    expect(setting.isExactHostMatchEnabled()).toBe(true);
  });
});
