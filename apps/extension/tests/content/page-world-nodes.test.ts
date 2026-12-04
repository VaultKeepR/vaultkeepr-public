import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM('<body></body>', "https://example.com/login");
  document.body.innerHTML = "";
  const get = vi.fn((_keys, cb) => { cb?.({}); return Promise.resolve({}); });
  vi.stubGlobal("chrome", { runtime: { id: "probe", lastError: null, sendMessage: vi.fn((_m, cb) => cb?.({ entries: [], locked: false })) }, storage: { local: { get, set: vi.fn(async () => {}) }, session: { get, set: vi.fn(async () => {}) } } });
});

describe("overlay nodes are created in the page world when reachable", () => {
  it("creates the isolated host through the page document so React can read the node", async () => {
    const created: string[] = [];
    const pageDocument = {
      body: {
        insertAdjacentHTML: (position: InsertPosition, html: string) => {
          created.push("div");
          document.body.insertAdjacentHTML(position, html);
        },
      },
    };
    (window as unknown as { wrappedJSObject?: unknown }).wrappedJSObject = { document: pageDocument };
    const { ensureIsolatedHost } = await import("../../content-src/v3/custom-elements/createIsolatedHost");
    const host = ensureIsolatedHost();
    expect(created).toContain("div");
    expect(host).not.toBeNull();
    expect(host!.host.getAttribute("data-vk-isolated-host")).toBe("1");
    delete (window as unknown as { wrappedJSObject?: unknown }).wrappedJSObject;
  });

  it("creates inline field icons in the content world (they live in the shadow)", async () => {
    const created: string[] = [];
    const pageDocument = {
      createElement: (tag: string) => { created.push(tag); return document.createElement(tag); },
    };
    (window as unknown as { wrappedJSObject?: unknown }).wrappedJSObject = { document: pageDocument };
    const field = document.createElement("input");
    field.type = "password"; field.name = "password";
    document.body.appendChild(field);
    Object.defineProperty(field, "offsetWidth", { value: 200, configurable: true });
    Object.defineProperty(field, "offsetHeight", { value: 30, configurable: true });
    field.getBoundingClientRect = () => ({ width: 200, height: 30, top: 40, bottom: 70, left: 20, right: 220, x: 20, y: 40, toJSON() {} } as DOMRect);
    const { initInlineIcons } = await import("../../content-src/v3/inline-icon");
    initInlineIcons();
    // scan is rAF-scheduled: flush before asserting
    await new Promise((r) => setTimeout(r, 60));
    // The icon itself lives inside the host shadow (invisible to the page), so
    // it must NOT be created through the page document.
    expect(created).not.toContain("button");
    const host = document.querySelector("[data-vk-isolated-host='1']");
    const icon = host?.shadowRoot?.querySelector("[data-vk-inline-icon]");
    expect(icon).toBeTruthy();
    delete (window as unknown as { wrappedJSObject?: unknown }).wrappedJSObject;
  });
});
