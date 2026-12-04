import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Settings gating for the shared clipboard helper (ticket C20).
 *
 * `scheduleClipboardClear` is what the popup and the content-script overlays
 * call. It must respect the Settings toggle, let panic mode outrank it, and
 * hand the delay to the background, which performs the actual wipe.
 */

const store = new Map<string, unknown>();

const sendMessage = vi.fn(() => Promise.resolve({ ok: true }));

const clipboardWriteText = vi.fn(() => Promise.resolve());

Object.defineProperty(navigator, "clipboard", {
  configurable: true,
  writable: true,
  value: { writeText: clipboardWriteText }
});

(globalThis as unknown as { chrome: unknown }).chrome = {
  runtime: { sendMessage },
  storage: {
    local: {
      async get(key: string | string[]) {
        const keys = Array.isArray(key) ? key : [key];
        const out: Record<string, unknown> = {};
        for (const k of keys) if (store.has(k)) out[k] = store.get(k);
        return out;
      }
    }
  }
};

import {
  CLIPBOARD_CLEAR_SETTING_KEY,
  DEFAULT_CLIPBOARD_CLEAR_MS,
  copyWithAutoClear,
  isAutoClearEnabled,
  scheduleClipboardClear
} from "../../popup-src/src/lib/secureClipboard";

beforeEach(() => {
  store.clear();
  sendMessage.mockClear();
  clipboardWriteText.mockClear();
});

describe("isAutoClearEnabled", () => {
  it("defaults to enabled when the flag is absent", async () => {
    await expect(isAutoClearEnabled()).resolves.toBe(true);
  });

  it("reports disabled for the literal 'false'", async () => {
    store.set(CLIPBOARD_CLEAR_SETTING_KEY, "false");
    await expect(isAutoClearEnabled()).resolves.toBe(false);
  });

  it("stays enabled for any other value", async () => {
    store.set(CLIPBOARD_CLEAR_SETTING_KEY, "true");
    await expect(isAutoClearEnabled()).resolves.toBe(true);
  });
});

describe("scheduleClipboardClear", () => {
  it("schedules with the default delay", async () => {
    await expect(scheduleClipboardClear()).resolves.toBe(DEFAULT_CLIPBOARD_CLEAR_MS);
    expect(sendMessage).toHaveBeenCalledWith({
      type: "SCHEDULE_CLIPBOARD_CLEAR",
      delayMs: DEFAULT_CLIPBOARD_CLEAR_MS
    });
  });

  it("honours an explicit delay", async () => {
    await expect(scheduleClipboardClear({ delayMs: 45_000 })).resolves.toBe(45_000);
    expect(sendMessage).toHaveBeenCalledWith({
      type: "SCHEDULE_CLIPBOARD_CLEAR",
      delayMs: 45_000
    });
  });

  it("returns null and stays silent when the toggle is off", async () => {
    store.set(CLIPBOARD_CLEAR_SETTING_KEY, "false");
    await expect(scheduleClipboardClear()).resolves.toBeNull();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("shortens to 5 s in panic mode", async () => {
    store.set("vaultKeeperPanicMode", "true");
    await expect(scheduleClipboardClear()).resolves.toBe(5_000);
  });

  it("lets panic mode outrank the disabled toggle", async () => {
    store.set("vaultKeeperPanicMode", "true");
    store.set(CLIPBOARD_CLEAR_SETTING_KEY, "false");
    await expect(scheduleClipboardClear()).resolves.toBe(5_000);
    expect(sendMessage).toHaveBeenCalled();
  });
});

describe("copyWithAutoClear", () => {
  it("writes the text then schedules the wipe", async () => {
    await copyWithAutoClear("hunter2");

    expect(clipboardWriteText).toHaveBeenCalledWith("hunter2");
    expect(sendMessage).toHaveBeenCalledWith({
      type: "SCHEDULE_CLIPBOARD_CLEAR",
      delayMs: DEFAULT_CLIPBOARD_CLEAR_MS
    });
  });

  it("still copies when auto-clear is off, without scheduling", async () => {
    store.set(CLIPBOARD_CLEAR_SETTING_KEY, "false");
    await copyWithAutoClear("hunter2");

    expect(clipboardWriteText).toHaveBeenCalledWith("hunter2");
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("does nothing for an empty string", async () => {
    await copyWithAutoClear("");
    expect(clipboardWriteText).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("propagates a clipboard write failure", async () => {
    clipboardWriteText.mockRejectedValueOnce(new Error("denied"));
    await expect(copyWithAutoClear("hunter2")).rejects.toThrow("denied");
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
