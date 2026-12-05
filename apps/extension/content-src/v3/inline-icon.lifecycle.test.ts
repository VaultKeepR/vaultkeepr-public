import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setupDOM } from "../../tests/helpers/dom-mock";
import { installChromeMock } from "../../tests/helpers/chrome-mock";

let dom: ReturnType<typeof setupDOM>;

beforeEach(() => {
  vi.resetModules();
  dom = setupDOM("<html><body></body></html>", "https://example.com/login");
  installChromeMock();
});

afterEach(() => {
  vi.restoreAllMocks();
  dom.window.close();
});

function field(parent: HTMLElement | ShadowRoot = document.body) {
  const input = document.createElement("input");
  input.type = "password";
  input.name = "password";
  Object.defineProperty(input, "offsetWidth", { configurable: true, value: 220 });
  Object.defineProperty(input, "offsetHeight", { configurable: true, value: 32 });
  input.getBoundingClientRect = () => ({
    top: 120, left: 100, width: 220, height: 32, bottom: 152, right: 320,
    x: 100, y: 120, toJSON: () => ({})
  });
  parent.append(input);
  return input;
}

function icons() {
  return document.querySelector("[data-vk-isolated-host='1']")?.shadowRoot
    ?.querySelectorAll<HTMLButtonElement>("[data-vk-inline-icon]");
}

function flushFrames() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

it("follows a non-composed shadow scroll instead of waiting for a window resize", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const shadow = host.attachShadow({ mode: "open" });
  const scroller = document.createElement("div");
  scroller.style.overflow = "auto";
  shadow.append(scroller);
  const input = field(scroller);
  let top = 120;
  input.getBoundingClientRect = () => ({
    top, left: 100, width: 220, height: 32, bottom: top + 32, right: 320,
    x: 100, y: top, toJSON: () => ({})
  });
  const { initInlineIcons } = await import("./inline-icon");
  initInlineIcons();
  await flushFrames();
  const icon = icons()?.[0];
  expect(icon).toBeDefined();
  expect(icon!.style.top).toBe("125px");
  top = 60;
  scroller.dispatchEvent(new Event("scroll", { bubbles: false, composed: false }));
  await flushFrames();
  const afterShadowScroll = icon!.style.top;
  window.dispatchEvent(new Event("resize"));
  await flushFrames();
  expect(icon!.style.top).toBe("65px");
  expect(afterShadowScroll).toBe(icon!.style.top);
});

it.each([false, true])("visibility mutations restore the same field without a new focus (shadow=%s)", async (inShadow) => {
  const host = document.createElement("div");
  document.body.append(host);
  const parent = inShadow ? host.attachShadow({ mode: "open" }) : host;
  const input = field(parent);
  const { initInlineIcons } = await import("./inline-icon");
  initInlineIcons();
  await flushFrames();
  expect(icons()).toHaveLength(1);
  // jsdom caches computed styles inside shadow roots; hidden is a real DOM signal.
  if (inShadow) input.hidden = true;
  else input.style.display = "none";
  await flushFrames();
  expect(icons()).toHaveLength(0);
  expect(input.hasAttribute("data-vk-inline-icon-field")).toBe(false);
  if (inShadow) input.hidden = false;
  else input.style.display = "";
  await flushFrames();
  expect(icons()).toHaveLength(1);
});

it("restores exactly one icon when the same hidden field becomes visible again", async () => {
  const input = field();
  const { initInlineIcons } = await import("./inline-icon");
  initInlineIcons();
  await flushFrames();
  expect(icons()).toHaveLength(1);

  input.style.display = "none";
  window.dispatchEvent(new Event("resize"));
  await flushFrames();
  expect(icons()).toHaveLength(0);
  expect(input.hasAttribute("data-vk-inline-icon-field")).toBe(false);

  input.style.display = "";
  input.dispatchEvent(new FocusEvent("focusin", { bubbles: true, composed: true }));
  await flushFrames();
  expect(icons()).toHaveLength(1);
  expect(input.getAttribute("data-vk-inline-icon-field")).toBe("1");
  input.dispatchEvent(new FocusEvent("focusin", { bubbles: true, composed: true }));
  await flushFrames();
  expect(icons()).toHaveLength(1);
});
