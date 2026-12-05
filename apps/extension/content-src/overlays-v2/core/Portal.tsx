























import { logger } from "@vaultkeepr/logger";
import { useEffect, useState, type ReactNode } from "react";
import { overlayManager } from "./OverlayManager";
import type { OverlayKind, OverlaySlot } from "./types";
import { zIndexHost } from "./theme";
import { ensureIsolatedHost } from "../../v3/custom-elements";

const LEGACY_ROOT_ID = "vk-overlays-v2-root";
const LEGACY_STYLE_ID = "vk-overlays-v2-styles";




const VK_OVERLAY_CSS = `
  @keyframes vk-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  @keyframes vk-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
  @keyframes vk-progress { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
  @keyframes vk-overlay-pop {
    from { opacity: 0; transform: translateY(-4px) scale(0.98); }
    to   { opacity: 1; transform: translateY(0)   scale(1); }
  }
  @keyframes vk-overlay-pop-center {
    from { opacity: 0; transform: translate(-50%, calc(-50% + 4px)) scale(0.98); }
    to   { opacity: 1; transform: translate(-50%, -50%)              scale(1); }
  }
  @keyframes vk-overlay-fade {
    from { opacity: 1; }
    to   { opacity: 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    .vk-floating-root { animation: none !important; transition: none !important; }
  }
`;

function ensureOverlayStyles(): void {
  if (typeof document === "undefined") return;





  try {
    const isolated = ensureIsolatedHost();
    if (isolated && isolated.shadow) {
      if (!isolated.shadow.querySelector("style[data-vk-overlay-keyframes]")) {
        const el = document.createElement("style");
        el.setAttribute("data-vk-overlay-keyframes", "1");
        el.textContent = VK_OVERLAY_CSS;
        isolated.shadow.appendChild(el);
      }
      return;
    }
  } catch {

  }
  if (document.getElementById(LEGACY_STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = LEGACY_STYLE_ID;
  el.textContent = VK_OVERLAY_CSS;
  const target = document.head || document.documentElement || document.body;
  try {
    target.appendChild(el);
  } catch (err) {



    if (typeof console !== "undefined" && !(err instanceof Error && err.message?.includes("Only one element"))) {
      logger.warn("[VaultKeepR] overlay style inject failed:", err);
    }
  }
}










function ensureLegacyBodyMarker(): void {
  if (typeof document === "undefined") return;
  if (document.getElementById(LEGACY_ROOT_ID)) return;
  const el = document.createElement("div");
  el.id = LEGACY_ROOT_ID;
  el.setAttribute("data-vk-overlays-v2", "1");
  el.style.cssText =
  `position:fixed;top:0;left:0;width:0;height:0;pointer-events:none;z-index:${zIndexHost};display:none`;
  document.body.appendChild(el);
}

function getIsolatedMountPoint(): {
  host: HTMLElement;
  mountPoint: HTMLElement;
  shadow: ShadowRoot;
} | null {
  if (typeof document === "undefined") return null;
  if (!document.body) return null;
  const isolated = ensureIsolatedHost();
  if (!isolated) return null;
  return isolated;
}

export function Portal({
  children




}: {children: ReactNode | ((topmostBySlot: Record<OverlaySlot, OverlayKind | null>) => ReactNode);}) {
  const [topmostBySlot, setTopmostBySlot] = useState<
    Record<OverlaySlot, OverlayKind | null>>(
    () => {






      return { ...overlayManager.getState().topmostBySlot };
    });
  const [mountPoint, setMountPoint] = useState<HTMLElement | null>(null);

  useEffect(() => {




    const isolated = getIsolatedMountPoint();
    if (!isolated) return;
    ensureOverlayStyles();
    ensureLegacyBodyMarker();
    setMountPoint(isolated.mountPoint);
    const unsubscribe = overlayManager.subscribe((state) => {
      setTopmostBySlot(state.topmostBySlot);
    });



    setTopmostBySlot({ ...overlayManager.getState().topmostBySlot });
    return () => {
      unsubscribe();
    };
  }, []);

  if (!mountPoint) return null;














  return typeof children === "function" ?
  (children as (topmostBySlot: Record<OverlaySlot, OverlayKind | null>) => ReactNode)(
    topmostBySlot
  ) :
  children;
}