












import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { TosConsent } from "./index";
import { setupDOM } from "../../../../tests/helpers/dom-mock";

describe("TosConsent", () => {
  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
  });
  afterEach(() => {
    cleanup();
    overlayManager.closeAll();
    vi.useRealTimers();
  });

  it("renders nothing when tos is closed", () => {
    render(<TosConsent />);
    expect(document.querySelector("[data-vk-tos]")).toBeNull();
  });

  it("renders the loading state when opened with phase=loading", () => {
    render(<TosConsent />);
    act(() => {
      overlayManager.open("tos", {
        props: { url: "https://example.com/terms", phase: "loading" }
      });
    });
    const dialog = document.querySelector("[data-vk-tos]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.dataset.vkTosPhase).toBe("loading");
  });

  it("renders the result state with indicators", () => {
    render(<TosConsent />);
    act(() => {
      overlayManager.open("tos", {
        props: {
          url: "https://example.com/terms",
          phase: "result",
          indicators: [
          { label: "Shares your email", severity: "warning" },
          { label: "Account deletion: hard", severity: "danger" }],

          summary: "Mixed signals"
        }
      });
    });
    const dialog = document.querySelector("[data-vk-tos]") as HTMLElement;
    expect(dialog.dataset.vkTosPhase).toBe("result");
    expect(dialog.textContent).toContain("Shares your email");
    expect(dialog.textContent).toContain("Account deletion: hard");
    expect(dialog.textContent).toContain("Mixed signals");
  });

  it("shows a visible countdown badge while the dismiss timer is pending", () => {
    vi.useFakeTimers();
    render(<TosConsent />);
    act(() => {
      overlayManager.open("tos", {
        props: {
          url: "https://example.com/terms",
          phase: "result",
          durationMs: 10000
        }
      });
    });

    const badge = document.querySelector("[data-vk-tos-countdown]") as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.textContent).toBe("10s");
    expect(badge.getAttribute("aria-label")).toBe(
      "Auto-dismiss in 10 seconds"
    );
  });

  it("ticks the countdown down accurately (deadline-based)", () => {
    vi.useFakeTimers();
    render(<TosConsent />);
    act(() => {
      overlayManager.open("tos", {
        props: {
          url: "https://example.com/terms",
          phase: "result",
          durationMs: 10000
        }
      });
    });
    let badge = document.querySelector("[data-vk-tos-countdown]") as HTMLElement;
    expect(badge.textContent).toBe("10s");




    act(() => {
      vi.advanceTimersByTime(500);
    });
    badge = document.querySelector("[data-vk-tos-countdown]") as HTMLElement;
    expect(badge.textContent).toBe("10s");



    act(() => {
      vi.advanceTimersByTime(2500);
    });
    badge = document.querySelector("[data-vk-tos-countdown]") as HTMLElement;
    expect(badge.textContent).toBe("7s");
  });

  it("auto-dismisses after the requested duration", () => {
    vi.useFakeTimers();
    render(<TosConsent />);
    act(() => {
      overlayManager.open("tos", {
        props: {
          url: "https://example.com/terms",
          phase: "result",
          durationMs: 5000
        }
      });
    });
    expect(overlayManager.isOpen("tos")).toBe(true);

    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(overlayManager.isOpen("tos")).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(overlayManager.isOpen("tos")).toBe(false);
  });

  it("uses the default 15s duration when none is provided", () => {
    vi.useFakeTimers();
    render(<TosConsent />);
    act(() => {
      overlayManager.open("tos", {
        props: { url: "https://example.com/terms", phase: "result" }
      });
    });
    const badge = document.querySelector("[data-vk-tos-countdown]") as HTMLElement;
    expect(badge.textContent).toBe("15s");

    act(() => {
      vi.advanceTimersByTime(14999);
    });
    expect(overlayManager.isOpen("tos")).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(overlayManager.isOpen("tos")).toBe(false);
  });

  it("does NOT auto-dismiss when noAutoDismiss is true", () => {
    vi.useFakeTimers();
    render(<TosConsent />);
    act(() => {
      overlayManager.open("tos", {
        props: {
          url: "https://example.com/terms",
          phase: "error",
          noAutoDismiss: true
        }
      });
    });

    expect(document.querySelector("[data-vk-tos-countdown]")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(60000);
    });

    expect(overlayManager.isOpen("tos")).toBe(true);
  });

  it("hides the close button works (manual dismiss)", () => {
    render(<TosConsent />);
    act(() => {
      overlayManager.open("tos", {
        props: { url: "https://example.com/terms", phase: "result" }
      });
    });
    expect(overlayManager.isOpen("tos")).toBe(true);




    const closeBtn = document.querySelector(
      'button[aria-label="Close"]'
    ) as HTMLElement;
    expect(closeBtn).not.toBeNull();
    act(() => {
      fireEvent.click(closeBtn);
    });
    expect(overlayManager.isOpen("tos")).toBe(false);
  });

  it("clears the dismiss + countdown timers on unmount (no leak)", () => {
    vi.useFakeTimers();
    const { unmount } = render(<TosConsent />);
    act(() => {
      overlayManager.open("tos", {
        props: {
          url: "https://example.com/terms",
          phase: "result",
          durationMs: 5000
        }
      });
    });
    unmount();
    act(() => {
      vi.advanceTimersByTime(10000);
    });






    expect(overlayManager.isOpen("tos")).toBe(true);
    overlayManager.closeAll();
  });
});