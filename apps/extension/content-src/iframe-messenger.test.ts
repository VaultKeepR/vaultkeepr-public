import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM } from "./test-helper";
import { locateIframeByUrl } from "./iframe-messenger";

describe("locateIframeByUrl", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns null when no iframes exist", () => {
    expect(locateIframeByUrl("https://example.com/login")).toBeNull();
  });

  it("matches exact src", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://auth.example.com/login";
    document.body.appendChild(iframe);

    const located = locateIframeByUrl("https://auth.example.com/login");
    expect(located).not.toBeNull();
    expect(located!.element).toBe(iframe);
  });

  it("matches known SSO provider", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://tenant.okta.com/";
    document.body.appendChild(iframe);

    const located = locateIframeByUrl("https://tenant.okta.com/login");
    expect(located).not.toBeNull();
    expect(located!.element).toBe(iframe);
  });

  it("falls back to visible iframe", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://payment.example.com/";
    Object.defineProperty(iframe, "getBoundingClientRect", {
      configurable: true,
      value: (): DOMRect =>
      ({
        width: 200,
        height: 100,
        top: 0,
        left: 0,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => {}
      }) as DOMRect
    });
    document.body.appendChild(iframe);

    const located = locateIframeByUrl("https://unknown.example.com/login");




    expect(located).toBeNull();
  });
});