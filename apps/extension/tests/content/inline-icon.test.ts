import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM, makeInput, makeForm } from "../helpers/dom-mock";
import { installChromeMock } from "../helpers/chrome-mock";

const onLoginFieldInteraction = vi.fn();

vi.mock("../../content-src/overlays-v2/shims/legacy", () => ({
  onLoginFieldInteraction: (...a: unknown[]) => onLoginFieldInteraction(...a),
  showOverlay: (...a: unknown[]) => onLoginFieldInteraction(...a)
}));

beforeEach(() => {
  setupDOM(`<html><body></body></html>`, "https://example.com/login");
  installChromeMock();
  onLoginFieldInteraction.mockClear();
  vi.resetModules();
});

async function init() {
  const { initInlineIcons } = await import("../../content-src/v3/inline-icon");
  initInlineIcons();
}

function icons(): NodeListOf<Element> {
  const host = document.querySelector("[data-vk-isolated-host='1']");
  const shadow = (host as any)?.shadowRoot;
  return shadow
    ? shadow.querySelectorAll("[data-vk-inline-icon]")
    : (document.querySelectorAll("[data-vk-inline-icon]") as NodeListOf<Element>);
}
function iconCount(): number {
  return icons().length;
}

describe("inline field icons", () => {
  it("creates one icon per username/password field, none on search fields", { timeout: 20000 }, async () => {
    const form = makeForm();
    const user = makeInput({ name: "user", type: "text" }, form);
    const pass = makeInput({ name: "pass", type: "password" }, form);
    const search = makeInput({ name: "q", type: "text", placeholder: "Search" }, form);
    void user; void pass; void search;

    await init();
    // scan is rAF-scheduled: flush
    await new Promise((r) => setTimeout(r, 50));

    expect(iconCount()).toBe(2);
  });

  it("hidden fields get no icon", { timeout: 20000 }, async () => {
    const form = makeForm();
    makeInput({ type: "text", style: "display:none" }, form);
    makeInput({ type: "password", style: "display:none" }, form);

    await init();
    await new Promise((r) => setTimeout(r, 50));

    expect(iconCount()).toBe(0);
  });

  it("clicking the icon opens the credential picker anchored to the field", { timeout: 20000 }, async () => {
    const form = makeForm();
    const pass = makeInput({ name: "pass", type: "password" }, form);
    void form;

    await init();
    await new Promise((r) => setTimeout(r, 50));

    const iconEls = icons() as unknown as NodeListOf<HTMLButtonElement>;
    expect(iconEls.length).toBe(1); // password-only fixture -> 1 icon
    (iconEls[0] as HTMLButtonElement).click();

    expect(onLoginFieldInteraction).toHaveBeenCalled();
    const args = onLoginFieldInteraction.mock.calls[0];
    expect(args[3]).toBe(pass); // anchor = the field
    expect(args[4]).toBe(true);  // bypassJustClosed
  });

  it("marks the field so it never gets a second icon", { timeout: 20000 }, async () => {
    const form = makeForm();
    makeInput({ name: "pass", type: "password" }, form);
    void form;

    await init();
    await new Promise((r) => setTimeout(r, 50));
    const before = iconCount();

    const { initInlineIcons } = await import("../../content-src/v3/inline-icon");
    initInlineIcons();
    await new Promise((r) => setTimeout(r, 50));

    expect(iconCount()).toBe(before);
  });
});