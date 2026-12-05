




import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { ToastOverlay } from "./index";

describe("ToastOverlay", () => {
  beforeEach(() => {
    overlayManager.closeAll();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("renders nothing when toast is closed", () => {
    render(<ToastOverlay />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("renders the message when toast is opened", () => {
    render(<ToastOverlay />);
    act(() => {
      overlayManager.open("toast", { props: { message: "Saved!" } });
    });
    expect(screen.getByText("Saved!")).toBeDefined();
  });

  it("auto-dismisses after the requested duration", () => {
    vi.useFakeTimers();
    render(<ToastOverlay />);

    act(() => {
      overlayManager.open("toast", { props: { message: "Hi", durationMs: 1500 } });
    });
    expect(screen.getByText("Hi")).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(overlayManager.isOpen("toast")).toBe(false);
  });

  it("uses the default duration when none is provided", () => {
    vi.useFakeTimers();
    render(<ToastOverlay />);

    act(() => {
      overlayManager.open("toast", { props: { message: "Default" } });
    });

    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(overlayManager.isOpen("toast")).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(overlayManager.isOpen("toast")).toBe(false);
  });

  it("clears the dismiss timer on unmount (no leak)", () => {
    vi.useFakeTimers();
    const { unmount } = render(<ToastOverlay />);
    act(() => {
      overlayManager.open("toast", { props: { message: "X", durationMs: 5000 } });
    });

    unmount();
    act(() => {
      vi.advanceTimersByTime(10000);
    });


    expect(overlayManager.isOpen("toast")).toBe(true);
  });
});