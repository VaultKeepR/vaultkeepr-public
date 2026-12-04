




import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useTimers } from "./useTimers";

describe("useTimers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fires setTimeout after the requested delay", () => {
    const { result } = renderHook(() => useTimers());
    const cb = vi.fn();
    result.current.setTimeout(cb, 1000);

    expect(cb).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("cancels pending timeout when cancel fn is called", () => {
    const { result } = renderHook(() => useTimers());
    const cb = vi.fn();
    const cancel = result.current.setTimeout(cb, 1000);
    cancel();

    vi.advanceTimersByTime(2000);
    expect(cb).not.toHaveBeenCalled();
  });

  it("fires setInterval repeatedly", () => {
    const { result } = renderHook(() => useTimers());
    const cb = vi.fn();
    const cancel = result.current.setInterval(cb, 100);

    vi.advanceTimersByTime(350);
    expect(cb).toHaveBeenCalledTimes(3);

    cancel();
    vi.advanceTimersByTime(500);
    expect(cb).toHaveBeenCalledTimes(3);
  });

  it("clears all timers on unmount", () => {
    const cb = vi.fn();
    const { result, unmount } = renderHook(() => useTimers());

    result.current.setTimeout(cb, 100);
    result.current.setTimeout(cb, 200);
    result.current.setInterval(cb, 50);

    unmount();

    vi.advanceTimersByTime(1000);
    expect(cb).not.toHaveBeenCalled();
  });

  it("clearAll clears everything immediately", () => {
    const { result } = renderHook(() => useTimers());
    const cb = vi.fn();

    result.current.setTimeout(cb, 100);
    result.current.setInterval(cb, 50);
    result.current.clearAll();

    vi.advanceTimersByTime(1000);
    expect(cb).not.toHaveBeenCalled();
  });

  it("timeout cleans itself up after firing (no leak on ref)", () => {
    const { result } = renderHook(() => useTimers());
    const cb = vi.fn();
    result.current.setTimeout(cb, 100);
    vi.advanceTimersByTime(100);
    expect(cb).toHaveBeenCalledTimes(1);


    result.current.setTimeout(cb, 100);
    vi.advanceTimersByTime(100);
    expect(cb).toHaveBeenCalledTimes(2);
  });
});