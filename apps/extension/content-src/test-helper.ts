




import { JSDOM } from "jsdom";





export function setupDOM(html: string = `<div id="root"></div>`) {
  const dom = new JSDOM(html, { url: "https://example.com" });
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.HTMLInputElement = dom.window.HTMLInputElement;
  globalThis.HTMLSelectElement = dom.window.HTMLSelectElement;
  globalThis.HTMLFormElement = dom.window.HTMLFormElement;
  globalThis.HTMLCollection = dom.window.HTMLCollection;
  globalThis.NodeList = dom.window.NodeList;
  globalThis.CSS = dom.window.CSS;
  globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);


  (globalThis.window as unknown as {__jsdom: typeof dom;}).__jsdom = dom;

  globalThis.chrome = {
    runtime: { id: "test" },
    storage: { local: { get() {} } }
  } as any;
}












export function makeInput(
attrs: Record<string, string | number>,
parent?: HTMLElement)
: HTMLInputElement {
  const el = document.createElement("input");
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "type") el.type = String(v);else
    el.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(el);else
  document.body.appendChild(el);



  const style = el.getAttribute("style") || "";
  const isHidden = /display\s*:\s*none/i.test(style) ||
  /visibility\s*:\s*hidden/i.test(style);

  if (!isHidden) {
    const isZeroSize =
    /width\s*:\s*0/i.test(style) && /height\s*:\s*0/i.test(style);
    const w = isZeroSize ? 0 : 100;
    const h = isZeroSize ? 0 : 20;
    Object.defineProperty(el, "offsetWidth", {
      configurable: true,
      value: w
    });
    Object.defineProperty(el, "offsetHeight", {
      configurable: true,
      value: h
    });
    Object.defineProperty(el, "getBoundingClientRect", {
      configurable: true,
      value: (): DOMRect =>
      ({
        width: w,
        height: h,
        top: 0,
        left: 0,
        right: w,
        bottom: h,
        x: 0,
        y: 0,
        toJSON: () => {}
      }) as DOMRect
    });
  }

  return el;
}