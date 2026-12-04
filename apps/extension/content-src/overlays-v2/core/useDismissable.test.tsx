








import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import type { RefObject } from "react";
import { useRef, forwardRef, useImperativeHandle, createElement } from "react";
import { useDismissable } from "./useDismissable";
import { setupDOM } from "../../../tests/helpers/dom-mock";

interface HostHandle {
  rootEl: HTMLElement | null;
}

const Host = forwardRef<HostHandle, {enabled: boolean;anchor?: HTMLElement | null;inactivityMs?: number;onClose: () => void;noCloseOnTyping?: boolean;noCloseOnScroll?: boolean;noCloseOnOutsideClick?: boolean;noCloseOnFocusOut?: boolean;noAutoClose?: boolean;}>(
  function Host(props, ref) {
    const localRef = useRef<HTMLDivElement | null>(null);
    useImperativeHandle(ref, () => ({ rootEl: localRef.current }), []);
    useDismissable({
      enabled: props.enabled,
      anchor: props.anchor ?? null,
      overlayRef: localRef as RefObject<HTMLDivElement | null>,
      onClose: props.onClose,
      inactivityMs: props.inactivityMs,
      noCloseOnTyping: props.noCloseOnTyping,
      noCloseOnScroll: props.noCloseOnScroll,
      noCloseOnOutsideClick: props.noCloseOnOutsideClick,
      noCloseOnFocusOut: props.noCloseOnFocusOut,
      noAutoClose: props.noAutoClose
    });
    return createElement("div", { ref: localRef, "data-testid": "host" }, "host content");
  }
);

describe("useDismissable", () => {
  beforeEach(() => {
    setupDOM();
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("does nothing when disabled", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const { rerender } = render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: false, onClose }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(onClose).not.toHaveBeenCalled();
    rerender(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: false, onClose }));
  });

  it("auto-closes after the inactivity timeout", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, inactivityMs: 8000 }));
    act(() => {
      vi.advanceTimersByTime(7999);
    });
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not auto-close when noAutoClose is set", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, noAutoClose: true }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on Escape (capture phase)", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose }));
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on outside mousedown (target outside the overlay AND the anchor)", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const anchor = document.createElement("input");
    document.body.appendChild(anchor);
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, anchor }));
    const outside = document.createElement("div");
    document.body.appendChild(outside);
    act(() => {
      outside.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    anchor.remove();
    outside.remove();
  });

  it("does NOT close on mousedown inside the overlay", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const { container } = render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose }));
    const host = container.querySelector("[data-testid=host]")!;
    act(() => {
      host.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(["pointerdown", "mousedown", "focusin", "wheel"])(
    "does not dismiss own shadow UI on %s across a content-script Node realm",
    (type) => {
      const iframe = document.createElement("iframe");
      const isolatedHost = document.createElement("div");
      document.body.append(iframe, isolatedHost);
      const shadow = isolatedHost.attachShadow({ mode: "open" });
      const mount = document.createElement("div");
      shadow.append(mount);
      const onClose = vi.fn();
      const { container } = render(createElement(Host, { enabled: true, onClose }), { container: mount });
      const overlay = container.querySelector("[data-testid=host]")!;
      const search = document.createElement("input");
      overlay.append(search);
      const pageNode = globalThis.Node;
      globalThis.Node = (iframe.contentWindow as unknown as { Node: typeof Node }).Node;
      try {
        // Firefox's isolated compartment has another Node constructor. Keep
        // the actual DOM event/path/containment; only reproduce that realm seam.
        expect(search instanceof Node).toBe(false);
        expect(overlay.contains(search)).toBe(true);
        act(() => search.dispatchEvent(new window.Event(type, { bubbles: true, composed: true })));
        expect(onClose).not.toHaveBeenCalled();
        const outside = document.createElement("div");
        document.body.append(outside);
        act(() => outside.dispatchEvent(new window.Event(type, { bubbles: true, composed: true })));
        expect(onClose).toHaveBeenCalledTimes(1);
        outside.remove();
      } finally {
        globalThis.Node = pageNode;
        iframe.remove();
        isolatedHost.remove();
      }
    }
  );

  it("does NOT close on mousedown inside the anchor", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const anchor = document.createElement("input");
    document.body.appendChild(anchor);
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, anchor }));
    act(() => {
      anchor.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
    anchor.remove();
  });

  it("does NOT close on mousedown on the inline trigger button", () => {



    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const trigger = document.createElement("button");
    trigger.className = "vk-inline-trigger";
    document.body.appendChild(trigger);
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose }));
    act(() => {
      trigger.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
    trigger.remove();
  });

  it("closes on window scroll", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose }));
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });


    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on wheel event (mouse-wheel / trackpad scroll)", () => {






    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose }));
    const target = document.createElement("div");
    document.body.appendChild(target);
    act(() => {
      target.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 100 }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    target.remove();
  });

  it("does NOT close on wheel event inside the overlay (e.g. scrolling a long credential list)", () => {



    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const { container } = render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose }));
    const host = container.querySelector("[data-testid=host]")!;
    act(() => {
      host.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 100 }));
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("does NOT close on wheel event over the anchor (user scrolls INSIDE the focused input)", () => {



    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const anchor = document.createElement("textarea");
    document.body.appendChild(anchor);
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, anchor }));
    act(() => {
      anchor.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 100 }));
    });
    expect(onClose).not.toHaveBeenCalled();
    anchor.remove();
  });

  it("closes on input event on the anchor (manual typing)", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const anchor = document.createElement("input");
    document.body.appendChild(anchor);
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, anchor }));

    act(() => {
      vi.advanceTimersByTime(300);
    });
    act(() => {
      anchor.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    anchor.remove();
  });

  it("does NOT close on the very first input event right after mount", () => {


    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const anchor = document.createElement("input");
    document.body.appendChild(anchor);
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, anchor }));
    act(() => {
      anchor.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
    anchor.remove();
  });

  it("does NOT close on input when noCloseOnTyping is set", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const anchor = document.createElement("input");
    document.body.appendChild(anchor);
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, anchor, noCloseOnTyping: true }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    act(() => {
      anchor.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
    anchor.remove();
  });

  it("re-arms the inactivity timer on mouse activity (throttled to 1s)", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, inactivityMs: 5000 }));


    act(() => {
      for (let i = 0; i < 20; i++) {
        vi.advanceTimersByTime(500);
        window.dispatchEvent(new MouseEvent("mousemove"));
      }
    });
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(5001);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])("anchor removal closes without a scroll event (shadow=%s)", async (inShadow) => {
    const host = document.createElement("div");
    document.body.append(host);
    const parent = inShadow ? host.attachShadow({ mode: "open" }) : host;
    const anchor = document.createElement("input");
    parent.append(anchor);
    const onClose = vi.fn();
    render(createElement(Host, { enabled: true, onClose, anchor, noAutoClose: true, noCloseOnScroll: true }));
    expect(anchor.isConnected).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      anchor.remove();
      await Promise.resolve();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    host.remove();
  });

  it("dismisses an off-screen anchor on deep non-composed shadow scroll", () => {
    const siteHost = document.createElement("div");
    document.body.append(siteHost);
    const shadow = siteHost.attachShadow({ mode: "open" });
    const scroller = document.createElement("div");
    scroller.style.overflowY = "auto";
    shadow.append(scroller);
    let parent = scroller;
    for (let i = 0; i < 10; i++) {
      const child = document.createElement("div");
      parent.append(child);
      parent = child;
    }
    const anchor = document.createElement("input");
    parent.append(anchor);
    let top = 100;
    anchor.getBoundingClientRect = () => ({ top, bottom: top + 30, left: 100, right: 300,
      width: 200, height: 30, x: 100, y: top, toJSON: () => ({}) });
    const onClose = vi.fn();
    render(createElement(Host, { enabled: true, anchor, onClose, noAutoClose: true }));
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      top = -100;
      scroller.dispatchEvent(new Event("scroll", { bubbles: false, composed: false }));
      vi.advanceTimersByTime(50);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    siteHost.remove();
  });

  it("does not request a second close when a scroll frame outlives anchor removal", async () => {
    const anchor = document.createElement("input");
    document.body.append(anchor);
    const onClose = vi.fn();
    render(createElement(Host, { enabled: true, anchor, onClose, noAutoClose: true }));
    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
      anchor.remove();
      await Promise.resolve();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(50));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("cleans up listeners on unmount", () => {
    const onClose = vi.fn();
    const ref = { current: { rootEl: null as HTMLElement | null } };
    const { unmount } = render(createElement(Host, { ref: ref as unknown as React.Ref<HostHandle>, enabled: true, onClose, inactivityMs: 1000 }));
    unmount();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});