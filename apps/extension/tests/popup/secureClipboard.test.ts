import { describe, it, expect, vi, beforeEach } from "vitest";


const writeTextMock = vi.fn(async () => {});
Object.defineProperty(navigator, "clipboard", {
  value: { writeText: writeTextMock },
  writable: true
});


(globalThis as any).chrome = {
  runtime: { sendMessage: vi.fn() }
};

beforeEach(() => {
  writeTextMock.mockClear();
  (chrome.runtime.sendMessage as any).mockClear();
});

describe("secureClipboard.ts — copyWithAutoClear", () => {
  it("does nothing for empty text", async () => {
    const { copyWithAutoClear } = await import("../../popup-src/src/lib/secureClipboard");
    await copyWithAutoClear("");
    expect(writeTextMock).not.toHaveBeenCalled();
  });

  it("copies text to clipboard", async () => {
    const { copyWithAutoClear } = await import("../../popup-src/src/lib/secureClipboard");
    await copyWithAutoClear("my-password");
    expect(writeTextMock).toHaveBeenCalledWith("my-password");
  });

  it("sends SCHEDULE_CLIPBOARD_CLEAR message", async () => {
    const { copyWithAutoClear } = await import("../../popup-src/src/lib/secureClipboard");
    await copyWithAutoClear("secret", { delayMs: 5000 });
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: "SCHEDULE_CLIPBOARD_CLEAR",
      delayMs: 5000
    });
  });

  it("uses default delay of 15000ms", async () => {
    const { copyWithAutoClear } = await import("../../popup-src/src/lib/secureClipboard");
    await copyWithAutoClear("test");
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: "SCHEDULE_CLIPBOARD_CLEAR",
      delayMs: 15_000
    });
  });
});