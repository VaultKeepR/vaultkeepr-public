










import { zIndexOverlay } from "./theme";





let _zMaxCacheValue: number | null = null;
let _zMaxCacheTime = 0;
let _observerInstalled = false;
const ZINDEX_CACHE_TTL_MS = 16;

function ensureInvalidationObserver(): void {
  if (_observerInstalled || typeof MutationObserver === "undefined") return;
  _observerInstalled = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const invalidate = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      _zMaxCacheValue = null;
      _zMaxCacheTime = 0;
    }, 50);
  };
  const observer = new MutationObserver(invalidate);
  try {
    if (document.documentElement) {
      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["style", "class"]
      });
    }
  } catch {

  }
}

function _computeMaxZIndex(): number {
  let max: number = zIndexOverlay;

  const consider = (el: Element): void => {
    let z: number;
    try {
      const style = getComputedStyle(el);
      const pos = style.position;
      if (pos !== "fixed" && pos !== "sticky") return;
      const parsed = parseInt(style.zIndex, 10);
      if (Number.isNaN(parsed)) return;
      z = parsed;
    } catch {
      return;
    }
    if (z > max) max = z;
  };

  try {
    const all = document.querySelectorAll("*");
    for (let i = 0; i < all.length; i++) consider(all[i]);
  } catch {

  }



  try {
    const host = document.querySelector("[data-vk-isolated-host='1']");
    if (host && host.shadowRoot) {
      const shadowAll = host.shadowRoot.querySelectorAll("*");
      for (let i = 0; i < shadowAll.length; i++) consider(shadowAll[i]);
    }
  } catch {

  }

  return max;
}












export function computeMaxZIndex(): number {
  ensureInvalidationObserver();
  const now = Date.now();
  if (_zMaxCacheValue !== null && now - _zMaxCacheTime < ZINDEX_CACHE_TTL_MS) {
    return _zMaxCacheValue;
  }
  const value = _computeMaxZIndex();
  _zMaxCacheValue = value;
  _zMaxCacheTime = now;
  return value;
}