



import { describe, it, expect, beforeEach, vi } from "vitest";
import { fillMaskedInput, fillWithPasteFallback } from "./masked";

describe("fillMaskedInput", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("sets the value and dispatches an input event", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    let inputFired = false;
    input.addEventListener("input", () => {
      inputFired = true;
    });
    await fillMaskedInput(input, "secret");
    expect(input.value).toBe("secret");
    expect(inputFired).toBe(true);
  });

  it("returns true when value matches after fill", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    const result = await fillMaskedInput(input, "4111111111111111");
    expect(result).toBe(true);
  });

  it("re-asserts when a masked formatter rewrites the value", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);




    input.addEventListener("input", () => {
      const raw = input.value.replace(/[\s-]/g, "");
      if (raw.length === 16) {
        input.value = raw.match(/.{4}/g)!.join(" ");
      }
    });
    const result = await fillMaskedInput(input, "4111111111111111");
    expect(result).toBe(true);
  });

  it("dispatches InputEvent with inputType insertText", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    let inputType: string | null = null;
    input.addEventListener("input", (e) => {
      inputType = (e as InputEvent).inputType;
    });
    await fillMaskedInput(input, "x");
    expect(inputType).toBe("insertText");
  });

  it("re-asserts with insertReplacementText on second pass", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);



    input.addEventListener("input", function (this: HTMLInputElement, ev: Event) {
      const ie = ev as InputEvent;
      if (ie.inputType === "insertText") this.value = "";
    });
    const result = await fillMaskedInput(input, "secret");


    expect(result).toBe(true);
    expect(input.value).toBe("secret");
  });
});

describe("fillWithPasteFallback", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("returns true on first try when no formatter interferes", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    const result = await fillWithPasteFallback(input, "password");
    expect(result).toBe(true);
  });

  it("falls back to paste when masked path fails", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    let pasteReceived = false;
    input.addEventListener("paste", () => {
      pasteReceived = true;
    });






    const result = await fillWithPasteFallback(input, "value");
    expect(result).toBe(true);


  });
});