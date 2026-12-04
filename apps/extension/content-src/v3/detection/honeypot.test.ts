



import { describe, it, expect, beforeEach } from "vitest";
import { isHoneypot, filterHoneypots } from "./honeypot";

function withStyle(el: HTMLElement, css: Partial<CSSStyleDeclaration>) {
  Object.entries(css).forEach(([k, v]) => {
    (el.style as unknown as Record<string, string>)[k] = String(v);
  });
}

describe("isHoneypot", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("returns false for a normal field", () => {
    const input = document.createElement("input");
    input.name = "email";
    document.body.appendChild(input);
    expect(isHoneypot(input)).toBe(false);
  });

  it("returns true when name contains 'honeypot'", () => {
    const input = document.createElement("input");
    input.name = "honeypot-field";
    document.body.appendChild(input);
    expect(isHoneypot(input)).toBe(true);
  });

  it("returns true when name contains 'screenreader-only'", () => {
    const input = document.createElement("input");
    input.className = "screenreader-only";
    document.body.appendChild(input);
    expect(isHoneypot(input)).toBe(true);
  });

  it("returns true when name contains 'offscreen'", () => {
    const input = document.createElement("input");
    input.id = "move-offscreen";
    document.body.appendChild(input);
    expect(isHoneypot(input)).toBe(true);
  });

  it("returns true when name contains 'spam'", () => {
    const input = document.createElement("input");
    input.name = "antispam";
    document.body.appendChild(input);
    expect(isHoneypot(input)).toBe(true);
  });

  it("returns true when positioned absolute + left: -9999 + value '0'", () => {
    const input = document.createElement("input");
    withStyle(input, { position: "absolute", left: "-9999px" });
    input.value = "0";
    document.body.appendChild(input);
    expect(isHoneypot(input)).toBe(true);
  });

  it("does NOT trigger offscreen detection without a placeholder value", () => {
    const input = document.createElement("input");
    withStyle(input, { position: "absolute", left: "-9999px" });
    input.value = "real-user-input";
    document.body.appendChild(input);
    expect(isHoneypot(input)).toBe(false);
  });

  it("returns true for tabindex=-1 + aria-hidden", () => {
    const input = document.createElement("input");
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    document.body.appendChild(input);
    expect(isHoneypot(input)).toBe(true);
  });

  it("returns false for a normal field with tabindex=-1 alone", () => {
    const input = document.createElement("input");
    input.tabIndex = -1;
    document.body.appendChild(input);
    expect(isHoneypot(input)).toBe(false);
  });

  it("returns false for null/undefined", () => {
    expect(isHoneypot(null)).toBe(false);
    expect(isHoneypot(undefined)).toBe(false);
  });
});

describe("filterHoneypots", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("removes honeypot fields from the array", () => {
    const good = document.createElement("input");
    good.name = "email";
    const honeypot = document.createElement("input");
    honeypot.name = "honeypot";
    document.body.appendChild(good);
    document.body.appendChild(honeypot);
    const result = filterHoneypots([good, honeypot]);
    expect(result).toEqual([good]);
  });
});