import { describe, expect, it, vi } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

describe("fill events cross the Firefox compartment boundary", () => {
  it("dispatches input/change events created in the page world when wrappedJSObject exists", async () => {
    setupDOM('<body><form><input id="user" autocomplete="username"><input id="pw" type="password" autocomplete="current-password"></form></body>', "https://example.com/login");
    const user = document.getElementById("user") as HTMLInputElement;
    const pw = document.getElementById("pw") as HTMLInputElement;
    for (const el of [user, pw]) {
      Object.defineProperty(el, "offsetWidth", { configurable: true, value: 200 });
      Object.defineProperty(el, "offsetHeight", { configurable: true, value: 30 });
      el.getBoundingClientRect = () => ({ width: 200, height: 30, top: 40, bottom: 70, left: 20, right: 220, x: 20, y: 40, toJSON() {} } as DOMRect);
    }

    class PageEvent extends Event {
      readonly __pageWorld = true;
    }
    class PageInputEvent extends Event {
      readonly __pageWorld = true;
      inputType: string;
      data: string | null;
      constructor(type: string, init: InputEventInit = {}) {
        super(type, init);
        this.inputType = init.inputType ?? "";
        this.data = init.data ?? null;
      }
    }
    (window as unknown as { wrappedJSObject: unknown }).wrappedJSObject = {
      Event: PageEvent,
      InputEvent: PageInputEvent,
    };
    const seen: Event[] = [];
    for (const el of [user, pw]) {
      el.addEventListener("input", e => seen.push(e));
      el.addEventListener("change", e => seen.push(e));
    }
    (globalThis as Record<string, unknown>).cloneInto = (value: unknown) => value;

    const { fillForm } = await import("../../content-src/fill-handler");
    await fillForm({ username: "audit-user", password: "SYNTHETIC_FILL", entryUrl: "https://example.com/login", anchor: user });

    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(e => (e as Event & { __pageWorld?: boolean }).__pageWorld === true),
      "every fill input/change event must be constructed in the page world").toBe(true);

    delete (window as unknown as { wrappedJSObject?: unknown }).wrappedJSObject;
    delete (globalThis as Record<string, unknown>).cloneInto;
  });
});
