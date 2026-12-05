import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupDOM } from "../helpers/dom-mock";
import { setActiveLoginAnchor, setJustFilledFromOverlay } from "../../content-src/utils";

let listener: (message: any, sender: any, response: (result: any) => void) => unknown;
let child: Window;
beforeEach(async () => {
  setupDOM("<body></body>", "https://example.com/login");
  const iframe = document.createElement("iframe");
  iframe.src = "https://example.com/frame";
  document.body.appendChild(iframe);
  child = iframe.contentWindow!;
  child.document.open();
  child.document.write('<body><input id="search" type="search"><form><input id="user" name="username" autocomplete="username"><input id="password" name="password" type="password" autocomplete="current-password"></form><form><input id="otp" name="otp" autocomplete="one-time-code"></form></body>');
  child.document.close();
  vi.stubGlobal("window", child);
  vi.stubGlobal("document", child.document);
  for (const name of ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLFormElement", "HTMLTextAreaElement", "Element", "Node", "ShadowRoot", "Event", "InputEvent", "KeyboardEvent", "CustomEvent"]) vi.stubGlobal(name, (child as any)[name]);
  vi.stubGlobal("getComputedStyle", child.getComputedStyle.bind(child));
  // All fixture ids are simple ASCII; jsdom lacks the browser CSS namespace.
  vi.stubGlobal("CSS", { escape: (id: string) => id });
  let top = 40;
  for (const input of child.document.querySelectorAll("input")) {
    const y = top; top += 40;
    Object.defineProperty(input, "offsetWidth", { value: 200, configurable: true });
    Object.defineProperty(input, "offsetHeight", { value: 30, configurable: true });
    input.getBoundingClientRect = () => ({ width: 200, height: 30, top: y, bottom: y + 30, left: 20, right: 220, x: 20, y, toJSON() {} });
  }
  vi.stubGlobal("chrome", { runtime: { id: "synthetic-frame", onMessage: { addListener: (fn: typeof listener) => { listener = fn; } }, sendMessage: vi.fn(), lastError: null }, storage: { local: { get: async () => ({}) } } });
  setActiveLoginAnchor(null); setJustFilledFromOverlay(false);
  const { setupMessageListener } = await import("../../content-src/fill-handler");
  setupMessageListener();
});
afterEach(async () => { await new Promise(resolve => setTimeout(resolve, 60)); setActiveLoginAnchor(null); setJustFilledFromOverlay(false); vi.unstubAllGlobals(); });
const input = (id: string) => child.document.getElementById(id) as HTMLInputElement;

describe("common content listener in a real child document", () => {
  it("handles and verifies targeted login fills in the child instead of only top-frame", async () => {
    input("user").focus();
    const response = vi.fn();
    expect(listener({ type: "FILL_LOGIN_FRAME", username: "audit-user", password: "SYNTHETIC_FILL_VALUE", entryUrl: "https://example.com" }, {}, response)).toBe(true);
    await vi.waitFor(() => expect(response).toHaveBeenCalledOnce());
    expect(response.mock.calls[0][0].success).toBe(true);
    expect(input("user").value).toBe("audit-user");
    expect(input("password").value).toBe("SYNTHETIC_FILL_VALUE");
    expect(input("search").value).toBe("");
  });

  it("refuses a targeted login fill from an unrelated credential site", async () => {
    const response = vi.fn();
    expect(listener({ type: "FILL_LOGIN_FRAME", username: "audit-user", password: "SYNTHETIC_FILL_VALUE", entryUrl: "https://attacker.invalid" }, {}, response)).toBe(true);
    await vi.waitFor(() => expect(response).toHaveBeenCalledOnce());
    expect(response.mock.calls[0][0].success).toBe(false);
    expect(input("password").value).toBe("");
  });

  it("routes a synthetic TOTP only to a recognized visible code field", async () => {
    input("search").focus();
    const response = vi.fn();
    expect(listener({ type: "FILL_TOTP_FRAME", code: "000000" }, {}, response)).toBe(true);
    await vi.waitFor(() => expect(response).toHaveBeenCalledOnce());
    expect(response.mock.calls[0][0].success).toBe(true);
    expect(input("otp").value).toBe("000000");
    expect(input("search").value).toBe("");
    expect(input("password").value).toBe("");
  });
});
