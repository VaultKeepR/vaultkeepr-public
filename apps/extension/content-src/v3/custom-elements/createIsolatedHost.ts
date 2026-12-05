
























import { logger } from "@vaultkeepr/logger";
import { registerCustomElements, getTagNames } from "./register";
import { zIndexHost } from "../../overlays-v2/core/theme";

export interface IsolatedHost {

  host: HTMLElement;

  shadow: ShadowRoot;

  mountPoint: HTMLElement;
}







// Overlay nodes must live in the page world when it is reachable: a node
// created inside the content-script compartment carries extended principals,
// and the page's own React listeners crash reading expandos off it
// ("Permission denied to access property __reactFiber$...") when the browser
// retargets trusted mouse events to our host. The node is created AND
// attributed through the page document in one insertAdjacentHTML call — a
// node returned by pageDoc.createElement is opaque to the content script, so
// every later mutation happens on the content-side Xray wrapper acquired
// with document.querySelector.
function pageWorldDocument(): Document {
  const wrapped = (window as unknown as { wrappedJSObject?: { document?: Document } }).wrappedJSObject;
  return (wrapped && wrapped.document) || document;
}

function createPageWorldHost(): HTMLElement | null {
  const pageDoc = pageWorldDocument();
  if (pageDoc === document) return null;
  try {
    pageDoc.body.insertAdjacentHTML(
      "beforeend",
      `<div data-vk-isolated-host="1" data-vk-role="root" role="application" aria-label="VaultKeepR" style="position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:${zIndexHost};pointer-events:none;margin:0;padding:0;border:0;background:transparent"></div>`
    );
    const host = document.querySelector("[data-vk-isolated-host='1']") as HTMLElement | null;
    return host ?? null;
  } catch (err) {
    if (typeof console !== "undefined") {
      logger.warn(
        "[VaultKeepR] page-world host creation failed, using content-world fallback:",
        err instanceof Error ? err.message : err
      );
    }
    return null;
  }
}

export function ensureIsolatedHost(): IsolatedHost | null {
  if (typeof document === "undefined") return null;
  if (!document.body) return null;





  let canUseCustomElement = true;
  try {
    registerCustomElements();
  } catch (err) {
    if (typeof console !== "undefined") {
      logger.warn(
        "[VaultKeepR] registerCustomElements failed, falling back to plain div host:",
        err instanceof Error ? err.message : err
      );
    }
    canUseCustomElement = false;
  }




  const existing = document.querySelector(
    "[data-vk-isolated-host='1']"
  ) as HTMLElement | null;
  if (existing?.shadowRoot) {
    return wireMountPoint(existing, existing.shadowRoot);
  }




  let host: HTMLElement | null = createPageWorldHost();
  if (host?.shadowRoot) {
    return wireMountPoint(host, host.shadowRoot);
  }
  if (!host) {
    try {
      if (canUseCustomElement) {
        const { root: rootTag } = getTagNames();
        host = document.createElement(rootTag) as HTMLElement;
      } else {
        host = document.createElement("div");
      }
    } catch (err) {
      if (typeof console !== "undefined") {
        logger.warn(
          "[VaultKeepR] createElement for host failed, using div fallback:",
          err instanceof Error ? err.message : err
        );
      }
      host = document.createElement("div");
    }
    host.setAttribute("data-vk-isolated-host", "1");
    host.setAttribute("data-vk-role", "root");
  }








  host.setAttribute("role", "application");
  host.setAttribute("aria-label", "VaultKeepR");
  host.style.cssText =
  `position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:${zIndexHost};pointer-events:none;margin:0;padding:0;border:0;background:transparent`;
  document.body.appendChild(host);

  let shadow: ShadowRoot | null = null;
  try {
    shadow = host.attachShadow({ mode: "open" });
  } catch (err) {
    if (typeof console !== "undefined") {
      logger.error(
        "[VaultKeepR] ensureIsolatedHost: attachShadow failed:",
        err
      );
    }
    return null;
  }
  return wireMountPoint(host, shadow);
}






function wireMountPoint(host: HTMLElement, shadow: ShadowRoot): IsolatedHost {





  if (!shadow.querySelector("style[data-vk-host-rules]")) {
    const style = document.createElement("style");
    style.setAttribute("data-vk-host-rules", "1");
    style.textContent = `
      :host {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        background: transparent !important;
        z-index: ${zIndexHost} !important;
        pointer-events: none !important;
      }
    `;
    shadow.appendChild(style);
  }
  let mountPoint = shadow.querySelector(
    "[data-vk-mount='1']"
  ) as HTMLElement | null;
  if (!mountPoint) {
    mountPoint = document.createElement("div");
    mountPoint.setAttribute("data-vk-mount", "1");




    mountPoint.style.cssText =
    `position:fixed;top:0;left:0;width:0;height:0;z-index:${zIndexHost};pointer-events:none`;
    shadow.appendChild(mountPoint);
  }
  return { host, shadow, mountPoint };
}






export function createIsolatedHost(): IsolatedHost | null {
  if (typeof document === "undefined") return null;
  if (!document.body) return null;
  registerCustomElements();
  const { root: rootTag } = getTagNames();
  const host = document.createElement(rootTag) as HTMLElement;
  host.setAttribute("data-vk-isolated-host", "1");
  host.setAttribute("data-vk-role", "root");
  host.setAttribute("role", "application");
  host.setAttribute("aria-label", "VaultKeepR");
  host.style.cssText =
  `position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:${zIndexHost};pointer-events:none;margin:0;padding:0;border:0;background:transparent`;
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });
  return wireMountPoint(host, shadow);
}