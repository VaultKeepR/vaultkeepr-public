



import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  preventAction,
  isActionPrevented,
  runIfNotPrevented,
  preventActionOnForm } from
"./field-trap";

describe("preventAction", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("sets the action-prevented window", () => {
    vi.useFakeTimers();
    const input = document.createElement("input");
    document.body.appendChild(input);
    preventAction(input, 500);
    expect(isActionPrevented(input)).toBe(true);
    vi.advanceTimersByTime(600);
    expect(isActionPrevented(input)).toBe(false);
    vi.useRealTimers();
  });

  it("extends the window when called again", () => {
    vi.useFakeTimers();
    const input = document.createElement("input");
    document.body.appendChild(input);
    preventAction(input, 100);
    vi.advanceTimersByTime(50);
    preventAction(input, 1000);
    vi.advanceTimersByTime(200);
    expect(isActionPrevented(input)).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(isActionPrevented(input)).toBe(false);
    vi.useRealTimers();
  });

  it("caps duration at 5s", () => {
    vi.useFakeTimers();
    const input = document.createElement("input");
    document.body.appendChild(input);
    preventAction(input, 10000);
    vi.advanceTimersByTime(4500);
    expect(isActionPrevented(input)).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(isActionPrevented(input)).toBe(false);
    vi.useRealTimers();
  });
});

describe("isActionPrevented", () => {
  it("returns false for a field that was never marked", () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    expect(isActionPrevented(input)).toBe(false);
  });

  it("returns false for null", () => {
    expect(isActionPrevented(null)).toBe(false);
  });

  it("returns false for undefined", () => {
    expect(isActionPrevented(undefined)).toBe(false);
  });
});

describe("runIfNotPrevented", () => {
  it("runs the callback when not prevented", () => {
    const cb = vi.fn();
    const input = document.createElement("input");
    document.body.appendChild(input);
    expect(runIfNotPrevented(input, cb)).toBe(true);
    expect(cb).toHaveBeenCalled();
  });

  it("drops the callback when prevented", () => {
    const cb = vi.fn();
    const input = document.createElement("input");
    document.body.appendChild(input);
    preventAction(input, 1000);
    expect(runIfNotPrevented(input, cb)).toBe(false);
    expect(cb).not.toHaveBeenCalled();
  });

  it("swallows callback errors", () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    expect(() =>
    runIfNotPrevented(input, () => {
      throw new Error("boom");
    })
    ).not.toThrow();
  });

  it("handles null field", () => {
    const cb = vi.fn();

    expect(runIfNotPrevented(null, cb)).toBe(true);
    expect(cb).toHaveBeenCalled();
  });
});

describe("preventActionOnForm", () => {
  it("prevents action on all form fields", () => {
    const form = document.createElement("form");
    const a = document.createElement("input");
    const b = document.createElement("input");
    const sel = document.createElement("select");
    form.appendChild(a);
    form.appendChild(b);
    form.appendChild(sel);
    document.body.appendChild(form);
    preventActionOnForm(form, 1000);
    expect(isActionPrevented(a)).toBe(true);
    expect(isActionPrevented(b)).toBe(true);
    expect(isActionPrevented(sel)).toBe(true);
  });

  it("does nothing on a null form", () => {
    expect(() => preventActionOnForm(null as unknown as HTMLFormElement)).not.toThrow();
  });
});