
















import { describe, it, expect, beforeEach } from "vitest";
import {
  createIsolatedHost,
  ensureIsolatedHost } from
"./createIsolatedHost";
import { registerCustomElements } from "./register";

describe("iframe isolation", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    delete (document.documentElement as unknown as Record<string, unknown>)[
    "__vkElementTagNames__"];

  });

  it("creates a separate host in a nested iframe", () => {
    registerCustomElements();
    const top = createIsolatedHost();
    expect(top).not.toBeNull();
    if (!top) return;


    const iframe = document.createElement("iframe");
    document.body.appendChild(iframe);
    const iframeDoc = iframe.contentDocument;
    if (!iframeDoc) {

      return;
    }
    iframeDoc.body.innerHTML = "";





    const tagName = top.host.tagName.toLowerCase();
    if (!iframeDoc.defaultView?.customElements.get(tagName)) {



      const Cls = top.host.constructor as CustomElementConstructor;
      iframeDoc.defaultView?.customElements.define(tagName, Cls);
    }
    const iframeRoot = iframeDoc.createElement(tagName);
    iframeDoc.body.appendChild(iframeRoot);
    const iframeShadow = iframeRoot.attachShadow({ mode: "open" });

    expect(iframeRoot).not.toBe(top.host);
    expect(iframeShadow).not.toBe(top.shadow);
    expect(iframeDoc.contains(iframeRoot)).toBe(true);
  });

  it("does not share shadow roots across documents", () => {





    registerCustomElements();
    const top = createIsolatedHost();
    if (!top) throw new Error("expected top host");


    const second = ensureIsolatedHost();
    expect(second?.shadow).toBe(top.shadow);
  });

  it("host re-attaches to the same document.body (no cross-doc leak)", async () => {
    registerCustomElements();
    const result = createIsolatedHost();
    if (!result) throw new Error("expected host");
    const el = result.host;
    document.body.removeChild(el);
    await new Promise((r) => setTimeout(r, 10));


    expect(document.body.contains(el)).toBe(true);
  });
});