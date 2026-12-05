








import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  triggerTosAnalysis,
  markTosComplete,
  isTosAnalysisInFlight,
  isTosAnalysisComplete,
  __resetTosAnalyzerForTests } from
"./tos-analyzer";
import { overlayManager } from "./overlays-v2";

type Anchor = HTMLAnchorElement;

function makeLink(href: string): Anchor {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = "terms";
  document.body.appendChild(a);
  return a;
}

function makeMockChrome() {
  const sent: unknown[] = [];
  const sendMessage = vi.fn((msg: unknown, cb?: () => void) => {
    sent.push(msg);
    if (cb) cb();
  });

  (globalThis as any).chrome = {
    runtime: {
      sendMessage,
      lastError: undefined
    }
  };
  return { sent, sendMessage };
}

describe("tos-analyzer — idempotency guards", () => {
  let chromeMock: ReturnType<typeof makeMockChrome>;

  beforeEach(() => {
    document.body.innerHTML = "";
    overlayManager.closeAll();
    __resetTosAnalyzerForTests();
    chromeMock = makeMockChrome();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    overlayManager.closeAll();
  });

  it("opens the overlay in loading state the moment it finds TOS links", () => {
    makeLink("https://example.com/terms");
    triggerTosAnalysis();

    const spec = overlayManager.get<{url: string;phase: string;}>("tos");
    expect(spec).not.toBeNull();
    expect(spec?.props.phase).toBe("loading");
    expect(isTosAnalysisInFlight()).toBe(true);
    expect(chromeMock.sendMessage).toHaveBeenCalledTimes(1);
    const payload = chromeMock.sent[0] as {type: string;urls: string[];};
    expect(payload.type).toBe("ANALYZE_TOS");
    expect(payload.urls).toContain("https://example.com/terms");
  });

  it("sends the page language with the IPC", () => {
    makeLink("https://example.com/privacy");

    triggerTosAnalysis();
    const payload = chromeMock.sent[0] as {lang?: string;};
    expect(payload.lang).toBe("en");
  });

  it("is a no-op while an analysis is in flight (multi-pass regression)", () => {
    makeLink("https://example.com/terms");
    triggerTosAnalysis();
    const firstCallCount = chromeMock.sendMessage.mock.calls.length;
    const firstOverlay = overlayManager.get<{phase: string;}>("tos");


    triggerTosAnalysis();
    triggerTosAnalysis();

    expect(chromeMock.sendMessage.mock.calls.length).toBe(firstCallCount);
    expect(overlayManager.get<{phase: string;}>("tos")).toBe(firstOverlay);
  });

  it("is a no-op once the analysis is complete (multi-pass regression)", () => {
    makeLink("https://example.com/terms");
    triggerTosAnalysis();
    markTosComplete();

    expect(isTosAnalysisComplete()).toBe(true);
    expect(isTosAnalysisInFlight()).toBe(false);

    const callCountAfterComplete = chromeMock.sendMessage.mock.calls.length;
    triggerTosAnalysis();
    triggerTosAnalysis();

    expect(chromeMock.sendMessage.mock.calls.length).toBe(
      callCountAfterComplete
    );
  });

  it("does nothing when no TOS links are present on the page", () => {
    makeLink("https://example.com/about");
    triggerTosAnalysis();

    expect(overlayManager.get("tos")).toBeNull();
    expect(isTosAnalysisInFlight()).toBe(false);
    expect(chromeMock.sendMessage).not.toHaveBeenCalled();
  });

  it("caps candidate URLs at 3 and de-duplicates", () => {
    makeLink("https://example.com/terms");
    makeLink("https://example.com/terms");
    makeLink("https://example.com/privacy");
    makeLink("https://example.com/tos");
    makeLink("https://example.com/contact");
    triggerTosAnalysis();

    const payload = chromeMock.sent[0] as {urls: string[];};
    expect(payload.urls).toHaveLength(3);
    expect(new Set(payload.urls).size).toBe(payload.urls.length);
    expect(payload.urls).not.toContain("https://example.com/contact");
  });

  it("finds TOS links inside nested shadow DOM", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });
    const a = document.createElement("a");
    a.href = "https://example.com/terms";
    a.textContent = "TOS";
    shadow.appendChild(a);

    triggerTosAnalysis();

    const payload = chromeMock.sent[0] as {urls: string[];};
    expect(payload.urls).toContain("https://example.com/terms");
  });

  it("releases the in-flight flag if the IPC throws", () => {

    (globalThis as any).chrome = {
      runtime: {
        sendMessage: () => {
          throw new Error("boom");
        },
        lastError: undefined
      }
    };
    makeLink("https://example.com/terms");
    triggerTosAnalysis();
    expect(isTosAnalysisInFlight()).toBe(false);
  });
});