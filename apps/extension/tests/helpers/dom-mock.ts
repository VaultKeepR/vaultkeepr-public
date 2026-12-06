





import { JSDOM } from "jsdom";





export function setupDOM(html = '<div id="root"></div>', url = "https://example.com") {
  const dom = new JSDOM(html, { url });
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.HTMLInputElement = dom.window.HTMLInputElement;
  globalThis.HTMLSelectElement = dom.window.HTMLSelectElement;
  globalThis.HTMLFormElement = dom.window.HTMLFormElement;
  globalThis.HTMLTextAreaElement = dom.window.HTMLTextAreaElement;
  globalThis.HTMLCollection = dom.window.HTMLCollection;
  globalThis.NodeList = dom.window.NodeList;
  globalThis.CSS = dom.window.CSS || globalThis.CSS || ({
    escape(value: string) {
      const text = String(value);
      return Array.from(text).map((char, index) => {
        const code = char.codePointAt(0)!;
        if (code === 0) return "\ufffd";
        if (code < 32 || code === 127 ||
            (index === 0 && /[0-9]/.test(char)) ||
            (index === 1 && text[0] === "-" && /[0-9]/.test(char))) return `\\${code.toString(16)} `;
        if (index === 0 && char === "-" && text.length === 1) return "\\-";
        return code >= 128 || /[a-z0-9_-]/i.test(char) ? char : `\\${char}`;
      }).join("");
    }
  } as typeof CSS);
  globalThis.DOMParser = dom.window.DOMParser;
  globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
  globalThis.Node = dom.window.Node;
  globalThis.Element = dom.window.Element;
  globalThis.ShadowRoot = dom.window.ShadowRoot;
  globalThis.URL = dom.window.URL;
  // The document above lives in this JSDOM realm, and jsdom only accepts an
  // AbortSignal from its own realm: `document.addEventListener(..., { signal })`
  // throws "not of type 'AbortSignal'" otherwise. Vitest's jsdom environment
  // hands the global AbortController to Node's, which is the wrong realm for a
  // window created here, so pin both to the document's own realm.
  globalThis.AbortController = dom.window.AbortController;
  globalThis.AbortSignal = dom.window.AbortSignal;


  if (!(globalThis as any).chrome) {
    (globalThis as any).chrome = {
      runtime: { id: "test", sendMessage: vi.fn(), lastError: null },
      storage: { local: { get: vi.fn(async () => ({})) } }
    };
  }

  return dom;
}




export function makeInput(
attrs: Record<string, string> = {},
parent?: HTMLElement)
: HTMLInputElement {
  const el = document.createElement("input");
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "type") el.type = v;else
    el.setAttribute(k, v);
  }
  if (parent) parent.appendChild(el);else
  document.body.appendChild(el);


  const style = el.getAttribute("style") || "";
  const isHidden = /display\s*:\s*none/i.test(style) || /visibility\s*:\s*hidden/i.test(style);
  if (!isHidden) {
    const isZeroSize = /width\s*:\s*0/i.test(style) && /height\s*:\s*0/i.test(style);
    const w = isZeroSize ? 0 : 100;
    const h = isZeroSize ? 0 : 20;
    Object.defineProperty(el, "offsetWidth", { configurable: true, value: w });
    Object.defineProperty(el, "offsetHeight", { configurable: true, value: h });
    Object.defineProperty(el, "getBoundingClientRect", {
      configurable: true,
      value: (): DOMRect => ({
        width: w, height: h, top: 0, left: 0, right: w, bottom: h, x: 0, y: 0, toJSON: () => {}
      })
    });
  }

  return el;
}




export function makeForm(html = ""): HTMLFormElement {
  const form = document.createElement("form");
  if (html) form.innerHTML = html;
  document.body.appendChild(form);
  return form;
}




export function makeShadowHost(lightDom = "", shadowHtml = ""): HTMLElement {
  const host = document.createElement("div");
  if (lightDom) host.innerHTML = lightDom;
  document.body.appendChild(host);

  if (shadowHtml) {
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = shadowHtml;
  }

  return host;
}