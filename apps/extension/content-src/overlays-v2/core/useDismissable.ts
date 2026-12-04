






































import { useEffect, useLayoutEffect, useRef } from "react";

export interface UseDismissableOptions {

  enabled: boolean;

  anchor?: HTMLElement | null;





  overlayRef: React.RefObject<HTMLElement | null>;

  inactivityMs?: number;

  noAutoClose?: boolean;

  noCloseOnScroll?: boolean;

  noCloseOnOutsideClick?: boolean;

  noCloseOnTyping?: boolean;

  noCloseOnFocusOut?: boolean;

  onClose: () => void;
}

const INPUT_SUPPRESS_INITIAL_MS = 250;

export function useDismissable(opts: UseDismissableOptions): void {
  const {
    enabled,
    anchor,
    overlayRef,
    inactivityMs = 8000,
    noAutoClose = false,
    noCloseOnScroll = false,
    noCloseOnOutsideClick = false,
    noCloseOnTyping = false,
    noCloseOnFocusOut = false,
    onClose
  } = opts;





  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // A dismissed effect whose cleanup has not run yet (React flushes passive
  // effects after the render that already swapped the spec) must not close
  // the NEW spec: its MutationObserver/inactivity timer can fire in that
  // window and would close a picker opened milliseconds ago (SPA re-open).
  // The epoch bump runs in a LAYOUT effect: synchronously inside the commit,
  // before the microtask that delivers the stale observer's records. A bump
  // in the passive effect would lose that race by construction.
  const epochRef = useRef(0);
  useLayoutEffect(() => {
    epochRef.current++;
  }, [
    enabled,
    anchor,
    overlayRef,
    inactivityMs,
    noAutoClose,
    noCloseOnScroll,
    noCloseOnOutsideClick,
    noCloseOnTyping,
    noCloseOnFocusOut]);

  useEffect(() => {
    if (!enabled) return;
    const myEpoch = epochRef.current;
    const isStale = () => myEpoch !== epochRef.current;

    let detachedClosed = false;
    const checkConnection = () => {
      if (isStale()) return;
      if (!anchor || anchor.isConnected || detachedClosed) return;
      detachedClosed = true;
      onCloseRef.current();
    };
    let connectionObserver: MutationObserver | null = null;
    if (anchor && typeof MutationObserver !== "undefined") {
      connectionObserver = new MutationObserver(checkConnection);
      connectionObserver.observe(anchor.ownerDocument, { childList: true, subtree: true });
      let node: Node = anchor;
      while (true) {
        const root = node.getRootNode();
        if (!(root instanceof ShadowRoot)) break;
        connectionObserver.observe(root, { childList: true, subtree: true });
        node = root.host;
      }
    }
    checkConnection();

    let inactivityTimer: ReturnType<typeof setTimeout> | null = null;
    const clearInactivity = () => {
      if (inactivityTimer) {
        clearTimeout(inactivityTimer);
        inactivityTimer = null;
      }
    };
    const armInactivity = () => {
      if (noAutoClose) return;
      clearInactivity();
      inactivityTimer = setTimeout(() => {
        if (isStale()) return;
        inactivityTimer = null;
        onCloseRef.current();
      }, inactivityMs);
    };


    let lastMouse = 0;
    const onMouseMove = () => {
      const now = Date.now();
      if (now - lastMouse < 1000) return;
      lastMouse = now;
      armInactivity();
    };
    const onKeyDown = () => armInactivity();
    const onActivity = () => armInactivity();

    if (!noAutoClose) {
      armInactivity();
      const overlay = overlayRef.current;
      if (overlay) {
        overlay.addEventListener("mouseenter", onActivity);
        overlay.addEventListener("mouseleave", onActivity);
        overlay.addEventListener("focusin", onActivity);
        overlay.addEventListener("focusout", onActivity);
      }
      window.addEventListener("mousemove", onMouseMove, { passive: true });
      window.addEventListener("keydown", onKeyDown, true);
    }


    const onKey = (e: KeyboardEvent) => {
      if (isStale()) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey, true);





















    let wheelClosed = false;
    const onWheel = (e: Event) => {
      if (isStale()) return;
      if (noCloseOnScroll) return;
      if (wheelClosed) return;
      if (!isOutside(e)) return;
      wheelClosed = true;
      onCloseRef.current();
    };
    let scrollFrame: number | null = null;
    let scrollClosed = false;
    const onScroll = () => {
      if (scrollClosed || detachedClosed) return;
      if (scrollFrame != null) return;
      scrollFrame = requestAnimationFrame(() => {
        if (isStale()) return;
        scrollFrame = null;
        if (scrollClosed || detachedClosed) return;



        if (anchor?.isConnected) {
          try {
            const r = anchor.getBoundingClientRect();
            const vh = window.innerHeight || document.documentElement.clientHeight;
            if (r.bottom >= 0 && r.top <= vh) {
              return;
            }
          } catch {

          }
        }
        scrollClosed = true;
        onCloseRef.current();
      });
    };
    const scrollRoots: ShadowRoot[] = [];
    if (!noCloseOnScroll) {



      window.addEventListener("wheel", onWheel, { passive: true, capture: true });

      window.addEventListener("scroll", onScroll, { passive: true, capture: true });
      if (anchor) {
        let node: Node = anchor;
        while (true) {
          const root = node.getRootNode();
          if (!(root instanceof ShadowRoot)) break;
          scrollRoots.push(root);
          root.addEventListener("scroll", onScroll, { passive: true, capture: true });
          node = root.host;
        }
      }
    }


















    const isOutside = (e: Event): boolean => {
      const overlay = overlayRef.current;
      if (!overlay) return true;
      const path = typeof e.composedPath === "function" ? e.composedPath() : [];



      // Firefox event-path nodes can belong to another compartment than
      // the content script's Node constructor; DOM containment still works.
      const pathToCheck = (path.length > 0 ? path : [e.target]).filter(
        (node): node is Node => node != null && typeof (node as Node).nodeType === "number"
      );
      for (const node of pathToCheck) {
        if (overlay.contains(node)) return false;
        if (anchor && anchor.contains(node)) return false;
      }


      try {
        const triggers = document.querySelectorAll(".vk-inline-trigger, .vk-inline-gen");
        for (const t of Array.from(triggers)) {
          for (const node of pathToCheck) {
            if (t.contains(node)) return false;
          }
        }
      } catch {

      }
      return true;
    };
    const onMouseDown = (e: Event) => {
      if (isStale()) return;
      if (noCloseOnOutsideClick) return;
      if (!isOutside(e)) return;
      onCloseRef.current();
    };
    const onFocusIn = (e: Event) => {
      if (isStale()) return;
      if (noCloseOnFocusOut) return;
      if (!isOutside(e)) return;
      onCloseRef.current();
    };
    if (!noCloseOnOutsideClick) {
      document.addEventListener("mousedown", onMouseDown, true);
      document.addEventListener("touchstart", onMouseDown, { capture: true, passive: true });
      document.addEventListener("pointerdown", onMouseDown, true);
    }
    if (!noCloseOnFocusOut) {
      document.addEventListener("focusin", onFocusIn, true);
    }


    let typingClosed = false;
    const anchorMountedAt = Date.now();
    const onAnchorInput = () => {
      if (isStale()) return;
      if (noCloseOnTyping) return;
      if (typingClosed) return;




      if (Date.now() - anchorMountedAt < INPUT_SUPPRESS_INITIAL_MS) return;
      typingClosed = true;
      onCloseRef.current();
    };
    if (!noCloseOnTyping && anchor) {
      anchor.addEventListener("input", onAnchorInput, true);
    }

    return () => {
      connectionObserver?.disconnect();
      clearInactivity();
      const overlay = overlayRef.current;
      if (overlay) {
        overlay.removeEventListener("mouseenter", onActivity);
        overlay.removeEventListener("mouseleave", onActivity);
        overlay.removeEventListener("focusin", onActivity);
        overlay.removeEventListener("focusout", onActivity);
      }
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("keydown", onKeyDown, true);
      if (scrollFrame != null) cancelAnimationFrame(scrollFrame);
      document.removeEventListener("keydown", onKey, true);
      if (!noCloseOnScroll) {
        window.removeEventListener("wheel", onWheel, { capture: true } as EventListenerOptions);
        window.removeEventListener("scroll", onScroll, { capture: true } as EventListenerOptions);
        for (const root of scrollRoots) {
          root.removeEventListener("scroll", onScroll, true);
        }
      }
      if (!noCloseOnOutsideClick) {
        document.removeEventListener("mousedown", onMouseDown, true);
        document.removeEventListener("touchstart", onMouseDown, { capture: true, passive: true } as EventListenerOptions);
        document.removeEventListener("pointerdown", onMouseDown, true);
      }
      if (!noCloseOnFocusOut) {
        document.removeEventListener("focusin", onFocusIn, true);
      }
      if (!noCloseOnTyping && anchor) {
        anchor.removeEventListener("input", onAnchorInput, true);
      }
    };
  }, [
  enabled,
  anchor,
  overlayRef,
  inactivityMs,
  noAutoClose,
  noCloseOnScroll,
  noCloseOnOutsideClick,
  noCloseOnTyping,
  noCloseOnFocusOut]
  );
}