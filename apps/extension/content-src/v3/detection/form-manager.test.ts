



import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { FormManager, createFormManager } from "./form-manager";

describe("FormManager", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs the detect function on first call", async () => {
    const detect = vi.fn();
    const m = createFormManager({ detect });
    m.runDetection();


    await vi.runAllTimersAsync();
    expect(detect).toHaveBeenCalledTimes(1);
  });

  it("throttles to one run per throttleMs", async () => {
    const detect = vi.fn();
    const m = createFormManager({ detect, throttleMs: 100 });
    m.runDetection();
    m.runDetection();
    m.runDetection();
    await vi.runAllTimersAsync();

    expect(detect.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("schedules a trailing run if more triggers arrive within throttle window", async () => {
    const detect = vi.fn();
    const m = createFormManager({ detect, throttleMs: 100 });
    m.runDetection();

    expect(m.getState().idleHandle).not.toBe(-1);
    await vi.advanceTimersByTimeAsync(60);
    expect(detect).toHaveBeenCalledTimes(1);

    m.runDetection();
    m.runDetection();
    m.runDetection();

    await vi.advanceTimersByTimeAsync(200);
    expect(detect.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("disables itself on bottleneck", async () => {
    let resolveInner: (() => void) | null = null;
    const detect = vi.fn(
      () =>
      new Promise<void>((r) => {
        resolveInner = r;
      })
    );
    const onBottleneck = vi.fn();
    const m = createFormManager({
      detect,
      maxDetectionTimeMs: 100,
      onBottleneck
    });
    m.runDetection();

    await vi.advanceTimersByTimeAsync(50);



    await vi.advanceTimersByTimeAsync(200);
    const resolve = resolveInner as (() => void) | null;
    resolve?.();

    await Promise.resolve();
    await Promise.resolve();
    expect(onBottleneck).toHaveBeenCalled();
    expect(m.getState().bottleneckFired).toBe(true);

    const before = vi.mocked(detect).mock.calls.length;
    m.runDetection();
    await vi.runAllTimersAsync();
    expect(detect.mock.calls.length).toBe(before);
  });

  it("ignores subsequent calls after disableDetectionOnBottleneck", async () => {
    const detect = vi.fn();
    const m = createFormManager({ detect });
    m.disableDetectionOnBottleneck();
    m.runDetection();
    await vi.runAllTimersAsync();
    expect(detect).not.toHaveBeenCalled();
  });

  it("re-enables via enable()", async () => {
    const detect = vi.fn();
    const m = createFormManager({ detect });
    m.disableDetectionOnBottleneck();
    m.enable();
    m.runDetection();
    await vi.runAllTimersAsync();
    expect(detect).toHaveBeenCalled();
  });

  it("startObserver wires a MutationObserver that triggers re-detection", async () => {
    const detect = vi.fn();
    const m = createFormManager({ detect });
    m.startObserver(document.body);
    expect(m.observer).not.toBeNull();

    const el = document.createElement("input");
    el.type = "password";
    document.body.appendChild(el);
    await vi.runAllTimersAsync();

    expect(detect.mock.calls.length).toBeGreaterThanOrEqual(1);
    m.observer?.disconnect();
  });

  it("emits telemetry after each run", async () => {
    const detect = vi.fn();
    const onTelemetry = vi.fn();
    const m = createFormManager({ detect, onTelemetry });
    m.runDetection();
    await vi.runAllTimersAsync();
    expect(onTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        durationMs: expect.any(Number),
        totalRuns: 1,
        bottleneck: false
      })
    );
  });
});