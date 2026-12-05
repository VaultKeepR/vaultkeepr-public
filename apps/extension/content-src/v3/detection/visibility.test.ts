









import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  isRTL,
  invalidateRTLCache,
  isEditorFrame,
  isIgnorableFrame,
  isNullOriginFrame,
  isSandboxedFrame,
  isAnalyticsFrame,
  checkElementVisibility } from
"./visibility";

describe("isRTL", () => {
  beforeEach(() => {
    invalidateRTLCache();
    document.documentElement.removeAttribute("dir");
  });

  it("returns false on a default LTR page", () => {
    expect(isRTL()).toBe(false);
  });

  it("returns true when <html dir='rtl'>", () => {
    document.documentElement.setAttribute("dir", "rtl");
    invalidateRTLCache();
    expect(isRTL()).toBe(true);
  });

  it("caches the result and invalidates on dir change", () => {
    document.documentElement.setAttribute("dir", "rtl");
    invalidateRTLCache();
    expect(isRTL()).toBe(true);



    document.documentElement.setAttribute("dir", "ltr");
    invalidateRTLCache();
    expect(isRTL()).toBe(false);
  });
});

describe("isEditorFrame", () => {
  beforeEach(() => {
    document.body.innerHTML = "";


    try {
      Object.defineProperty(document, "designMode", {
        configurable: true,
        get: () => "off"
      });
    } catch {

    }
  });

  it("returns false on a normal page", () => {
    expect(isEditorFrame()).toBe(false);
  });

  it("returns true when document.designMode === 'on'", () => {
    Object.defineProperty(document, "designMode", {
      configurable: true,
      get: () => "on"
    });
    expect(isEditorFrame()).toBe(true);
  });

  it("returns true when body.isContentEditable", () => {
    document.body.innerHTML = "<div></div>";
    Object.defineProperty(document.body, "isContentEditable", {
      configurable: true,
      get: () => true
    });
    expect(isEditorFrame()).toBe(true);
  });

  it("returns true when a known editor class is present", () => {
    document.body.innerHTML = '<div class="ProseMirror"></div>';
    expect(isEditorFrame()).toBe(true);
  });

  it("returns true for tinymce/ckeditor/monaco classes", () => {
    for (const cls of ["tox-tinymce", "ck-editor", "monaco-editor", "ql-editor", "wysiwyg"]) {
      document.body.innerHTML = `<div class="${cls}"></div>`;
      expect(isEditorFrame()).toBe(true);
    }
  });
});

describe("isIgnorableFrame", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("returns true on an editor frame", () => {
    Object.defineProperty(document, "designMode", {
      configurable: true,
      get: () => "on"
    });
    expect(isIgnorableFrame()).toBe(true);
  });

  it("returns true in a null-origin frame (about:blank)", () => {




    expect(isIgnorableFrame()).toBe(true);
  });

  it("returns true in an analytics/tracking frame (9B)", () => {
    const orig = (globalThis as {location?: unknown;}).location;
    (globalThis as {location?: unknown;}).location = {
      hostname: "www.googletagmanager.com",
      origin: "https://www.googletagmanager.com",
      protocol: "https:"
    };
    try {
      expect(isIgnorableFrame()).toBe(true);
    } finally {
      (globalThis as {location?: unknown;}).location = orig;
    }
  });
});

describe("isAnalyticsFrame", () => {
  it("returns false on a normal page", () => {
    const orig = (globalThis as {location?: unknown;}).location;
    (globalThis as {location?: unknown;}).location = {
      hostname: "example.com",
      origin: "https://example.com",
      protocol: "https:"
    };
    try {
      expect(isAnalyticsFrame()).toBe(false);
    } finally {
      (globalThis as {location?: unknown;}).location = orig;
    }
  });

  it("returns true for known analytics hosts", () => {
    const orig = (globalThis as {location?: unknown;}).location;
    try {
      for (const host of [
      "googletagmanager.com",
      "www.googletagmanager.com",
      "doubleclick.net",
      "hotjar.com",
      "mixpanel.com",
      "clarity.ms",
      "criteo.com",
      "hcaptcha.com"])
      {
        (globalThis as {location?: unknown;}).location = {
          hostname: host,
          origin: `https://${host}`,
          protocol: "https:"
        };
        expect(isAnalyticsFrame()).toBe(true);
      }
    } finally {
      (globalThis as {location?: unknown;}).location = orig;
    }
  });

  it("returns false for a subdomain of a non-analytics host", () => {
    const orig = (globalThis as {location?: unknown;}).location;
    (globalThis as {location?: unknown;}).location = {
      hostname: "app.example.com",
      origin: "https://app.example.com",
      protocol: "https:"
    };
    try {
      expect(isAnalyticsFrame()).toBe(false);
    } finally {
      (globalThis as {location?: unknown;}).location = orig;
    }
  });
});

describe("isNullOriginFrame", () => {
  it("returns false on a normal http(s) page", () => {
    expect(isNullOriginFrame()).toBe(false);
  });

  it("returns true when location.origin is 'null'", () => {


    const orig = (globalThis as {location?: unknown;}).location;
    (globalThis as {location?: unknown;}).location = { origin: "null", protocol: "https:" };
    try {
      expect(isNullOriginFrame()).toBe(true);
    } finally {
      (globalThis as {location?: unknown;}).location = orig;
    }
  });

  it("returns true when location.protocol is 'about:'", () => {
    const orig = (globalThis as {location?: unknown;}).location;
    (globalThis as {location?: unknown;}).location = { origin: "", protocol: "about:" };
    try {
      expect(isNullOriginFrame()).toBe(true);
    } finally {
      (globalThis as {location?: unknown;}).location = orig;
    }
  });
});

describe("isSandboxedFrame", () => {
  let _origDescriptor: PropertyDescriptor | undefined;
  beforeEach(() => {
    _origDescriptor = Object.getOwnPropertyDescriptor(window, "parent");
  });
  afterEach(() => {



    if (_origDescriptor) {
      try {
        delete (window as unknown as Record<string, unknown>).parent;
      } catch {

      }
      try {
        Object.defineProperty(window, "parent", _origDescriptor);
      } catch {





      }
    }
  });

  it("returns false on a normal page (parent.document is reachable)", () => {
    expect(isSandboxedFrame()).toBe(false);
  });

  it("returns true when window.parent.document throws", () => {
    Object.defineProperty(window, "parent", {
      configurable: true,
      get: () => {
        return {
          get document() {
            throw new Error("cross-origin");
          }
        };
      }
    });
    expect(isSandboxedFrame()).toBe(true);
  });
});

describe("checkElementVisibility", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });





  function withRect(
  el: HTMLElement,
  rect: {top: number;left: number;right: number;bottom: number;width: number;height: number;})
  : void {
    Object.defineProperty(el, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ ...rect, x: rect.left, y: rect.top, toJSON: () => rect })
    });
  }

  it("returns visible for a normal in-DOM element", () => {
    const el = document.createElement("div");
    withRect(el, { top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30 });
    document.body.appendChild(el);
    expect(checkElementVisibility(el)).toEqual({ visible: true });
  });

  it("returns detached for a null element", () => {
    expect(checkElementVisibility(null)).toEqual({
      visible: false,
      reason: "detached"
    });
  });

  it("returns detached for a non-connected element", () => {
    const el = document.createElement("div");

    expect(checkElementVisibility(el)).toEqual({
      visible: false,
      reason: "detached"
    });
  });

  it("returns zero-size for a 0x0 element", () => {
    const el = document.createElement("div");
    withRect(el, { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 });
    document.body.appendChild(el);
    expect(checkElementVisibility(el).visible).toBe(false);
    expect(checkElementVisibility(el).reason).toBe("zero-size");
  });

  it("returns display-none for a display:none element", () => {
    const el = document.createElement("div");
    el.style.display = "none";
    withRect(el, { top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30 });
    document.body.appendChild(el);
    expect(checkElementVisibility(el).visible).toBe(false);
    expect(checkElementVisibility(el).reason).toBe("display-none");
  });
});

describe("checkElementVisibility — P2-1 extended checks", () => {

  function withRect(
  el: HTMLElement,
  rect: {top: number;left: number;right: number;bottom: number;width: number;height: number;})
  : void {
    Object.defineProperty(el, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ ...rect, x: rect.left, y: rect.top, toJSON: () => rect })
    });
  }

  it("detects content-visibility:hidden", () => {
    const el = document.createElement("div");
    withRect(el, { top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30 });
    document.body.appendChild(el);

    Object.defineProperty(el.style, "contentVisibility", { value: "hidden", writable: true });

    const orig = window.getComputedStyle;
    window.getComputedStyle = () =>
    ({
      display: "block",
      visibility: "visible",
      opacity: "1",
      contentVisibility: "hidden"
    }) as unknown as CSSStyleDeclaration;
    try {
      expect(checkElementVisibility(el).visible).toBe(false);
    } finally {
      window.getComputedStyle = orig;
    }
  });

  it("detects aria-hidden=true", () => {
    const el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    withRect(el, { top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30 });
    document.body.appendChild(el);
    expect(checkElementVisibility(el).visible).toBe(false);
  });

  it("detects hidden attribute", () => {
    const el = document.createElement("div");
    el.setAttribute("hidden", "");
    withRect(el, { top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30 });
    document.body.appendChild(el);
    expect(checkElementVisibility(el).visible).toBe(false);
  });

  it("detects inert attribute", () => {
    const el = document.createElement("div");
    el.setAttribute("inert", "");
    withRect(el, { top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30 });
    document.body.appendChild(el);
    expect(checkElementVisibility(el).visible).toBe(false);
  });

  it("detects closed <details> ancestor", () => {
    const details = document.createElement("details");
    const el = document.createElement("input");
    details.appendChild(el);
    withRect(el, { top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30 });
    document.body.appendChild(details);

    expect(checkElementVisibility(el).visible).toBe(false);
  });

  it("detects scale(0) transform", () => {
    const el = document.createElement("div");
    el.style.transform = "scale(0)";
    withRect(el, { top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30 });
    document.body.appendChild(el);
    expect(checkElementVisibility(el).visible).toBe(false);
  });
});