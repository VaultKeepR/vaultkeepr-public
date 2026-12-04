



















import { createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Portal } from "./Portal";
import type { OverlayKind, OverlaySlot } from "./types";
import { zIndexHost } from "./theme";
import { ensureIsolatedHost } from "../../v3/custom-elements";

let _root: Root | null = null;
let _legacyHost: HTMLElement | null = null;

export function mountOverlays(
children: (topmostBySlot: Record<OverlaySlot, OverlayKind | null>) => ReactNode)
: void {
  if (_root) return;
  if (typeof document === "undefined") return;
  if (!document.body) return;

  const isolated = ensureIsolatedHost();
  if (isolated) {
    _root = createRoot(isolated.mountPoint);
    _root.render(createElement(Portal, { children }));
    return;
  }





  _legacyHost = document.getElementById("vk-overlays-v2-host") ?? (() => {
    const el = document.createElement("div");
    el.id = "vk-overlays-v2-host";
    el.style.cssText =
    `position:fixed;top:0;left:0;width:0;height:0;z-index:${zIndexHost};pointer-events:none`;
    document.body.appendChild(el);
    return el;
  })();
  _root = createRoot(_legacyHost);
  _root.render(createElement(Portal, { children }));
}

export function unmountOverlays(): void {
  _root?.unmount();
  _root = null;
  if (_legacyHost) {
    _legacyHost.remove();
    _legacyHost = null;
  }




}