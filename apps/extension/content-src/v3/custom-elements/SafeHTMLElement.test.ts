













import { describe, it, expect } from "vitest";
import { SafeHTMLElement } from "./SafeHTMLElement";

describe("SafeHTMLElement", () => {
  it("returns the original HTMLElement when the prototype is unpatched", () => {



    expect(SafeHTMLElement).toBe(HTMLElement);
  });

  it("can be used as a base for custom elements", () => {




    class TestEl extends SafeHTMLElement {}
    customElements.define("vk-safe-test-el", TestEl);
    const el = document.createElement("vk-safe-test-el");
    expect(el).toBeInstanceOf(SafeHTMLElement);
    expect(el).toBeInstanceOf(HTMLElement);
  });
});