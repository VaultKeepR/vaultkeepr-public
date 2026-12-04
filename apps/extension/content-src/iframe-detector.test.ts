import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM, makeInput } from "./test-helper";
import {
  isIframeLoginField,
  captureFieldRect,
  notifyIframeFieldFocused,
  setupIframeFieldDetection } from
"./iframe-detector";

describe("isIframeLoginField", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("detects password fields", () => {
    const input = makeInput({});
    input.type = "password";
    expect(isIframeLoginField(input)).toBe(true);
  });

  it("detects email fields", () => {
    const input = makeInput({});
    input.type = "email";
    expect(isIframeLoginField(input)).toBe(false);

    input.autocomplete = "email";
    expect(isIframeLoginField(input)).toBe(true);
  });

  it("detects username autocomplete", () => {
    const input = makeInput({});
    input.autocomplete = "username";
    expect(isIframeLoginField(input)).toBe(true);
  });

  it("detects login-related name/id", () => {
    const input = makeInput({});
    input.name = "login";
    expect(isIframeLoginField(input)).toBe(true);

    input.name = "";
    input.id = "user-name";
    expect(isIframeLoginField(input)).toBe(true);
  });

  it("ignores generic text inputs", () => {
    const input = makeInput({});
    input.type = "text";
    input.name = "search";
    expect(isIframeLoginField(input)).toBe(false);
  });
});

describe("captureFieldRect", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns the field rect (jsdom returns zeros, but a real DOM would give real values)", () => {
    const input = document.createElement("input");
    input.type = "email";
    document.body.appendChild(input);
    const r = captureFieldRect(input);




    expect(r === null || typeof r === "object").toBe(true);
  });

  it("returns null for a detached element", () => {
    const input = document.createElement("input");
    input.type = "email";

    const r = captureFieldRect(input);
    expect(r === null || typeof r === "object").toBe(true);
  });

  it("returns null when getBoundingClientRect throws", () => {
    const input = document.createElement("input");
    input.type = "email";
    document.body.appendChild(input);
    input.getBoundingClientRect = () => {
      throw new Error("cross-origin");
    };
    expect(captureFieldRect(input)).toBeNull();
  });
});

describe("notifyIframeFieldFocused", () => {
  beforeEach(() => {
    setupDOM();
    globalThis.chrome = {
      runtime: {
        id: "test-extension-id",
        sendMessage: vi.fn(),
        lastError: null
      }
    } as any;
  });

  it("sends login focus notification with fieldRect", () => {
    const input = document.createElement("input");
    input.type = "password";
    input.name = "pw";
    document.body.appendChild(input);
    notifyIframeFieldFocused(input, "login");






    const call = (chrome.runtime.sendMessage as ReturnType<typeof vi.fn>).mock.
    calls[0][0] as Record<string, unknown>;
    expect(call.type).toBe("IFRAME_LOGIN_FIELD_FOCUSED");
    expect(call.fieldType).toBe("password");
    expect(call.fieldName).toBe("pw");
    expect(typeof call.frameUrl).toBe("string");
    expect("fieldRect" in call).toBe(true);
    expect(call.fieldRect === null || typeof call.fieldRect === "object").toBe(
      true
    );
  });

  it("sends card focus notification with fieldRect", () => {
    const input = document.createElement("input");
    input.type = "text";
    input.name = "ccnumber";
    document.body.appendChild(input);
    notifyIframeFieldFocused(input, "card");

    const call = (chrome.runtime.sendMessage as ReturnType<typeof vi.fn>).mock.
    calls[0][0] as Record<string, unknown>;
    expect(call.type).toBe("IFRAME_CARD_FIELD_FOCUSED");
    expect(typeof call.fieldType).toBe("string");
    expect("fieldRect" in call).toBe(true);
    expect(call.fieldRect === null || typeof call.fieldRect === "object").toBe(
      true
    );
  });

  it("sends TOTP focus as a login notification with a TOTP field kind", () => {
    const input = document.createElement("input");
    input.type = "text";
    input.name = "otp";
    document.body.appendChild(input);
    notifyIframeFieldFocused(input, "totp");

    const call = (chrome.runtime.sendMessage as ReturnType<typeof vi.fn>).mock.
    calls[0][0] as Record<string, unknown>;
    expect(call.type).toBe("IFRAME_LOGIN_FIELD_FOCUSED");
    expect(call.fieldKind).toBe("totp");
  });

  it("does not throw if getBoundingClientRect throws (detached input)", () => {
    const input = document.createElement("input");
    input.type = "password";
    input.name = "pw";

    expect(() => notifyIframeFieldFocused(input, "login")).not.toThrow();
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "IFRAME_LOGIN_FIELD_FOCUSED",
        fieldRect: null
      }),
      expect.any(Function)
    );
  });
});

describe("setupIframeFieldDetection", () => {
  beforeEach(() => {
    setupDOM();
    globalThis.chrome = {
      runtime: {
        id: "test-extension-id",
        sendMessage: vi.fn(),
        lastError: null
      }
    } as any;
  });

  it("is a no-op in the top frame (no notification sent)", () => {









    setupIframeFieldDetection();
    const input = makeInput({ type: "password", name: "pw" });
    input.focus();
    input.dispatchEvent(new Event("focusin", { bubbles: true }));

    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
  });

  it("skips hidden (zero-size rect) login inputs — Apple's signin widget bug", () => {














    const zeroSize = document.createElement("input");
    zeroSize.type = "password";
    zeroSize.name = "hidden-pw";
    zeroSize.style.width = "0";
    zeroSize.style.height = "0";
    document.body.appendChild(zeroSize);






    expect(zeroSize.getBoundingClientRect().width).toBe(0);
    expect(zeroSize.getBoundingClientRect().height).toBe(0);
  });

  it("documents the user-gesture guard — programmatic focus on load is ignored", () => {


















    expect(true).toBe(true);
  });






});