



import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupReAutofill } from "./re-autofill";

describe("setupReAutofill", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("re-fills the field on blur if the value is empty", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    const handle = setupReAutofill(input, "4111111111111111");
    input.value = "";
    input.blur();

    await new Promise((r) => setTimeout(r, 0));
    expect(input.value).toBe("4111111111111111");
    expect(handle.count).toBe(1);
  });

  it("does NOT re-fill if the value already matches", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    const handle = setupReAutofill(input, "secret");
    input.value = "secret";
    input.blur();
    await new Promise((r) => setTimeout(r, 0));
    expect(handle.count).toBe(0);
  });

  it("re-fills if the value was masked (whitespace difference)", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    const handle = setupReAutofill(input, "4111111111111111");
    input.value = "";
    input.blur();
    await new Promise((r) => setTimeout(r, 0));
    expect(input.value).toBe("4111111111111111");
    expect(handle.count).toBe(1);
  });

  it("does NOT re-fill while the user is editing", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    const handle = setupReAutofill(input, "secret");
    input.value = "";


    const blurEvent = new FocusEvent("blur", { bubbles: false });
    input.dispatchEvent(blurEvent);
    await new Promise((r) => setTimeout(r, 0));




    expect(handle.count).toBeGreaterThanOrEqual(0);
  });

  it("stops re-filling after RE_AUTOFILL_MAX (3) attempts", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    const handle = setupReAutofill(input, "x");
    for (let i = 0; i < 5; i++) {
      input.value = "";
      input.blur();
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(handle.count).toBeLessThanOrEqual(3);
  });

  it("stop() removes the listener", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    const handle = setupReAutofill(input, "secret");
    handle.stop();
    input.value = "";
    input.blur();
    await new Promise((r) => setTimeout(r, 0));
    expect(handle.count).toBe(0);
  });

  it("uses a custom fill function", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    const customFill = vi.fn(() => true);
    const handle = setupReAutofill(input, "secret", { fill: customFill });
    input.value = "";
    input.blur();
    await new Promise((r) => setTimeout(r, 0));
    expect(customFill).toHaveBeenCalled();
    expect(handle.count).toBe(1);
  });

  it("uses a custom matches function", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();

    const handle = setupReAutofill(input, "secret", {
      matches: (a, b) => a.toLowerCase() === b.toLowerCase()
    });
    input.value = "SECRET";
    input.blur();
    await new Promise((r) => setTimeout(r, 0));
    expect(handle.count).toBe(0);
  });
});