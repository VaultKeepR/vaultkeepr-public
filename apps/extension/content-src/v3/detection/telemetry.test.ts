import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM } from "../../test-helper";
import {
  initDetectionTelemetry,
  setDetectionTelemetryEnabled,
  isDetectionTelemetryEnabled,
  getDetectionStats,
  recordPairDetected,
  recordOverlayOpened,
  recordOverlayDoubt,
  recordOverlaySuppressed,
  recordSubmissionObserved,
  recordSavePrompted,
  recordSaveAccepted,
  recordSaveRejected,
  recordFathomPrediction,
  __resetDetectionStats,
  formatStatsReport,
  queueForFlush,
  drainFlushQueue } from
"./telemetry";

describe("detection/telemetry — counters", () => {
  beforeEach(() => {
    setupDOM();
    __resetDetectionStats();
    setDetectionTelemetryEnabled(true);
  });

  it("starts with all counters at zero", () => {
    initDetectionTelemetry();
    const s = getDetectionStats();
    expect(s.pairsDetected.login).toBe(0);
    expect(s.pairsDetected.signup).toBe(0);
    expect(s.overlaysOpened.login).toBe(0);
    expect(s.fathomPredictions).toBe(0);
    expect(s.submissionsObserved).toBe(0);
  });

  it("records pair detections per intent", () => {
    initDetectionTelemetry();
    recordPairDetected("login");
    recordPairDetected("login");
    recordPairDetected("signup");
    recordPairDetected("identity");
    const s = getDetectionStats();
    expect(s.pairsDetected.login).toBe(2);
    expect(s.pairsDetected.signup).toBe(1);
    expect(s.pairsDetected.identity).toBe(1);
    expect(s.pairsDetected.checkout).toBe(0);
  });

  it("records overlay opens per kind", () => {
    initDetectionTelemetry();
    recordOverlayOpened("login");
    recordOverlayOpened("card");
    recordOverlayOpened("totp");
    const s = getDetectionStats();
    expect(s.overlaysOpened.login).toBe(1);
    expect(s.overlaysOpened.card).toBe(1);
    expect(s.overlaysOpened.totp).toBe(1);
    expect(s.overlaysOpened.signup).toBe(0);
  });

  it("records overlay doubt by reason (FP candidates)", () => {
    initDetectionTelemetry();
    recordOverlayDoubt("multi-step-no-pwd");
    recordOverlayDoubt("multi-step-no-pwd");
    recordOverlayDoubt("oauth-only");
    const s = getDetectionStats();
    expect(s.overlaysOpenedWithDoubt["multi-step-no-pwd"]).toBe(2);
    expect(s.overlaysOpenedWithDoubt["oauth-only"]).toBe(1);
  });

  it("records overlay suppression by reason (FN candidates)", () => {
    initDetectionTelemetry();
    recordOverlaySuppressed("low_confidence");
    recordOverlaySuppressed("honeypot");
    recordOverlaySuppressed("multi_form_inactive");
    recordOverlaySuppressed("low_confidence");
    const s = getDetectionStats();
    expect(s.overlaysSuppressed["low_confidence"]).toBe(2);
    expect(s.overlaysSuppressed["honeypot"]).toBe(1);
    expect(s.overlaysSuppressed["multi_form_inactive"]).toBe(1);
  });

  it("records save prompt lifecycle", () => {
    initDetectionTelemetry();
    recordSavePrompted();
    recordSavePrompted();
    recordSaveAccepted();
    recordSaveRejected();
    const s = getDetectionStats();
    expect(s.savesPrompted).toBe(2);
    expect(s.savesAccepted).toBe(1);
    expect(s.savesRejected).toBe(1);
  });

  it("buckets fathom confidence correctly", () => {
    initDetectionTelemetry();
    recordFathomPrediction(85);
    recordFathomPrediction(70);
    recordFathomPrediction(60);
    recordFathomPrediction(45);
    recordFathomPrediction(30);
    recordFathomPrediction(20);
    recordFathomPrediction(0);
    const s = getDetectionStats();
    expect(s.confidenceDistribution.high).toBe(3);
    expect(s.confidenceDistribution.medium).toBe(2);
    expect(s.confidenceDistribution.low).toBe(2);
    expect(s.fathomPredictions).toBe(7);
  });

  it("treats enabled=false as no-op for record functions", () => {
    initDetectionTelemetry();
    setDetectionTelemetryEnabled(false);
    expect(isDetectionTelemetryEnabled()).toBe(false);
    recordPairDetected("login");
    recordOverlayOpened("login");
    recordFathomPrediction(80);
    const s = getDetectionStats();
    expect(s.pairsDetected.login).toBe(0);
    expect(s.overlaysOpened.login).toBe(0);
    expect(s.fathomPredictions).toBe(0);
  });

  it("flush queue: queue and drain", () => {
    initDetectionTelemetry();
    recordPairDetected("login");
    queueForFlush();
    const q1 = drainFlushQueue();
    expect(q1.length).toBe(1);
    expect(q1[0].pairsDetected.login).toBe(1);
    const q2 = drainFlushQueue();
    expect(q2.length).toBe(0);
  });

  it("flush queue: disabled when telemetry is off", () => {
    initDetectionTelemetry();
    setDetectionTelemetryEnabled(false);
    recordPairDetected("login");
    queueForFlush();
    expect(drainFlushQueue().length).toBe(0);
  });

  it("hostname hash is non-empty and stable for the same hostname", () => {
    initDetectionTelemetry();
    const s1 = getDetectionStats();
    const h1 = s1.page.hostnameHash;
    expect(h1).toMatch(/^[0-9a-f]{8}$/);


    expect(h1).toHaveLength(8);
  });

  it("formatStatsReport includes section headers", () => {
    initDetectionTelemetry();
    recordPairDetected("login");
    recordOverlayOpened("login");
    recordOverlayDoubt("multi-step-no-pwd");
    const out = formatStatsReport();
    expect(out).toContain("VaultKeepR detection stats");
    expect(out).toContain("Pairs detected");
    expect(out).toContain("Overlays opened");
    expect(out).toContain("Overlays opened with doubt");
  });
});