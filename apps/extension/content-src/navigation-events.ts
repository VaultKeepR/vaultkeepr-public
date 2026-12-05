import { logger } from "@vaultkeepr/logger";

type NavigationObserver = { listeners: Set<() => void>; stop: () => void };
const observers = new WeakMap<Window, NavigationObserver>();
const URL_POLL_MS = 250;

function observeNavigation(win: Window, listeners: Set<() => void>): () => void {
  let lastHref = win.location.href;
  const check = () => {
    // The shared interval can outlive a torn-down document (navigation, tab
    // teardown); a detached window must not throw from the poll callback.
    if (!win.location) return;
    const href = win.location.href;
    if (href === lastHref) return;
    lastHref = href;
    for (const listener of Array.from(listeners)) {
      try {
        listener();
      } catch (error) {
        logger.error("[VK] navigation listener failed", error);
      }
    }
  };

  const history = win.history;
  const originalPush = history.pushState;
  const originalReplace = history.replaceState;
  const push: History["pushState"] = function (...args) {
    const result = originalPush.apply(history, args);
    check();
    return result;
  };
  const replace: History["replaceState"] = function (...args) {
    const result = originalReplace.apply(history, args);
    check();
    return result;
  };
  try {
    history.pushState = push;
    history.replaceState = replace;
  } catch {
    // Read-only methods do not prevent observation of the actual URL.
  }
  win.addEventListener("popstate", check);
  win.addEventListener("hashchange", check);
  win.addEventListener("pageshow", check);
  // Page-world JavaScript need not call isolated-world history wrappers.
  // One shared href read per tick covers that seam without DOM rescans.
  const timer = setInterval(check, URL_POLL_MS);

  return () => {
    clearInterval(timer);
    win.removeEventListener("popstate", check);
    win.removeEventListener("hashchange", check);
    win.removeEventListener("pageshow", check);
    if (history.pushState === push) history.pushState = originalPush;
    if (history.replaceState === replace) history.replaceState = originalReplace;
  };
}

/** Share one URL observer per content document; no competing patch flags. */
export function subscribeToNavigation(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const win = window;
  let observer = observers.get(win);
  if (!observer) {
    const listeners = new Set<() => void>();
    observer = { listeners, stop: observeNavigation(win, listeners) };
    observers.set(win, observer);
  }
  const subscription = () => listener();
  observer.listeners.add(subscription);
  const owner = observer;
  return () => {
    owner.listeners.delete(subscription);
    if (owner.listeners.size === 0 && observers.get(win) === owner) {
      owner.stop();
      observers.delete(win);
    }
  };
}
