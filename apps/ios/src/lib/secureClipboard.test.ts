import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockSetStringAsync = vi.fn().mockResolvedValue(undefined);
vi.mock("expo-clipboard", () => ({
  setStringAsync: (...args: any[]) => mockSetStringAsync(...args)
}));


const getListeners = (): ((state: string) => void)[] =>

(globalThis as any).__clipListeners ?? [];

vi.mock("react-native", () => ({
  AppState: {
    addEventListener: (_: string, cb: (state: string) => void) => {

      (globalThis as any).__clipListeners ??= [];

      (globalThis as any).__clipListeners.push(cb);
      return { remove: () => {} };
    },
    currentState: "active"
  }
}));

const mockGetItem = vi.fn().mockResolvedValue(null);
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: (...args: any[]) => mockGetItem(...args),
    setItem: vi.fn().mockResolvedValue(undefined),
    removeItem: vi.fn().mockResolvedValue(undefined)
  }
}));

import { copyWithAutoClear, CLIPBOARD_CLEAR_SETTING_KEY } from "./secureClipboard";

beforeEach(() => {
  vi.useFakeTimers();
  mockSetStringAsync.mockReset();
  mockSetStringAsync.mockResolvedValue(undefined);
  mockGetItem.mockReset();
  mockGetItem.mockResolvedValue(null);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("secureClipboard (secureClipboard.ts)", () => {
  describe("copyWithAutoClear", () => {
    it("copies text to clipboard", async () => {
      await copyWithAutoClear("totp-123456");
      expect(mockSetStringAsync).toHaveBeenCalledWith("totp-123456");
    });

    it("auto-clears after DEFAULT_DELAY_MS (15s)", async () => {
      await copyWithAutoClear("secret");

      vi.advanceTimersByTime(14_999);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(2);
      expect(mockSetStringAsync).toHaveBeenLastCalledWith("");
    });

    it("respects custom delayMs", async () => {
      await copyWithAutoClear("otp-999", { delayMs: 5_000 });

      vi.advanceTimersByTime(4_999);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(2);
      expect(mockSetStringAsync).toHaveBeenLastCalledWith("");
    });

    it("cancels previous timer on rapid successive copies", async () => {
      await copyWithAutoClear("first");
      vi.advanceTimersByTime(10_000);

      await copyWithAutoClear("second");
      vi.advanceTimersByTime(14_999);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(2);

      vi.advanceTimersByTime(1);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(3);
      expect(mockSetStringAsync).toHaveBeenLastCalledWith("");
    });

    it("does nothing for empty string", async () => {
      await copyWithAutoClear("");
      expect(mockSetStringAsync).not.toHaveBeenCalled();
    });

    it("propagates clipboard write errors", async () => {
      mockSetStringAsync.mockRejectedValueOnce(new Error("clipboard unavailable"));
      await expect(copyWithAutoClear("test")).rejects.toThrow("clipboard unavailable");
    });
  });

  describe("Background wipe (AppState listener)", () => {
    it("registers AppState listener on import", () => {
      expect(getListeners().length).toBeGreaterThan(0);
    });

    it("schedules 5s wipe on background transition", async () => {
      await copyWithAutoClear("bg-secret");
      expect(mockSetStringAsync).toHaveBeenCalledTimes(1);

      getListeners().forEach((l) => l("background"));

      vi.advanceTimersByTime(4_999);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(2);
      expect(mockSetStringAsync).toHaveBeenLastCalledWith("");
    });

    it("cancels background wipe when returning to active", async () => {
      await copyWithAutoClear("active-secret");

      getListeners().forEach((l) => l("background"));
      vi.advanceTimersByTime(3_000);

      getListeners().forEach((l) => l("active"));
      vi.advanceTimersByTime(5_000);

      expect(mockSetStringAsync).toHaveBeenCalledTimes(1);
    });

    it("does not double-schedule background wipe on repeated background events", async () => {
      getListeners().forEach((l) => l("background"));
      getListeners().forEach((l) => l("background"));
      getListeners().forEach((l) => l("background"));

      vi.advanceTimersByTime(5_000);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(1);
      expect(mockSetStringAsync).toHaveBeenCalledWith("");
    });
  });

  describe("Settings opt-out (clipboardClearEnabled)", () => {
    const disabled = async (key: string) =>
      key === CLIPBOARD_CLEAR_SETTING_KEY ? "false" : null;

    it("does not schedule a wipe when auto-clear is disabled", async () => {
      mockGetItem.mockImplementation(disabled);

      await copyWithAutoClear("secret");
      expect(mockSetStringAsync).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(60_000);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(1);
    });

    it("does not background-wipe when auto-clear is disabled", async () => {
      mockGetItem.mockImplementation(disabled);

      await copyWithAutoClear("secret");
      getListeners().forEach((l) => l("background"));

      vi.advanceTimersByTime(5_000);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(1);
    });

    it("still wipes when the stored value is anything other than 'false'", async () => {
      mockGetItem.mockImplementation(async (key: string) =>
        key === CLIPBOARD_CLEAR_SETTING_KEY ? "true" : null
      );

      await copyWithAutoClear("secret");
      vi.advanceTimersByTime(15_000);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(2);
      expect(mockSetStringAsync).toHaveBeenLastCalledWith("");
    });

    it("fails open: wipes when the storage read throws", async () => {
      mockGetItem.mockRejectedValue(new Error("storage unavailable"));

      await copyWithAutoClear("secret");
      vi.advanceTimersByTime(15_000);
      expect(mockSetStringAsync).toHaveBeenCalledTimes(2);
    });
  });
});