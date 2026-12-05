




















import { useContext, useEffect, useMemo, useCallback, useRef, useState } from "react";
import { createContext } from "react";
import { overlayManager } from "./OverlayManager";
import { zIndexOverlay } from "./theme";
import type { OverlayKind, OverlaySlot } from "./types";

const ESTIMATED_ROW_HEIGHT = 64;
const ROW_GAP = 8;
const EDGE_OFFSET = 16;

export interface FloaterStackState {

  topFor: (kind: OverlayKind) => number;

  invalidate: () => void;

  ready: boolean;
}

export const FloaterStackContext = createContext<FloaterStackState | null>(null);





const NOOP_FLOATER_STACK: FloaterStackState = {
  topFor: () => EDGE_OFFSET,
  invalidate: () => {},
  ready: false
};

export function useFloaterStack(): FloaterStackState {
  const ctx = useContext(FloaterStackContext);
  if (ctx) return ctx;



  return NOOP_FLOATER_STACK;
}

interface ProviderProps {
  children: (state: FloaterStackState) => React.ReactNode;
}

interface RowMeasurement {
  kind: OverlayKind;
  top: number;
  height: number;
}

const FLOATERS: OverlayKind[] = ["totpHint", "locked", "totp", "savePrompt", "toast"];







export function FloaterStackProvider({ children }: ProviderProps) {
  const [rows, setRows] = useState<RowMeasurement[]>([]);
  const [bump, setBump] = useState(0);




  useEffect(() => {
    const rebuild = () => {
      const state = overlayManager.getState();




      const active = FLOATERS.
      map((k) => state.active.get(k)).
      filter((s): s is NonNullable<typeof s> => Boolean(s)).
      sort((a, b) => {
        if (a.priority !== b.priority) return b.priority - a.priority;
        return a.openedAt - b.openedAt;
      });
      const measured: RowMeasurement[] = [];
      let cursor = EDGE_OFFSET;
      for (const spec of active) {
        const measuredHeight = readMeasuredHeight(spec.kind);
        const h = measuredHeight ?? ESTIMATED_ROW_HEIGHT;
        measured.push({ kind: spec.kind, top: cursor, height: h });
        cursor += h + ROW_GAP;
      }
      setRows(measured);
    };
    rebuild();
    const unsub = overlayManager.subscribe(rebuild);
    return unsub;
  }, [bump]);












  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    let rafId: number | null = null;
    const flushMeasurement = () => {
      rafId = null;
      setBump((n) => n + 1);
    };
    const ro = new ResizeObserver((entries) => {


      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        const kind = el.getAttribute("data-vk-floater-kind") as
        OverlayKind |
        null;
        if (!kind) continue;
        const h = entry.contentRect.height;
        if (h > 0) _measuredHeights.set(kind, h);
      }


      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(flushMeasurement);
    });
    const state = overlayManager.getState();
    for (const kind of FLOATERS) {
      if (!state.active.has(kind)) continue;
      const el = document.querySelector(`[data-vk-floater-kind="${kind}"]`);
      if (el) ro.observe(el);
    }
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [rows.length]);








  const rowsRef = useRef<RowMeasurement[]>([]);
  rowsRef.current = rows;






  const invalidate = useCallback(() => setBump((n) => n + 1), []);






  const topFor = useCallback(
    (kind: OverlayKind) => {
      const row = rowsRef.current.find((r) => r.kind === kind);
      return row?.top ?? EDGE_OFFSET;
    },
    []
  );





  const ready = rows.length > 0;
  const state: FloaterStackState = useMemo(
    () => ({ ready, topFor, invalidate }),
    [ready, topFor, invalidate]
  );

  return <FloaterStackContext.Provider value={state}>{children(state)}</FloaterStackContext.Provider>;
}



const _measuredHeights = new Map<OverlayKind, number>();
function readMeasuredHeight(kind: OverlayKind): number | null {
  const el = document.querySelector(`[data-vk-floater-kind="${kind}"]`);
  if (!el) return null;
  const h = (el as HTMLElement).getBoundingClientRect().height;
  if (h > 0) _measuredHeights.set(kind, h);
  return h > 0 ? h : _measuredHeights.get(kind) ?? null;
}






export function floaterStackStyle(
stack: FloaterStackState,
kind: OverlayKind,
extra: React.CSSProperties = {})
: React.CSSProperties {
  return {
    position: "fixed",
    top: stack.topFor(kind),
    right: EDGE_OFFSET,
    zIndex: zIndexOverlay,
    pointerEvents: "auto",
    ...extra
  };
}


export type { OverlaySlot };