















import { describe, it, expect, beforeEach, vi } from "vitest";



vi.mock("../entries-cache", () => ({
  getCachedEntries: (cb: (entries: unknown) => void) => cb([]),
  invalidateEntriesCache: () => {},
  prewarmEntriesCache: () => {}
}));

import { setupDOM } from "./test-helper";
import { __resetDetectionStats, setDetectionTelemetryEnabled, getDetectionStats } from "./v3/detection/telemetry";
import { overlayManager } from "./overlays-v2/core/OverlayManager";

async function loadShim() {
  return import("./overlays-v2/shims/legacy");
}

async function settleOverlayLookup() {
  await Promise.all([
    import("./utils"),
    import("./login-detect"),
    import("./entries-cache"),
  ]);
  await Promise.resolve();
  await Promise.resolve();
}

describe("showOverlay confidence gate (Fix #12)", () => {
  beforeEach(async () => {
    setupDOM();
    overlayManager.closeAll();
    __resetDetectionStats();
    setDetectionTelemetryEnabled(true);
  });

  it("suppresses overlay when confidence is 0 (< 30)", async () => {
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://example.com", null, null, false, null, 0);
    expect(result).toBe("suppress");

    expect(overlayManager.isOpen("login")).toBe(false);

    const stats = getDetectionStats();
    expect(stats.overlaysSuppressed["confidence_low_0"]).toBe(1);
  });

  it("suppresses overlay when confidence is 29 (just below log threshold)", async () => {
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://example.com", null, null, false, null, 29);
    expect(result).toBe("suppress");
    expect(overlayManager.isOpen("login")).toBe(false);
    const stats = getDetectionStats();
    expect(stats.overlaysSuppressed["confidence_low_29"]).toBe(1);
  });

  it("suppresses overlay when confidence is 45 (medium bucket, 30-59)", async () => {
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://example.com", null, null, false, null, 45);
    expect(result).toBe("log_doubt");
    expect(overlayManager.isOpen("login")).toBe(false);
    const stats = getDetectionStats();
    expect(stats.overlaysSuppressed["confidence_medium_45"]).toBe(1);
  });

  it("suppresses overlay when confidence is 30 (just at log threshold)", async () => {
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://example.com", null, null, false, null, 30);
    expect(result).toBe("log_doubt");
    expect(overlayManager.isOpen("login")).toBe(false);
  });

  it("does NOT suppress when confidence is 60 (just at open threshold)", async () => {
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://example.com", null, null, true, null, 60);


    expect(result).toBe("open");
    await settleOverlayLookup();

    const stats = getDetectionStats();
    expect(Object.keys(stats.overlaysSuppressed)).toHaveLength(0);
  });

  it("does NOT suppress when confidence is 100 (high bucket)", async () => {
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://example.com", null, null, true, null, 100);
    expect(result).toBe("open");
    await settleOverlayLookup();
    const stats = getDetectionStats();
    expect(Object.keys(stats.overlaysSuppressed)).toHaveLength(0);
  });

  it("suppresses automatic opening when confidence is absent, even with forceOpenIfEmpty", async () => {
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://example.com", null, null, false, null, undefined, true);
    expect(result).toBe("suppress");
    expect(overlayManager.isOpen("login")).toBe(false);
    expect(getDetectionStats().overlaysSuppressed["confidence_low_0"]).toBe(1);
  });

  it("permits an explicit user gesture to bypass the detection-confidence gate", async () => {
    const { showOverlay } = await loadShim();
    expect(showOverlay([], "https://example.com", null, null, true, null, 15)).toBe("open");
    await settleOverlayLookup();
    expect(Object.keys(getDetectionStats().overlaysSuppressed)).toHaveLength(0);
  });

  it("permits an explicit user gesture when confidence is omitted", async () => {
    const { showOverlay } = await loadShim();

    const result = showOverlay([], "https://example.com", null, null, true, null);
    expect(result).toBe("open");
    await settleOverlayLookup();
    const stats = getDetectionStats();
    expect(Object.keys(stats.overlaysSuppressed)).toHaveLength(0);
  });

  it("does not record telemetry when telemetry is disabled", async () => {
    const { setDetectionTelemetryEnabled } = await import("./v3/detection/telemetry");
    setDetectionTelemetryEnabled(false);
    const { showOverlay } = await loadShim();
    const result = showOverlay([], "https://example.com", null, null, false, null, 15);
    expect(result).toBe("suppress");
    const stats = getDetectionStats();
    expect(Object.keys(stats.overlaysSuppressed)).toHaveLength(0);

    setDetectionTelemetryEnabled(true);
  });
});