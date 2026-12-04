










import { useEffect, useState } from "react";
import { overlayManager } from "./OverlayManager";
import type { OverlayKind, OverlaySlot, OverlaySpec } from "./types";

export interface UseOverlayStateResult<TProps> {
  spec: OverlaySpec<TProps> | null;
  blocked: boolean;
}

export function useOverlayState<TProps = unknown>(
kind: OverlayKind)
: UseOverlayStateResult<TProps> {
  const [result, setResult] = useState<UseOverlayStateResult<TProps>>(() => {
    const state = overlayManager.getState();
    return derive(state, kind);
  });

  // Subscription must always be registered — hooks are called unconditionally.
  useEffect(() => {
    return overlayManager.subscribe((state) => {
      setResult(derive(state, kind));
    });
  }, [kind]);

  // Catch up on emits that fired between our last commit and this render.
  // An open() from a dynamic-import microtask can run before this component's
  // subscription effect is registered (React flushes passive effects after
  // commit, in a scheduled task — microtasks run first). Without this, the
  // overlay keeps rendering the spec it saw at mount time forever.
  const latest = derive<TProps>(overlayManager.getState(), kind);
  if (latest.spec !== result.spec || latest.blocked !== result.blocked) {
    // render-phase update: React re-renders immediately
    setResult(latest as UseOverlayStateResult<TProps>);
  }

  return latest;
}

function derive<TProps>(
state: {
  active: Map<OverlayKind, OverlaySpec<unknown>>;
  topmost: OverlayKind | null;
  topmostBySlot: Record<OverlaySlot, OverlayKind | null>;
},
kind: OverlayKind)
: UseOverlayStateResult<TProps> {
  const spec = state.active.get(kind) as OverlaySpec<TProps> | undefined ?? null;



  const mySlotTop = spec ? state.topmostBySlot[spec.slot] : null;
  const blocked = spec != null && mySlotTop != null && mySlotTop !== kind;
  return { spec, blocked };
}