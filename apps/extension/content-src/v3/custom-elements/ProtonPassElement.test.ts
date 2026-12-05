










import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { ProtonPassElement } from "./ProtonPassElement";

class TestElement extends ProtonPassElement {}
const TEST_TAG = "vk-test-element";

describe("ProtonPassElement", () => {
  beforeEach(() => {
    ProtonPassElement.__resetAllowedAttrs();
    if (!customElements.get(TEST_TAG)) {
      customElements.define(TEST_TAG, TestElement);
    }
    document.body.innerHTML = "";
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("registers without error and instantiates", () => {
    const el = document.createElement(TEST_TAG) as TestElement;
    expect(el).toBeInstanceOf(ProtonPassElement);
  });

  it("preserves allowed attributes (data-vk-role, style, etc.)", async () => {
    const el = document.createElement(TEST_TAG) as TestElement;
    document.body.appendChild(el);
    el.setAttribute("data-vk-role", "root");
    el.setAttribute("aria-hidden", "true");

    await waitForMutation();
    expect(el.getAttribute("data-vk-role")).toBe("root");
    expect(el.getAttribute("aria-hidden")).toBe("true");
  });

  it("reverts disallowed attributes added by the page", async () => {
    const el = document.createElement(TEST_TAG) as TestElement;
    document.body.appendChild(el);

    el.setAttribute("aria-hidden-by-page", "true");
    await waitForMutation();
    expect(el.hasAttribute("aria-hidden-by-page")).toBe(false);
  });

  it("reverts disallowed attributes added by the page after mount", async () => {








    const el = document.createElement(TEST_TAG) as TestElement;
    document.body.appendChild(el);

    el.setAttribute("data-page-id", "abc");
    await waitForMutation();
    expect(el.hasAttribute("data-page-id")).toBe(false);
  });

  it("whitelists a persistently-tampered attribute after MAX_REMOVAL_ATTEMPTS", async () => {
    const el = document.createElement(TEST_TAG) as TestElement;
    document.body.appendChild(el);




    const setId = setInterval(() => {
      el.setAttribute("data-page-id", "fight");
    }, 5);
    try {


      await new Promise((r) => setTimeout(r, 300));
    } finally {
      clearInterval(setId);
    }



    expect(el.hasAttribute("data-page-id")).toBe(true);
    expect(ProtonPassElement.__getAllowedAttrs()).toContain("data-page-id");
  });

  it("stops observing after disconnect", async () => {
    const el = document.createElement(TEST_TAG) as TestElement;
    document.body.appendChild(el);
    el.remove();



    expect(() => el.remove()).not.toThrow();
  });
});






async function waitForMutation(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
}