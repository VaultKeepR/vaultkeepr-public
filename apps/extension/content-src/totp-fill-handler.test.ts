import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM, makeInput } from "./test-helper";
import {
  fillTotpCode,
  requestAndFillTotp } from
"./totp-fill-handler";

describe("fillTotpCode", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("fills the provided TOTP field", () => {
    const input = makeInput({});
    input.type = "text";
    input.name = "otp";
    document.body.appendChild(input);

    fillTotpCode("123456", input);
    expect(input.value).toBe("123456");
  });

  it("finds a TOTP field when target is omitted", () => {
    const input = makeInput({});
    input.type = "tel";
    input.id = "totp";
    document.body.appendChild(input);

    expect(fillTotpCode("654321")).toBe(true);
    expect(input.value).toBe("654321");
  });

  it("returns false when no TOTP field exists", () => {
    expect(fillTotpCode("000000")).toBe(false);
  });
});

describe("requestAndFillTotp", () => {
  beforeEach(() => {
    setupDOM();
    globalThis.chrome = {
      runtime: {
        id: "test-extension-id",
        sendMessage: vi.fn((msg, cb) => {
          cb({
            entries: [
            { id: "entry-1", label: "alice", code: "987654" }],

            remaining: 25,
            period: 30
          });
        })
      }
    } as any;
  });

  it("fetches and fills the detected TOTP field", async () => {
    const input = makeInput({});
    input.type = "text";
    input.name = "otp";
    document.body.appendChild(input);

    const ok = await requestAndFillTotp({ autoFill: true, showOverlay: false });
    expect(ok).toBe(true);
    expect(input.value).toBe("987654");
  });

  it("returns false when background has no code", async () => {
    (chrome.runtime.sendMessage as any) = vi.fn((msg, cb) => cb({}));

    const ok = await requestAndFillTotp({ autoFill: false });
    expect(ok).toBe(false);
  });
});