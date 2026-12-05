import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Contract tests for the clipboard auto-clear handler in
 * `background-src/messaging/misc.js` (ticket C20).
 *
 * The background owns the policy: it reads the Settings toggle and panic mode,
 * picks the delay, arms a precise `setTimeout` and an alarm backstop, then
 * messages every tab so a live content script wipes the clipboard.
 */

const localStore = new Map<string, unknown>();

const alarmsCreate = vi.fn();
const alarmsClear = vi.fn();
const tabsSendMessage = vi.fn(() => Promise.resolve());

const TAB_LIST: { id?: number }[] = [{ id: 1 }, { id: 2 }, { id: undefined }];

(globalThis as unknown as { chrome: unknown }).chrome = {
  storage: {
    local: {
      async get(key: string | string[]) {
        const keys = Array.isArray(key) ? key : [key];
        const out: Record<string, unknown> = {};
        for (const k of keys) if (localStore.has(k)) out[k] = localStore.get(k);
        return out;
      }
    }
  },
  alarms: { create: alarmsCreate, clear: alarmsClear },
  tabs: {
    query: (_query: unknown, cb: (tabs: unknown[]) => void) => {
      cb(TAB_LIST);
    },
    sendMessage: tabsSendMessage
  }
};

import { registerMiscHandlers } from "../../background-src/messaging/misc.js";

type SendResponse = (response: unknown) => void;
type Handler = (
  message: unknown,
  sender: unknown,
  sendResponse: SendResponse
) => unknown;

let dispatch: Map<string, Handler>;

function call(type: string, message: Record<string, unknown> = {}): Promise<unknown> {
  const handler = dispatch.get(type);
  if (!handler) throw new Error(`no handler registered for ${type}`);
  return new Promise((resolve) => {
    handler(message, {}, resolve as SendResponse);
  });
}

const CLIPBOARD_CLEAR_ALARM = "vaultKeeperClipboardClear";
const CLEAR_MESSAGE = { type: "CLEAR_CLIPBOARD" };

beforeEach(() => {
  // Only the timer API is faked: the handler awaits promises and faking
  // microtasks as well would stall those awaits.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  localStore.clear();
  alarmsCreate.mockClear();
  alarmsClear.mockClear();
  tabsSendMessage.mockClear();
  dispatch = new Map();
  registerMiscHandlers(dispatch, { websiteRulesBundled: false });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("SCHEDULE_CLIPBOARD_CLEAR — delay resolution", () => {
  it("defaults to 15 s when the caller sends no delay", async () => {
    await expect(call("SCHEDULE_CLIPBOARD_CLEAR")).resolves.toEqual({
      ok: true,
      delayMs: 15_000
    });
  });

  it("honours an explicit delay", async () => {
    await expect(call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 45_000 })).resolves.toEqual({
      ok: true,
      delayMs: 45_000
    });
  });

  it("clamps below the 5 s floor", async () => {
    await expect(call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 100 })).resolves.toEqual({
      ok: true,
      delayMs: 5_000
    });
  });

  it("clamps above the 120 s ceiling", async () => {
    await expect(call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 999_999 })).resolves.toEqual({
      ok: true,
      delayMs: 120_000
    });
  });

  it("falls back to the default for a non-numeric delay", async () => {
    await expect(call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: "abc" })).resolves.toEqual({
      ok: true,
      delayMs: 15_000
    });
  });
});

describe("SCHEDULE_CLIPBOARD_CLEAR — Settings toggle", () => {
  it("skips arming when the toggle is off", async () => {
    localStore.set("vaultKeeperClipboardClear", "false");

    await expect(call("SCHEDULE_CLIPBOARD_CLEAR")).resolves.toEqual({
      ok: true,
      skipped: "disabled"
    });

    expect(alarmsCreate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(120_000);
    expect(tabsSendMessage).not.toHaveBeenCalled();
  });

  it("leaves an already armed wipe in place when the toggle is turned off", async () => {
    await call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 15_000 });

    vi.advanceTimersByTime(5_000);
    localStore.set("vaultKeeperClipboardClear", "false");
    await call("SCHEDULE_CLIPBOARD_CLEAR");

    // The first copy is still in the clipboard; its wipe must still run.
    vi.advanceTimersByTime(10_000);
    expect(tabsSendMessage).toHaveBeenCalled();
  });

  it("arms normally when the flag is anything but the literal 'false'", async () => {
    localStore.set("vaultKeeperClipboardClear", "true");
    await expect(call("SCHEDULE_CLIPBOARD_CLEAR")).resolves.toEqual({
      ok: true,
      delayMs: 15_000
    });
  });
});

describe("SCHEDULE_CLIPBOARD_CLEAR — panic mode", () => {
  it("shortens the delay to 5 s", async () => {
    localStore.set("vaultKeeperPanicMode", "true");
    await expect(call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 15_000 })).resolves.toEqual({
      ok: true,
      delayMs: 5_000
    });
  });

  it("outranks the disabled toggle", async () => {
    localStore.set("vaultKeeperPanicMode", "true");
    localStore.set("vaultKeeperClipboardClear", "false");
    await expect(call("SCHEDULE_CLIPBOARD_CLEAR")).resolves.toEqual({
      ok: true,
      delayMs: 5_000
    });
  });
});

describe("SCHEDULE_CLIPBOARD_CLEAR — timer and alarm", () => {
  it("arms the alarm no lower than the 60 s floor", async () => {
    await call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 15_000 });
    expect(alarmsCreate).toHaveBeenCalledWith(CLIPBOARD_CLEAR_ALARM, {
      delayInMinutes: 1
    });
  });

  it("arms the alarm at the real delay once above the floor", async () => {
    await call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 120_000 });
    expect(alarmsCreate).toHaveBeenCalledWith(CLIPBOARD_CLEAR_ALARM, {
      delayInMinutes: 2
    });
  });

  it("does not wipe before the delay elapses", async () => {
    await call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 15_000 });
    vi.advanceTimersByTime(14_999);
    expect(tabsSendMessage).not.toHaveBeenCalled();
  });

  it("wipes every tab that has an id once the delay elapses", async () => {
    await call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 15_000 });
    vi.advanceTimersByTime(15_000);

    expect(tabsSendMessage).toHaveBeenCalledTimes(2);
    expect(tabsSendMessage).toHaveBeenCalledWith(1, CLEAR_MESSAGE);
    expect(tabsSendMessage).toHaveBeenCalledWith(2, CLEAR_MESSAGE);
  });

  it("cancels the previous timer when re-armed", async () => {
    await call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 15_000 });
    vi.advanceTimersByTime(10_000);
    await call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 15_000 });

    vi.advanceTimersByTime(14_999);
    expect(tabsSendMessage).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(tabsSendMessage).toHaveBeenCalled();
  });

  it("survives a failing tab send without aborting the loop", async () => {
    tabsSendMessage.mockImplementationOnce(() => Promise.reject(new Error("no receiver")));
    await call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 15_000 });
    vi.advanceTimersByTime(15_000);

    expect(tabsSendMessage).toHaveBeenCalledTimes(2);
  });
});

describe("CLEAR_CLIPBOARD_NOW", () => {
  it("wipes every tab immediately", async () => {
    await expect(call("CLEAR_CLIPBOARD_NOW")).resolves.toEqual({ ok: true });
    expect(tabsSendMessage).toHaveBeenCalledWith(1, CLEAR_MESSAGE);
    expect(tabsSendMessage).toHaveBeenCalledWith(2, CLEAR_MESSAGE);
  });

  it("cancels a pending wipe so it does not run twice", async () => {
    await call("SCHEDULE_CLIPBOARD_CLEAR", { delayMs: 15_000 });
    tabsSendMessage.mockClear();

    await call("CLEAR_CLIPBOARD_NOW");
    expect(tabsSendMessage).toHaveBeenCalledTimes(2);

    tabsSendMessage.mockClear();
    vi.advanceTimersByTime(120_000);
    expect(tabsSendMessage).not.toHaveBeenCalled();
  });

  it("clears the alarm as well", async () => {
    await call("CLEAR_CLIPBOARD_NOW");
    expect(alarmsClear).toHaveBeenCalledWith(CLIPBOARD_CLEAR_ALARM);
  });
});
