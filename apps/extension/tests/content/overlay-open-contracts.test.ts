import { describe, expect, it, vi, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

const credentials = { username: "audit-user", password: "SYNTHETIC_FILL", entryUrl: "https://example.com/login" };

function prime(el: HTMLElement, top = 40) {
  Object.defineProperty(el, "offsetWidth", { configurable: true, value: 200 });
  Object.defineProperty(el, "offsetHeight", { configurable: true, value: 30 });
  el.getBoundingClientRect = () => ({ width: 200, height: 30, top, bottom: top + 30, left: 20, right: 220, x: 20, y: top, toJSON() {} } as DOMRect);
}

describe("overlay open contracts", () => {
  beforeEach(() => {
    setupDOM('<body><form id="a"><input id="a-user" autocomplete="username"><input id="a-password" type="password" name="password"></form></body>', "https://example.com/login");
    const get = vi.fn((_keys, cb) => { cb?.({}); return Promise.resolve({}); });
    vi.stubGlobal("chrome", { runtime: { id: "probe", lastError: null, sendMessage: vi.fn((_m, cb) => cb?.({ entries: [{ id: "s", url: credentials.entryUrl, username: "synthetic" }], locked: false })) }, storage: { local: { get, set: vi.fn(async () => {}) }, session: { get, set: vi.fn(async () => {}) } } });
  });

  it("opens the picker for a qualified lone password even without autocomplete hints", async () => {
    const { computeOverlayConfidence } = await import("../../content-src/field-confidence");
    // Exactly the S1 shape: a connected, visible, qualified password with no
    // username pair and no autocomplete hint (banking step-2 pages).
    document.body.innerHTML = '<input id="lone-password" type="password" name="password">';
    const pw = document.getElementById("lone-password") as HTMLInputElement;
    prime(pw, 40);
    expect(computeOverlayConfidence(pw)).toBeGreaterThanOrEqual(60);
  });

  it("retains the iframe source frame id through the real top-frame handler", async () => {
    vi.useFakeTimers();
    const listeners: Array<(m: any, s: any, r: (v: any) => void) => unknown> = [];
    vi.stubGlobal("chrome", {
      runtime: {
        id: "probe",
        lastError: null,
        getURL: (s: string) => `chrome-extension://probe/${s}`,
        sendMessage: vi.fn((m: any, cb: any) => { cb?.({ entries: [{ id: "s", url: "https://vault.test/login", username: "synthetic" }], locked: false }); }),
        onMessage: { addListener: (f: any) => listeners.push(f), removeListener: vi.fn() },
      },
      storage: { local: { get: vi.fn((_k, cb) => cb?.({})), set: vi.fn(async () => {}) }, session: { get: vi.fn((_k, cb) => cb?.({})), set: vi.fn(async () => {}) } },
      webNavigation: { getFrame: vi.fn(async () => ({ url: "https://vault.test/frame-login" })) },
      tabs: { sendMessage: vi.fn(async () => ({})) },
    });
    document.body.innerHTML = '<iframe src="https://vault.test/frame-login"></iframe>';
    const iframe = document.querySelector("iframe")!;
    Object.defineProperty(iframe, "getBoundingClientRect", { configurable: true, value: () => ({ width: 500, height: 400, top: 100, bottom: 500, left: 100, right: 600, x: 100, y: 100, toJSON() {} }) });

    await import("../../content-src/main");
    expect(listeners.length).toBeGreaterThan(0);
    for (const listener of listeners) {
      listener({ type: "SHOW_LOGIN_OVERLAY_FROM_IFRAME", locked: false, sourceFrameId: 7, frameUrl: "https://vault.test/frame-login", fieldKind: "login", confidence: 100, fieldRect: { top: 80, left: 30, width: 220, height: 32 } }, {}, () => {});
    }
    await vi.advanceTimersByTimeAsync(50);
    const { overlayManager } = await import("../../content-src/overlays-v2/core/OverlayManager");
    const spec = overlayManager.get("login") as { props: Record<string, unknown> } | null;
    expect(spec).not.toBeNull();
    expect(spec?.props.sourceFrameId).toBe(7);
    overlayManager.closeAll();
    vi.useRealTimers();
  });
});
