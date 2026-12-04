



import { describe, it, expect, beforeEach } from "vitest";
import { registerCustomElements, getTagNames } from "./register";
import { getRootTagName } from "./VaultKeepRRoot";
import { getControlTagName } from "./VaultKeepRControl";

describe("registerCustomElements", () => {
  beforeEach(() => {

    document.documentElement.removeAttribute("data-vk-isolated-host");
    delete (document.documentElement as unknown as Record<string, unknown>)[
    "__vkElementTagNames__"];

  });

  it("returns tag names that match the helper functions", () => {
    const stash = getTagNames();
    expect(stash.root).toBe(getRootTagName());
    expect(stash.control).toBe(getControlTagName());
  });

  it("registers both custom elements", () => {
    const stash = registerCustomElements();
    expect(customElements.get(stash.root)).toBeDefined();
    expect(customElements.get(stash.control)).toBeDefined();
  });

  it("is idempotent — calling twice does not throw", () => {
    const a = registerCustomElements();
    expect(() => registerCustomElements()).not.toThrow();
    const b = registerCustomElements();
    expect(b.root).toBe(a.root);
  });

  it("can create instances of both registered elements", () => {
    const stash = registerCustomElements();
    const root = document.createElement(stash.root);
    const control = document.createElement(stash.control);
    expect(root.tagName.toLowerCase()).toBe(stash.root);
    expect(control.tagName.toLowerCase()).toBe(stash.control);
  });
});