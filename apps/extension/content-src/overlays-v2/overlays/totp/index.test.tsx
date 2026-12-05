



import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setupDOM } from "../../../../tests/helpers/dom-mock";
const requestFillTotpInIframe = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<boolean>>(() => Promise.resolve(true)));
vi.mock("../../../iframe-messenger", () => ({
  requestFillTotpInIframe: (...args: unknown[]) => requestFillTotpInIframe(...args)
}));

import { TotpOverlay, NoTotpHint } from "./index";

describe("TotpOverlay", () => {
  beforeEach(() => {
    requestFillTotpInIframe.mockReset();
    requestFillTotpInIframe.mockResolvedValue(true);
    setupDOM();
    overlayManager.closeAll();
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { sendMessage: vi.fn(), lastError: undefined }
    };
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("renders nothing when totp is closed", () => {
    render(<TotpOverlay />);
    expect(document.querySelector("[data-vk-totp]")).toBeNull();
  });

  it("renders the 6-digit code and label", () => {
    render(<TotpOverlay />);
    act(() => {
      overlayManager.open("totp", {
        props: {
          entries: [
          { id: "1", label: "GitHub", code: "123456", remaining: 25, period: 30 }],

          currentIndex: 0,
          pageUrl: "https://github.com"
        }
      });
    });
    const dialog = document.querySelector("[data-vk-totp]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("GitHub");
    const code = dialog.querySelector("[data-vk-totp-code]") as HTMLElement;
    expect(code.textContent).toContain("123");
    expect(code.textContent).toContain("456");
  });

  it("fills the active field on Fill click", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    render(<TotpOverlay />);
    act(() => {
      overlayManager.open("totp", {
        props: {
          entries: [
          { id: "1", label: "Test", code: "654321", remaining: 25, period: 30, targetField: input }],

          currentIndex: 0,
          pageUrl: "https://x.com"
        }
      });
    });
    const fillBtn = document.querySelector("[data-vk-totp-fill]") as HTMLButtonElement;
    await act(async () => {
      fillBtn.click();

      await new Promise((r) => setTimeout(r, 700));
    });
    expect(input.value).toBe("654321");
    expect(overlayManager.isOpen("totp")).toBe(false);
    input.remove();
  });

  it("renders prev/next when multiple entries and switches on click", () => {
    render(<TotpOverlay />);
    act(() => {
      overlayManager.open("totp", {
        props: {
          entries: [
          { id: "1", label: "First", code: "111111", remaining: 25, period: 30 },
          { id: "2", label: "Second", code: "222222", remaining: 25, period: 30 }],

          currentIndex: 0,
          pageUrl: "https://x.com"
        }
      });
    });
    const nextBtn = document.querySelector("[data-vk-totp-next]") as HTMLButtonElement;
    act(() => {
      nextBtn.click();
    });

    const dialog = document.querySelector("[data-vk-totp]") as HTMLElement;
    expect(dialog.textContent).toContain("Second");
  });

  it.each([true, false])("does not schedule an iframe-success close before ACK (success=%s)", async (success) => {
    vi.useFakeTimers();
    let resolve!: (ok: boolean) => void;
    requestFillTotpInIframe.mockReturnValueOnce(new Promise<boolean>((done) => { resolve = done; }));
    render(<TotpOverlay />);
    act(() => overlayManager.open("totp", {
      props: { sourceFrameId: 42, entries: [{ id: "1", label: "Synthetic", code: "654321" }], pageUrl: "https://example.com" }
    }));
    await act(async () => fireEvent.click(document.querySelector("[data-vk-totp-fill]")!));
    expect(requestFillTotpInIframe).toHaveBeenCalledWith(42, "654321");
    act(() => vi.advanceTimersByTime(1_000));
    expect(overlayManager.isOpen("totp")).toBe(true);
    await act(async () => resolve(success));
    act(() => vi.advanceTimersByTime(601));
    expect(overlayManager.isOpen("totp")).toBe(!success);
  });

  it("a delayed TOTP refresh response cannot reopen a dismissed overlay", () => {
    vi.useFakeTimers();
    let respond!: (response: { code: string; remaining: number }) => void;
    (globalThis as unknown as { chrome: unknown }).chrome = {
      runtime: { id: "synthetic-fixture", lastError: undefined,
        sendMessage: (_message: unknown, callback: typeof respond) => { respond = callback; } }
    };
    render(<TotpOverlay />);
    act(() => overlayManager.open("totp", {
      props: { entries: [{ id: "1", label: "Synthetic", code: "123456" }], pageUrl: "https://example.com" }
    }));
    act(() => vi.advanceTimersByTime(1_000));
    expect(respond).toBeDefined();
    act(() => overlayManager.close("totp"));
    act(() => {
      vi.advanceTimersByTime(31_000);
      respond({ code: "654321", remaining: 25 });
    });
    expect(overlayManager.isOpen("totp")).toBe(false);
  });

  it("does not close as success when the local TOTP primitive returns ok:false", async () => {
    vi.useFakeTimers();
    const input = document.createElement("input");
    document.body.append(input);
    const fill = await import("../../../fill-handler");
    const refused = vi.spyOn(fill, "simulateUserFill").mockResolvedValueOnce({ ok: false, strategy: "setter", attempts: 1 });
    render(<TotpOverlay />);
    act(() => overlayManager.open("totp", {
      props: { entries: [{ id: "1", label: "Synthetic", code: "654321", targetField: input }], pageUrl: "https://example.com" }
    }));
    await act(async () => fireEvent.click(document.querySelector("[data-vk-totp-fill]")!));
    expect(refused).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(700));
    expect(input.value).toBe("");
    expect(overlayManager.isOpen("totp")).toBe(true);
    refused.mockRestore();
    input.remove();
  });

  it("closes on X click", () => {
    render(<TotpOverlay />);
    act(() => {
      overlayManager.open("totp", {
        props: {
          entries: [{ id: "1", label: "X", code: "000000", remaining: 25, period: 30 }],
          currentIndex: 0,
          pageUrl: "https://x.com"
        }
      });
    });
    const closeBtn = document.querySelector("[data-vk-totp-close]") as HTMLButtonElement;
    act(() => {
      closeBtn.click();
    });
    expect(overlayManager.isOpen("totp")).toBe(false);
  });
});

describe("NoTotpHint", () => {
  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("renders nothing when hint is closed", () => {
    render(<NoTotpHint />);
    expect(document.querySelector("[data-vk-totp-hint]")).toBeNull();
  });

  it("renders the hint message when opened", () => {
    render(<NoTotpHint />);
    act(() => {
      overlayManager.open("totpHint", { props: { pageUrl: "https://x.com" } });
    });
    const hint = document.querySelector("[data-vk-totp-hint]") as HTMLElement;
    expect(hint).not.toBeNull();
    expect(hint.textContent).toContain("No 2FA");
  });

  it("closes on X click", () => {
    render(<NoTotpHint />);
    act(() => {
      overlayManager.open("totpHint", { props: { pageUrl: "https://x.com" } });
    });
    const closeBtn = document.querySelector(
      "[data-vk-totp-hint-close]"
    ) as HTMLButtonElement;
    act(() => {
      closeBtn.click();
    });
    expect(overlayManager.isOpen("totpHint")).toBe(false);
  });
});