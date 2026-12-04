



import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  VaultKeepRRoot,
  getRootTagName } from
"./VaultKeepRRoot";

describe("VaultKeepRRoot", () => {
  beforeEach(() => {
    VaultKeepRRoot.__resetHash();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("derives a stable tag name from the extension ID", () => {



    const tag = getRootTagName();
    expect(tag).toMatch(/^vk-root-[0-9a-z]{6}$/);
  });

  it("is stable across calls when chrome.runtime.id is unchanged", () => {
    const a = getRootTagName();
    const b = getRootTagName();
    expect(a).toBe(b);
  });

  it("exposes a class that can be registered as a custom element", () => {
    const tag = getRootTagName();
    if (!customElements.get(tag)) {
      customElements.define(tag, VaultKeepRRoot);
    }
    const el = document.createElement(tag);
    expect(el).toBeInstanceOf(VaultKeepRRoot);
  });

  it("re-attaches itself to document.body after removal (SPA recovery)", async () => {
    const tag = getRootTagName();
    if (!customElements.get(tag)) {
      customElements.define(tag, VaultKeepRRoot);
    }
    const el = document.createElement(tag) as VaultKeepRRoot;
    document.body.appendChild(el);
    expect(document.body.contains(el)).toBe(true);
    el.remove();


    await new Promise((r) => setTimeout(r, 10));
    expect(document.body.contains(el)).toBe(true);
  });

  it("dispatches a vk-root-removed event on document when removed", async () => {
    const tag = getRootTagName();
    if (!customElements.get(tag)) {
      customElements.define(tag, VaultKeepRRoot);
    }
    const el = document.createElement(tag) as VaultKeepRRoot;
    document.body.appendChild(el);
    let fired = 0;
    const handler = () => {
      fired++;
    };
    document.addEventListener("vk-root-removed", handler);
    try {
      el.remove();


      expect(fired).toBe(1);
    } finally {
      document.removeEventListener("vk-root-removed", handler);
    }
  });

  it("does not interfere with sibling elements in document.body", () => {



    const tag = getRootTagName();
    if (!customElements.get(tag)) {
      customElements.define(tag, VaultKeepRRoot);
    }
    const el = document.createElement(tag) as VaultKeepRRoot;
    document.body.appendChild(el);
    const sibling = document.createElement("div");
    document.body.appendChild(sibling);
    expect(document.body.children.length).toBe(2);
    expect(document.body.children[0]).toBe(el);
    expect(document.body.children[1]).toBe(sibling);
  });
});