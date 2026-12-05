


























import { logger } from "@vaultkeepr/logger";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { OverlayPosition } from "./types";
import { zIndexOverlay } from "./theme";
import { computeMaxZIndex } from "./zindex";

export interface PositionRect {
  top: number;






  left: number;
  width: number;
  height: number;
  placement: "below" | "above" | "top";









  hAlign: "start" | "end";



  rtl: boolean;
}

const VIEWPORT_GAP = 8;


const DEFAULT_OVERLAY_WIDTH = 220;

function detectRTL(): boolean {
  if (typeof document === "undefined") return false;
  const root = document.documentElement;
  if (root && root.dir === "rtl") return true;
  if (typeof getComputedStyle === "function" && root) {
    try {
      if (getComputedStyle(root).direction === "rtl") return true;
    } catch {

    }
  }
  return false;
}








function computeRect(
anchor: HTMLElement | null | undefined,
options: OverlayPosition,
overlaySize: {width: number;height: number;} | null)
: PositionRect | null {
  if (!anchor || !anchor.isConnected || typeof anchor.getBoundingClientRect !== "function") return null;




  let ar: DOMRect;
  try {
    ar = anchor.getBoundingClientRect();
  } catch {
    return null;
  }



  if (ar.width === 0 && ar.height === 0) return null;






  let fieldTop = ar.top;
  let fieldLeft = ar.left;
  let fieldWidth = ar.width;
  let fieldHeight = ar.height;
  if (options.precomputedRect) {
    fieldTop = ar.top + options.precomputedRect.top;
    fieldLeft = ar.left + options.precomputedRect.left;
    fieldWidth = options.precomputedRect.width;
    fieldHeight = options.precomputedRect.height;
  }

  const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.innerHeight : 768;
  const align = options.align ?? "below";
  const requestedTopOffset = options.topOffset ?? 0;
  const isRTL = detectRTL();






  const baseWidth = options.precomputedRect ? fieldWidth : ar.width;
  const requestedWidth = overlaySize?.width ?? Math.max(220, Math.min(480, baseWidth));
  const width = Math.max(0, Math.min(requestedWidth, vw - VIEWPORT_GAP * 2));
  const height = Math.max(0, Math.min(overlaySize?.height ?? 0, vh - VIEWPORT_GAP * 2));

  let top: number;
  let placement: PositionRect["placement"];

  if (align === "top") {

    top = requestedTopOffset;
    placement = "top";
  } else if (align === "above") {
    top = fieldTop - height - VIEWPORT_GAP;
    placement = "above";
    if (top < VIEWPORT_GAP) {
      top = fieldTop + fieldHeight + VIEWPORT_GAP;
      placement = "below";
    }
  } else {

    top = fieldTop + fieldHeight + VIEWPORT_GAP;
    placement = "below";
    if (overlaySize && top + height > vh - VIEWPORT_GAP) {

      top = fieldTop - height - VIEWPORT_GAP;
      placement = "above";
      if (top < VIEWPORT_GAP) {

        top = Math.max(VIEWPORT_GAP, (vh - height) / 2);
        placement = "below";
      }
    }
  }

  if (typeof console !== "undefined") {
    const pr = options.precomputedRect;
    const prStr = pr ?
    `pr.t=${pr.top.toFixed(0)} pr.l=${pr.left.toFixed(0)} pr.w=${pr.width.toFixed(0)} pr.h=${pr.height.toFixed(0)}` :
    "pr=null";
    logger.debug(
      `[VK-DEBUG] usePosition computeRect anchor=${anchor?.tagName} ` +
      `ar.t=${ar.top.toFixed(0)} ar.l=${ar.left.toFixed(0)} ar.w=${ar.width.toFixed(0)} ar.h=${ar.height.toFixed(0)} ` +
      `→ field.t=${fieldTop.toFixed(0)} field.l=${fieldLeft.toFixed(0)} field.h=${fieldHeight.toFixed(0)} ` +
      `${prStr} align=${align} vh=${vh} → rect.top=${top.toFixed(0)} rect.placement=${placement}`
    );
  }











  let left: number;
  let hAlign: PositionRect["hAlign"];



  const startLeft = isRTL ? fieldLeft + fieldWidth - width : fieldLeft;



  const endLeft = isRTL ? fieldLeft : fieldLeft + fieldWidth - width;



  const overflowsEnd = isRTL ?
  startLeft < VIEWPORT_GAP :
  startLeft + width > vw - VIEWPORT_GAP;



  const overflowsStart = isRTL ?
  endLeft + width > vw - VIEWPORT_GAP :
  endLeft < VIEWPORT_GAP;
  if (overflowsEnd && !overflowsStart) {









    left = Math.max(VIEWPORT_GAP, Math.min(endLeft, vw - width - VIEWPORT_GAP));
    hAlign = "end";
  } else {

    left = Math.max(VIEWPORT_GAP, Math.min(startLeft, vw - width - VIEWPORT_GAP));
    hAlign = "start";
  }


  if (height > 0) top = Math.max(VIEWPORT_GAP, Math.min(top, vh - height - VIEWPORT_GAP));

  return { top, left, width, height, placement, hAlign, rtl: isRTL };
}

export interface UsePositionOptions {

  fallbackEdgeOffset?: number;
}

export function usePosition(
anchor: HTMLElement | null | undefined,
options: OverlayPosition = {},
overlaySize: {width: number;height: number;} | null = null,
positionOptions: UsePositionOptions = {})
: {style: CSSProperties;rect: PositionRect | null;} {
  const { fallbackEdgeOffset = 16 } = positionOptions;









  const [rect, setRect] = useState<PositionRect | null>(() => computeRect(anchor, options, overlaySize));

  useEffect(() => {
    if (!anchor || !anchor.isConnected) {
      setRect(null);
      return;
    }

    const compute = () => setRect(computeRect(anchor, options, overlaySize));

    compute();

    const winListeners: Array<[keyof WindowEventMap, EventListener]> = [
    ["resize", compute],
    ["scroll", compute]];

    for (const [evt, fn] of winListeners) {
      window.addEventListener(evt, fn, { passive: true, capture: true });
    }




    const roots: ShadowRoot[] = [];
    let node: Node | null = anchor;
    while (node) {
      const root: Node = node.getRootNode();
      if (!(root instanceof ShadowRoot)) break;
      roots.push(root);
      // Capture catches non-composed scroll anywhere in this root, at any depth.
      root.addEventListener("scroll", compute, { passive: true, capture: true });
      node = root.host;
    }


    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(compute);
      ro.observe(anchor);
    }

    return () => {
      for (const [evt, fn] of winListeners) {
        window.removeEventListener(evt, fn, { capture: true } as EventListenerOptions);
      }
      for (const root of roots) {
        root.removeEventListener("scroll", compute, true);
      }
      if (ro) ro.disconnect();
    };
  }, [
  anchor,
  options.align,
  options.topOffset,
  options.precomputedRect?.top,
  options.precomputedRect?.left,
  options.precomputedRect?.width,
  options.precomputedRect?.height,
  overlaySize?.width,
  overlaySize?.height]
  );

  const style: CSSProperties = rect ?
  {
    position: "fixed",
    top: rect.top,












    ...(rect.rtl ?
    rect.hAlign === "start" ?
    { right: typeof window !== "undefined" ? Math.max(0, window.innerWidth - rect.left - rect.width) : 0 } :
    { left: rect.left } :
    rect.hAlign === "end" ?
    { right: typeof window !== "undefined" ? Math.max(0, window.innerWidth - rect.left - rect.width) : 0 } :
    { left: rect.left }),
    width: rect.width,


    zIndex: computeMaxZIndex(),

    maxHeight: rect.height > 0 ? rect.height : Math.max(0, window.innerHeight - rect.top - VIEWPORT_GAP),
    overflowY: "auto"
  } :
  {
















    position: "fixed",
    top: fallbackEdgeOffset,
    ...(detectRTL() ? { left: 16 } : { right: 16 }),
    width: Math.max(0, Math.min(overlaySize?.width ?? DEFAULT_OVERLAY_WIDTH, window.innerWidth - fallbackEdgeOffset * 2)),
    maxHeight: Math.max(0, window.innerHeight - fallbackEdgeOffset - VIEWPORT_GAP),
    overflowY: "auto",
    zIndex: computeMaxZIndex(),
    pointerEvents: "auto"
  };

  if (anchor && !anchor.isConnected) style.visibility = "hidden";
  return { style, rect };
}