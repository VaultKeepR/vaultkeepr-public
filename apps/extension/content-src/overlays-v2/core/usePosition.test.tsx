





















import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { usePosition } from "./usePosition";

function makeAnchor(opts: {top: number;bottom: number;left: number;width: number;}) {
  const el = document.createElement("input");
  el.type = "text";


  el.getBoundingClientRect = () =>
  ({
    top: opts.top,
    bottom: opts.bottom,
    left: opts.left,
    right: opts.left + opts.width,
    width: opts.width,
    height: opts.bottom - opts.top,
    x: opts.left,
    y: opts.top,
    toJSON: () => ({})
  }) as DOMRect;
  document.body.appendChild(el);
  return el;
}

function makeThrowingAnchor() {



  const el = document.createElement("input");
  el.type = "text";
  el.getBoundingClientRect = () => {
    throw new Error("SecurityError: Blocked a frame with origin X from accessing a cross-origin frame.");
  };
  document.body.appendChild(el);
  return el;
}

function setViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width, writable: true });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height, writable: true });
}

describe("usePosition — initial render (no top-right flash)", () => {
  it("computes the rect synchronously on the first render (below the anchor)", () => {
    const anchor = makeAnchor({ top: 100, bottom: 130, left: 200, width: 240 });
    const { result } = renderHook(() => usePosition(anchor, { align: "below" }));

    const style = result.current.style;



    expect(style.right).toBeUndefined();
    expect(style.top).toBe(130 + 8);



    expect(style.left).toBe(200);
    expect(result.current.rect).not.toBeNull();
    expect(result.current.rect?.placement).toBe("below");
    expect(result.current.rect?.hAlign).toBe("start");
    expect(result.current.rect?.rtl).toBe(false);
  });

  it("pins the overlay to the top-right edge when no anchor is provided", () => {






    const { result } = renderHook(() => usePosition(null, { align: "below" }));
    const style = result.current.style;
    expect(style.top).toBe(16);
    expect(style.right).toBe(16);
    expect(style.left).toBeUndefined();
    expect(style.transform).toBeUndefined();
    expect(result.current.rect).toBeNull();
  });

  it("honors fallbackEdgeOffset for custom floater stacking", () => {



    const { result } = renderHook(() =>
    usePosition(null, { align: "below" }, null, { fallbackEdgeOffset: 96 })
    );
    const style = result.current.style;
    expect(style.top).toBe(96);
    expect(style.right).toBe(16);
  });

  it("respects align='above' on the initial render", () => {
    const anchor = makeAnchor({ top: 200, bottom: 230, left: 50, width: 200 });
    const { result } = renderHook(() =>
    usePosition(anchor, { align: "above" }, { width: 200, height: 80 })
    );
    const style = result.current.style;
    expect(style.right).toBeUndefined();
    expect(style.top).toBe(200 - 80 - 8);
    expect(result.current.rect?.placement).toBe("above");
  });

  it("respects align='top' on the initial render (fixed top with offset)", () => {
    const anchor = makeAnchor({ top: 100, bottom: 130, left: 50, width: 200 });
    const { result } = renderHook(() => usePosition(anchor, { align: "top", topOffset: 42 }));
    const style = result.current.style;
    expect(style.right).toBeUndefined();
    expect(style.top).toBe(42);
    expect(result.current.rect?.placement).toBe("top");
  });
});

describe("usePosition — RTL", () => {
  beforeEach(() => {
    setViewport(1280, 800);
    document.documentElement.dir = "rtl";
  });
  afterEach(() => {
    document.documentElement.dir = "";
  });

  it("uses `right` (not `left`) for the LTR/RTL mirror in the style output", () => {
    const anchor = makeAnchor({ top: 100, bottom: 130, left: 200, width: 240 });
    const { result } = renderHook(() => usePosition(anchor, { align: "below" }));
    const style = result.current.style;


    expect(style.left).toBeUndefined();
    expect(typeof style.right).toBe("number");

    expect(result.current.rect?.rtl).toBe(true);
    expect(result.current.rect?.hAlign).toBe("start");
  });

  it("aligns the start-aligned position to the anchor's right edge (CSS left = right - width)", () => {






    const anchor = makeAnchor({ top: 100, bottom: 130, left: 200, width: 240 });
    const { result } = renderHook(() => usePosition(anchor, { align: "below" }));

    expect(styleRight(result.current.style)).toBe(840);
  });

  it("falls back to `left: 16` for the no-anchor path in RTL", () => {
    const { result } = renderHook(() => usePosition(null, { align: "below" }));
    const style = result.current.style;


    expect(style.left).toBe(16);
    expect(style.right).toBeUndefined();
    expect(result.current.rect).toBeNull();
  });

  it("detects RTL via computed `direction: rtl` (no `dir` attribute)", () => {


    document.documentElement.dir = "";
    const styleEl = document.createElement("style");
    styleEl.textContent = "html { direction: rtl; }";
    document.head.appendChild(styleEl);
    const anchor = makeAnchor({ top: 100, bottom: 130, left: 200, width: 240 });
    const { result } = renderHook(() => usePosition(anchor, { align: "below" }));
    expect(result.current.rect?.rtl).toBe(true);
    expect(result.current.style.left).toBeUndefined();
    styleEl.remove();
  });
});

describe("usePosition — horizontal flip", () => {
  beforeEach(() => {
    setViewport(800, 600);
  });
  afterEach(() => {
    document.documentElement.dir = "";
  });

  it("flips to the LEFT of the anchor when there's no room on the right in LTR", () => {




    const anchor = makeAnchor({ top: 100, bottom: 130, left: 620, width: 180 });
    const { result } = renderHook(() => usePosition(anchor, { align: "below" }));
    const style = result.current.style;
    expect(style.left).toBeUndefined();




    expect(result.current.rect?.hAlign).toBe("end");
    expect(typeof style.right).toBe("number");
  });

  it("flips to the RIGHT of the anchor when there's no room on the left in RTL", () => {
    document.documentElement.dir = "rtl";
    setViewport(700, 600);











    const anchor = makeAnchor({ top: 100, bottom: 130, left: 10, width: 20 });
    const { result } = renderHook(() => usePosition(anchor, { align: "below" }));

    expect(result.current.style.left).toBe(10);
    expect(result.current.style.right).toBeUndefined();
    expect(result.current.rect?.hAlign).toBe("end");
  });

  it("does NOT flip when the start-aligned position already fits", () => {


    const anchor = makeAnchor({ top: 100, bottom: 130, left: 200, width: 240 });
    const { result } = renderHook(() => usePosition(anchor, { align: "below" }));
    expect(result.current.rect?.hAlign).toBe("start");
    expect(result.current.style.left).toBe(200);
  });
});

describe("usePosition — cross-origin anchor (B-03)", () => {
  beforeEach(() => {
    setViewport(1280, 800);
  });

  it("does not crash when getBoundingClientRect throws", () => {
    const anchor = makeThrowingAnchor();
    expect(() => {
      renderHook(() => usePosition(anchor, { align: "below" }));
    }).not.toThrow();
  });

  it("returns null rect and falls back to the no-anchor style", () => {
    const anchor = makeThrowingAnchor();
    const { result } = renderHook(() => usePosition(anchor, { align: "below" }));

    expect(result.current.rect).toBeNull();
    expect(result.current.style.position).toBe("fixed");
    expect(result.current.style.top).toBe(16);
    expect(result.current.style.right).toBe(16);
  });
});













describe("usePosition — precomputedRect (cross-origin iframe login)", () => {
  beforeEach(() => {
    setViewport(1280, 800);
  });

  it("translates the precomputed rect to top-frame coords using the anchor's rect", () => {







    const iframeAnchor = makeAnchor({
      top: 100,
      bottom: 600,
      left: 200,
      width: 600
    });
    const precomputedRect = { top: 220, left: 180, width: 240, height: 40 };

    const { result } = renderHook(() =>
    usePosition(iframeAnchor, {
      align: "below",
      precomputedRect
    })
    );

    expect(result.current.style.top).toBe(368);
    expect(result.current.style.left).toBe(380);
    expect(result.current.rect?.placement).toBe("below");
  });

  it("honors the precomputedRect even when the anchor is full-width", () => {




    const fullWidthIframe = makeAnchor({
      top: 0,
      bottom: 800,
      left: 0,
      width: 1280
    });


    const precomputedRect = { top: 460, left: 660, width: 240, height: 40 };

    const { result } = renderHook(() =>
    usePosition(fullWidthIframe, {
      align: "below",
      precomputedRect
    })
    );

    expect(result.current.style.top).toBe(508);

    expect(result.current.style.left).toBe(660);
  });

  it("falls back to anchor-relative positioning when precomputedRect is omitted", () => {



    const iframeAnchor = makeAnchor({
      top: 100,
      bottom: 600,
      left: 200,
      width: 600
    });

    const { result } = renderHook(() =>
    usePosition(iframeAnchor, { align: "below" })
    );

    expect(result.current.style.top).toBe(600 + 8);
    expect(result.current.style.left).toBe(200);
  });

  it("uses the precomputed rect's dimensions (not the anchor's) for the field", () => {




    const narrowIframe = makeAnchor({
      top: 100,
      bottom: 600,
      left: 200,
      width: 50
    });
    const wideField = { top: 200, left: 100, width: 400, height: 30 };

    const { result } = renderHook(() =>
    usePosition(narrowIframe, {
      align: "below",
      precomputedRect: wideField
    })
    );



    expect(result.current.rect?.width).toBe(400);


    expect(result.current.style.top).toBe(338);

    expect(result.current.style.left).toBe(300);
  });

  it("clamps the field-aligned position to the viewport", () => {




    const iframeAnchor = makeAnchor({
      top: 0,
      bottom: 800,
      left: 0,
      width: 1280
    });
    const farField = { top: 720, left: 1100, width: 240, height: 40 };

    const { result } = renderHook(() =>
    usePosition(iframeAnchor, {
      align: "below",
      precomputedRect: farField
    })
    );


    expect(result.current.style.top).toBe(768);

    expect(result.current.style.left).toBeUndefined();


    expect(result.current.style.right).toBe(8);
  });
});


it("repositions through deep nested shadow roots on non-composed ancestor scroll", () => {
  setViewport(1280, 800);
  const host = document.createElement("div");
  document.body.append(host);
  const shadow = host.attachShadow({ mode: "open" });
  const scroller = document.createElement("div");
  scroller.style.overflowY = "auto";
  shadow.append(scroller);
  let parent = scroller;
  for (let i = 0; i < 10; i++) {
    const child = document.createElement("div");
    parent.append(child);
    parent = child;
  }
  const innerHost = document.createElement("div");
  parent.append(innerHost);
  const innerRoot = innerHost.attachShadow({ mode: "open" });
  const anchor = makeAnchor({ top: 100, bottom: 132, left: 100, width: 220 });
  innerRoot.append(anchor);
  let top = 100;
  anchor.getBoundingClientRect = () => ({
    top, bottom: top + 32, left: 100, right: 320, width: 220, height: 32,
    x: 100, y: top, toJSON: () => ({})
  });
  expect(anchor.isConnected).toBe(true);
  const { result, unmount } = renderHook(() => usePosition(anchor));
  expect(result.current.style.top).toBe(140);
  act(() => {
    top = 60;
    scroller.dispatchEvent(new Event("scroll", { bubbles: false, composed: false }));
  });
  const afterShadowScroll = result.current.style.top;
  act(() => window.dispatchEvent(new Event("resize")));
  expect(result.current.style.top).toBe(100);
  expect(afterShadowScroll).toBe(100);
  unmount();
  host.remove();
});

it("does not measure or display an explicitly detached anchor as a corner fallback", () => {
  const anchor = makeAnchor({ top: 100, bottom: 130, left: 200, width: 240 });
  const { result } = renderHook(() => usePosition(anchor));
  expect(result.current.rect).not.toBeNull();
  act(() => {
    anchor.remove();
    window.dispatchEvent(new Event("scroll"));
  });
  expect(result.current.rect).toBeNull();
  expect(result.current.style.visibility).toBe("hidden");
});

function styleRight(style: React.CSSProperties): number {
  const v = style.right;
  return typeof v === "number" ? v : Number(v);
}