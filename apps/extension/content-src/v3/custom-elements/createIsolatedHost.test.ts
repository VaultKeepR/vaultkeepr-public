



import { describe, it, expect, beforeEach } from "vitest";
import {
  createIsolatedHost,
  ensureIsolatedHost } from
"./createIsolatedHost";
import { registerCustomElements, getTagNames } from "./register";

describe("createIsolatedHost", () => {
  beforeEach(() => {
    document.body.innerHTML = "";

    delete (document.documentElement as unknown as Record<string, unknown>)[
    "__vkElementTagNames__"];

  });

  it("creates a host with a shadow root and a mount point", () => {
    registerCustomElements();
    const result = createIsolatedHost();
    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.host).toBeInstanceOf(HTMLElement);
    expect(result.shadow).toBeInstanceOf(ShadowRoot);
    expect(result.mountPoint).toBeInstanceOf(HTMLElement);
    expect(result.shadow.contains(result.mountPoint)).toBe(true);
  });

  it("sets data-vk-isolated-host and data-vk-role on the host", () => {
    registerCustomElements();
    const result = createIsolatedHost();
    if (!result) throw new Error("expected host");
    expect(result.host.getAttribute("data-vk-isolated-host")).toBe("1");
    expect(result.host.getAttribute("data-vk-role")).toBe("root");
  });

  it("uses the same tag name as getTagNames()", () => {
    const stash = registerCustomElements();
    const result = createIsolatedHost();
    if (!result) throw new Error("expected host");
    expect(result.host.tagName.toLowerCase()).toBe(stash.root);
  });

  it("reuses an existing host on second call (idempotent)", () => {
    const first = ensureIsolatedHost();
    if (!first) throw new Error("expected host");
    const second = ensureIsolatedHost();
    if (!second) throw new Error("expected host");
    expect(second.host).toBe(first.host);
    expect(second.mountPoint).toBe(first.mountPoint);
  });

  it("returns null when document is undefined (SSR safety)", () => {


    const originalBody = document.body;
    Object.defineProperty(document, "body", {
      configurable: true,
      get: () => null
    });
    try {
      const result = ensureIsolatedHost();
      expect(result).toBeNull();
    } finally {
      Object.defineProperty(document, "body", {
        configurable: true,
        get: () => originalBody
      });
    }
  });

  it("appends the host to document.body", () => {
    const result = createIsolatedHost();
    if (!result) throw new Error("expected host");
    expect(document.body.contains(result.host)).toBe(true);
  });
});