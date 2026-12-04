import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM } from "./test-helper";
import { isTotpField, findTotpInput } from "./totp-detector";

function setupVisibleDOM() {
  setupDOM();
  // Semantic detectors now share live-target eligibility. Only the jsdom
  // geometry seam is mocked; positive controls are connected DOM elements.
  Object.defineProperty(HTMLInputElement.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () => ({ width: 120, height: 24, x: 0, y: 0, top: 0, left: 0, right: 120, bottom: 24, toJSON: () => ({}) }),
  });
}

describe("isTotpField", () => {
  beforeEach(() => {
    setupVisibleDOM();
  });

  it("detects autocomplete=one-time-code", () => {
    const input = document.createElement("input");
    input.type = "text";
    input.autocomplete = "one-time-code";
    document.body.appendChild(input);
    expect(isTotpField(input)).toBe(true);
  });

  it("detects TOTP keywords", () => {
    const input = document.createElement("input");
    input.type = "tel";
    input.name = "totp-code";
    document.body.appendChild(input);
    expect(isTotpField(input)).toBe(true);
  });

  it("detects MFA keywords", () => {
    const input = document.createElement("input");
    input.type = "number";
    input.id = "mfa-token";
    document.body.appendChild(input);
    expect(isTotpField(input)).toBe(true);
  });

  it("rejects unrelated numeric inputs", () => {
    const input = document.createElement("input");
    input.type = "text";
    input.name = "coupon";
    expect(isTotpField(input)).toBe(false);
  });

  it("rejects non text/tel/number inputs", () => {
    const input = document.createElement("input");
    input.type = "email";
    input.name = "otp";
    expect(isTotpField(input)).toBe(false);
  });
});

describe("findTotpInput", () => {
  beforeEach(() => {
    setupVisibleDOM();
  });

  it("finds the first TOTP input", () => {
    const form = document.createElement("form");
    const search = document.createElement("input");
    search.type = "text";
    search.name = "search";
    const otp = document.createElement("input");
    otp.type = "text";
    otp.name = "otp";
    form.appendChild(search);
    form.appendChild(otp);
    document.body.appendChild(form);

    expect(findTotpInput()).toBe(otp);
  });

  it("returns null when no TOTP input exists", () => {
    expect(findTotpInput()).toBeNull();
  });
});

describe("isGeneric2faContext (page-vocabulary detection)", () => {
  beforeEach(() => {
    setupVisibleDOM();
  });

  it("accepts inputmode=numeric + maxLength=6 when page title says 'two-factor'", () => {
    document.title = "Two-factor authentication — Acme";
    const input = document.createElement("input");
    input.type = "text";
    input.setAttribute("inputmode", "numeric");
    input.maxLength = 6;
    document.body.appendChild(input);
    expect(isTotpField(input)).toBe(true);
  });

  it("accepts when a heading inside the form says 'Verification code'", () => {
    const form = document.createElement("form");
    const h = document.createElement("h1");
    h.textContent = "Enter your verification code";
    const input = document.createElement("input");
    input.type = "text";
    input.setAttribute("inputmode", "numeric");
    input.maxLength = 6;
    form.appendChild(h);
    form.appendChild(input);
    document.body.appendChild(form);
    expect(isTotpField(input)).toBe(true);
  });

  it("accepts when a <label for=...> says 'Authenticator code'", () => {
    const input = document.createElement("input");
    input.type = "text";
    input.id = "code";
    input.setAttribute("inputmode", "numeric");
    input.maxLength = 6;
    const lbl = document.createElement("label");
    lbl.setAttribute("for", "code");
    lbl.textContent = "Authenticator app code";
    document.body.appendChild(lbl);
    document.body.appendChild(input);
    expect(isTotpField(input)).toBe(true);
  });

  it("rejects when no 2FA vocabulary is on the page", () => {
    const input = document.createElement("input");
    input.type = "text";
    input.setAttribute("inputmode", "numeric");
    input.maxLength = 6;
    document.body.appendChild(input);

    expect(isTotpField(input)).toBe(false);
  });

  it("rejects when inputmode is not numeric (no false positives)", () => {
    document.title = "Two-factor authentication";
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 6;

    document.body.appendChild(input);
    expect(isTotpField(input)).toBe(false);
  });

  it("rejects when maxLength is too large (zip code / phone number)", () => {
    document.title = "Two-factor authentication";
    const input = document.createElement("input");
    input.type = "text";
    input.setAttribute("inputmode", "numeric");
    input.maxLength = 20;
    document.body.appendChild(input);
    expect(isTotpField(input)).toBe(false);
  });
});