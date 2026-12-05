



import { describe, it, expect, beforeEach, vi } from "vitest";
import { pasteFill, valuesMatchAfterMask } from "./paste";

describe("valuesMatchAfterMask", () => {
  it("matches exact strings", () => {
    expect(valuesMatchAfterMask("abc", "abc")).toBe(true);
  });

  it("ignores spaces", () => {
    expect(valuesMatchAfterMask("4111 1111 1111 1111", "4111111111111111")).toBe(true);
  });

  it("ignores dashes", () => {
    expect(valuesMatchAfterMask("4111-1111-1111-1111", "4111111111111111")).toBe(true);
  });

  it("rejects different content", () => {
    expect(valuesMatchAfterMask("4111 1111 1111 1112", "4111111111111111")).toBe(false);
  });
});

describe("pasteFill", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("focuses the field", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();

    await pasteFill(input, "test");
    expect(document.activeElement).toBe(input);
  });

  it("dispatches a paste event with the value in clipboardData", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    let receivedText: string | null = null;
    input.addEventListener("paste", (e) => {
      const ce = e as ClipboardEvent;
      receivedText = ce.clipboardData?.getData("text/plain") ?? null;
    });
    await pasteFill(input, "secret123");
    expect(receivedText).toBe("secret123");
  });

  it("dispatches a beforeinput event when option is set", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    let beforeInputData: string | null = null;
    input.addEventListener("beforeinput", (e) => {
      beforeInputData = (e as InputEvent).data;
    });
    await pasteFill(input, "secret", { dispatchBeforeInput: true });
    expect(beforeInputData).toBe("secret");
  });

  it("does NOT dispatch beforeinput by default", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    let fired = false;
    input.addEventListener("beforeinput", () => {
      fired = true;
    });
    await pasteFill(input, "secret");
    expect(fired).toBe(false);
  });

  it("works on a textarea", async () => {
    const ta = document.createElement("textarea");
    document.body.appendChild(ta);
    let receivedText: string | null = null;
    ta.addEventListener("paste", (e) => {
      const ce = e as ClipboardEvent;
      receivedText = ce.clipboardData?.getData("text/plain") ?? null;
    });
    await pasteFill(ta, "long\ntext\nhere");
    expect(receivedText).toBe("long\ntext\nhere");
  });

  it("can be called with focus: false", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);

    let received = false;
    input.addEventListener("paste", () => {
      received = true;
    });
    await pasteFill(input, "x", { focus: false });
    expect(received).toBe(true);
  });
});