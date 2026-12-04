// Firefox X-ray: events constructed inside the content-script compartment make
// the page's own delegated listeners crash (React 19 reads fiber expandos off
// the target: "Permission denied to access property"). Build fill events in
// the page world when it is reachable (Firefox wrappedJSObject); Chrome and
// plain jsdom keep the local constructors.
export type FillEventInit = EventInit & { inputType?: string; data?: string | null; key?: string };

export function newFillEvent(type: string, init: FillEventInit): Event | null {
  const pageWindow = (window as unknown as { wrappedJSObject?: unknown }).wrappedJSObject as (Window & Record<string, unknown>) | undefined;
  if (!pageWindow) return null;
  try {
    const wantsInput = init.inputType !== undefined || init.data !== undefined;
    const wantsKey = init.key !== undefined;
    const ctorName = wantsInput ? "InputEvent" : wantsKey ? "KeyboardEvent" : "Event";
    const ctor = (pageWindow as Record<string, unknown>)[ctorName];
    if (typeof ctor !== "function") return null;
    const cloneInto = (globalThis as unknown as { cloneInto?: (value: unknown, scope: unknown) => unknown }).cloneInto;
    const initForPage = typeof cloneInto === "function" ? cloneInto(init, pageWindow) : init;
    return new (ctor as new (type: string, init?: unknown) => Event)(type, initForPage);
  } catch {
    return null;
  }
}

export function dispatchFillEvent(target: EventTarget, type: string, init: FillEventInit = { bubbles: true }): boolean {
  const wantsInput = init.inputType !== undefined || init.data !== undefined;
  const wantsKey = init.key !== undefined;
  try {
    const event = newFillEvent(type, init) ??
      (wantsInput ? new InputEvent(type, init as InputEventInit) :
        wantsKey ? new KeyboardEvent(type, init as KeyboardEventInit) :
          new Event(type, init));
    target.dispatchEvent(event);
    return !event.defaultPrevented;
  } catch (_) {
    try { target.dispatchEvent(new Event(type, { bubbles: true })); } catch (_) {}
    return true;
  }
}
