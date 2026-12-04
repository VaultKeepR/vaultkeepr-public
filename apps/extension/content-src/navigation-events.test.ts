import { afterEach, beforeEach, expect, it, vi } from "vitest";

const nativePushState = window.history.pushState;
const nativeReplaceState = window.history.replaceState;
const cleanups: Array<() => void> = [];

beforeEach(() => {
  vi.resetModules();
  window.history.pushState = nativePushState;
  window.history.replaceState = nativeReplaceState;
  nativeReplaceState.call(window.history, {}, "", "/login");
  vi.useFakeTimers();
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  window.history.pushState = nativePushState;
  window.history.replaceState = nativeReplaceState;
});

it.each(["cache-first", "manager-first"] as const)(
  "URL changes notify the cache owner and manager in %s subscription order",
  async (order) => {
    const { subscribeToNavigation } = await import("./navigation-events");
    const { overlayManager } = await import("./overlays-v2/core/OverlayManager");
    const { prewarmEntriesCache, getCachedEntriesSync, invalidateEntriesCache } = await import("./entries-cache");
    const cacheOwner = vi.fn(() => invalidateEntriesCache());
    if (order === "cache-first") cleanups.push(subscribeToNavigation(cacheOwner));
    overlayManager.open("login", {});
    if (order === "manager-first") cleanups.push(subscribeToNavigation(cacheOwner));
    prewarmEntriesCache([{ id: "synthetic-entry" }], false);

    // State-only changes are not navigation and must not close the picker.
    window.history.replaceState({ stateOnly: true }, "", window.location.href);
    expect(cacheOwner).not.toHaveBeenCalled();
    expect(overlayManager.isOpen("login")).toBe(true);
    expect(getCachedEntriesSync()).not.toBeNull();

    window.history.pushState({}, "", "/next?step=2");
    expect(cacheOwner).toHaveBeenCalledTimes(1);
    expect(overlayManager.isOpen("login")).toBe(false);
    expect(getCachedEntriesSync()).toBeNull();
    expect((window.history as History & { __vkPatched?: boolean }).__vkPatched).toBeUndefined();
    vi.advanceTimersByTime(1_000);
    expect(cacheOwner).toHaveBeenCalledTimes(1);
  }
);

it("observes page-world URL changes that bypass wrappers with a single lightweight poll", async () => {
  const { subscribeToNavigation } = await import("./navigation-events");
  const first = vi.fn();
  const second = vi.fn();
  const unsubscribeFirst = subscribeToNavigation(first);
  const unsubscribeSecond = subscribeToNavigation(second);
  cleanups.push(unsubscribeFirst, unsubscribeSecond);
  expect(vi.getTimerCount()).toBe(1);

  nativePushState.call(window.history, {}, "", "/page-world#/step");
  expect(first).not.toHaveBeenCalled();
  vi.advanceTimersByTime(300);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  expect(first).toHaveBeenCalledTimes(1);

  unsubscribeFirst();
  nativeReplaceState.call(window.history, {}, "", "/another-page");
  vi.advanceTimersByTime(300);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(2);
  unsubscribeSecond();
  expect(vi.getTimerCount()).toBe(0);
  expect(window.history.pushState).toBe(nativePushState);
  expect(window.history.replaceState).toBe(nativeReplaceState);
});
