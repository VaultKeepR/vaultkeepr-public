


import { describe, it, expect, vi, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";
import { installChromeMock } from "../helpers/chrome-mock";

beforeEach(() => {
  setupDOM(`<html><body></body></html>`, "https://example.com");
  installChromeMock();
  vi.resetModules();
});

describe("content-src/webauthn-content.ts", () => {
  it("setupWebAuthnBridge installs message listener", async () => {
    const { setupWebAuthnBridge } = await import("../../content-src/webauthn-content");
    const spy = vi.spyOn(window, "addEventListener");
    setupWebAuthnBridge();
    expect(spy).toHaveBeenCalledWith("message", expect.any(Function));
    spy.mockRestore();
  });

  it("ignores messages from other channels", async () => {
    const { setupWebAuthnBridge } = await import("../../content-src/webauthn-content");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    setupWebAuthnBridge();

    window.postMessage(
      { channel: "other-channel", direction: "page-to-content", type: "CREATE_REQUEST" },
      "*"
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(logSpy).not.toHaveBeenCalledWith(
      expect.stringContaining("Received CREATE_REQUEST")
    );
    logSpy.mockRestore();
  });

  it("ignores messages not from page-to-content direction", async () => {
    const { setupWebAuthnBridge } = await import("../../content-src/webauthn-content");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    setupWebAuthnBridge();

    window.postMessage(
      { channel: "vk-webauthn", direction: "content-to-page", type: "CREATE_REQUEST" },
      "*"
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(logSpy).not.toHaveBeenCalledWith(
      expect.stringContaining("Received CREATE_REQUEST")
    );
    logSpy.mockRestore();
  });

  it("routes conditional mediation GET to the conditional handler (W1)", async () => {





    (globalThis as any).chrome.runtime.sendMessage = vi.fn(
      (_msg: unknown, cb: (r: unknown) => void) => {
        cb({ ok: false, passkeys: [] });
        return true;
      }
    );
    const postMessageSpy = vi.spyOn(window, "postMessage");
    const { setupWebAuthnBridge } = await import("../../content-src/webauthn-content");
    setupWebAuthnBridge();



    window.dispatchEvent(
      new MessageEvent("message", {
        source: window,
        origin: window.location.origin,
        data: {
          channel: "vk-webauthn",
          direction: "page-to-content",
          type: "GET_REQUEST",
          data: {
            requestId: "cond-1",
            origin: "https://example.com",
            rpId: "example.com",
            options: { mediation: "conditional", challenge: "abc" }
          }
        }
      })
    );
    await new Promise((r) => setTimeout(r, 20));


    const responses = postMessageSpy.mock.calls.
    map((c) => c[0]).
    filter((m) => m && m.type === "GET_RESPONSE");
    expect(responses.length).toBeGreaterThan(0);
    expect(responses[0]).toMatchObject({ type: "GET_RESPONSE", useNative: true, requestId: "cond-1" });
    postMessageSpy.mockRestore();
  });

  it("routes non-conditional GET to the blocking auth handler (W1)", async () => {
    (globalThis as any).chrome.runtime.sendMessage = vi.fn(
      (_msg: unknown, cb: (r: unknown) => void) => {
        cb({ ok: false, passkeys: [] });
        return true;
      }
    );
    const postMessageSpy = vi.spyOn(window, "postMessage");
    const { setupWebAuthnBridge } = await import("../../content-src/webauthn-content");
    setupWebAuthnBridge();

    window.dispatchEvent(
      new MessageEvent("message", {
        source: window,
        origin: window.location.origin,
        data: {
          channel: "vk-webauthn",
          direction: "page-to-content",
          type: "GET_REQUEST",
          data: {
            requestId: "auth-1",
            origin: "https://example.com",
            rpId: "example.com",
            options: { mediation: "optional", challenge: "abc" }
          }
        }
      })
    );
    await new Promise((r) => setTimeout(r, 20));



    const responses = postMessageSpy.mock.calls.
    map((c) => c[0]).
    filter((m) => m && m.type === "GET_RESPONSE");
    expect(responses.length).toBeGreaterThan(0);
    expect(responses[0]).toMatchObject({ type: "GET_RESPONSE", useNative: true, requestId: "auth-1" });
    postMessageSpy.mockRestore();
  });

});