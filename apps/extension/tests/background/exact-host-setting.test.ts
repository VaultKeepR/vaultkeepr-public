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
});
