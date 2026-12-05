import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

/**
 * The "Clear now" toast (ticket C20): an armed clipboard wipe surfaces as a
 * sonner toast carrying a manual-clear action, and the action reaches the
 * background's CLEAR_CLIPBOARD_NOW handler (which cancels the armed timer and
 * wipes every tab).
 *
 * No live countdown: the background owns the timer, the toast dismisses itself
 * with duration = armed delay.
 */

const { toastMock } = vi.hoisted(() => ({ toastMock: vi.fn() }));
const store = new Map<string, unknown>();
const sendMessage = vi.fn(() => Promise.resolve({ ok: true }));
const clipboardWriteText = vi.fn(() => Promise.resolve());

vi.mock("sonner", () => ({ toast: toastMock }));

Object.defineProperty(navigator, "clipboard", {
  configurable: true,
  writable: true,
  value: { writeText: clipboardWriteText }
});

(globalThis as unknown as { chrome: unknown }).chrome = {
  runtime: { sendMessage },
  storage: {
    local: {
      // Promise form (isPanicMode/isAutoClearEnabled) AND callback form
      // (LocaleProvider's bootstrap read) share this one implementation.
      async get(
      key: string | string[],
      cb?: (r: Record<string, unknown>) => void
      ) {
        const keys = Array.isArray(key) ? key : [key];
        const out: Record<string, unknown> = {};
        for (const k of keys) if (store.has(k)) out[k] = store.get(k);
        if (typeof cb === "function") cb(out);
        return out;
      },
      async set(_items: Record<string, unknown>) {}
    },
    onChanged: {
      addListener() {},
      removeListener() {}
    }
  }
};

import { LocaleProvider } from "../../popup-src/src/context/LocaleContext";
import { useClipboardClearToast } from "../../popup-src/src/hooks/useClipboardClearToast";
import {
  CLIPBOARD_CLEAR_SETTING_KEY,
  copyWithAutoClear,
  scheduleClipboardClear,
  setClipboardClearListener
} from "../../popup-src/src/lib/secureClipboard";

beforeEach(() => {
  store.clear();
  sendMessage.mockClear();
  clipboardWriteText.mockClear();
  toastMock.mockClear();
  localStorage.setItem("vaultkeeper_locale", "en");
});

function renderToastHook() {
  return renderHook(() => useClipboardClearToast(), {
    wrapper: ({ children }) => <LocaleProvider>{children}</LocaleProvider>
  });
}

describe("useClipboardClearToast", () => {
  it("surfaces an armed wipe as a toast with the armed delay and a Clear now action", async () => {
    renderToastHook();
    await copyWithAutoClear("secret");
    expect(toastMock).toHaveBeenCalledTimes(1);
    const [message, options] = toastMock.mock.calls[0];
    expect(message).toBe("Clipboard clears in 15s");
    expect(options).toMatchObject({
      id: "vk-clipboard-clear",
      duration: 15_000
    });
    expect(options.action.label).toBe("Clear now");
  });

  it("reuses one toast id for repeated copies instead of stacking", async () => {
    renderToastHook();
    await copyWithAutoClear("a");
    await copyWithAutoClear("b");
    expect(toastMock).toHaveBeenCalledTimes(2);
    for (const call of toastMock.mock.calls) {
      expect(call[1]?.id).toBe("vk-clipboard-clear");
    }
  });

  it("routes the action to the background's CLEAR_CLIPBOARD_NOW handler", async () => {
    renderToastHook();
    await copyWithAutoClear("secret");
    const [, options] = toastMock.mock.calls[0];
    options.action.onClick();
    expect(sendMessage).toHaveBeenCalledWith({ type: "CLEAR_CLIPBOARD_NOW" });
  });

  it("reflects an explicit delay passed by the copy site", async () => {
    renderToastHook();
    await copyWithAutoClear("secret", { delayMs: 60_000 });
    const [, options] = toastMock.mock.calls[0];
    expect(options.duration).toBe(60_000);
    expect(toastMock.mock.calls[0][0]).toBe("Clipboard clears in 60s");
  });

  it("shows no toast when auto-clear is off", async () => {
    renderToastHook();
    store.set(CLIPBOARD_CLEAR_SETTING_KEY, "false");
    await copyWithAutoClear("secret");
    expect(toastMock).not.toHaveBeenCalled();
  });

  it("deregisters on unmount", async () => {
    const { unmount } = renderToastHook();
    unmount();
    await copyWithAutoClear("secret");
    expect(toastMock).not.toHaveBeenCalled();
  });
});

describe("setClipboardClearListener (lib contract)", () => {
  it("notifies a raw listener of the armed delay without a mounted hook", async () => {
    const heard: number[] = [];
    setClipboardClearListener((delayMs) => heard.push(delayMs));
    await scheduleClipboardClear();
    expect(heard).toEqual([15_000]);
    setClipboardClearListener(null);
  });

  it("notifies nothing when auto-clear is off", async () => {
    const heard: number[] = [];
    setClipboardClearListener((delayMs) => heard.push(delayMs));
    store.set(CLIPBOARD_CLEAR_SETTING_KEY, "false");
    await scheduleClipboardClear();
    expect(heard).toEqual([]);
    setClipboardClearListener(null);
  });
});