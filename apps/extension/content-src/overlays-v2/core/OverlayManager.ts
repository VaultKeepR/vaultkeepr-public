










import { logger } from "@vaultkeepr/logger";
import { subscribeToNavigation } from "../../navigation-events";
import type {
  OverlayKind,
  OverlayOpenOptions,
  OverlaySlot,
  OverlaySpec,
  OverlayState } from
"./types";

export type OverlayListener = (state: OverlayState) => void;

const DEFAULT_PRIORITY: Record<OverlayKind, number> = {
  phishing: 100,
  locked: 80,
  tos: 70,
  savePrompt: 60,
  totp: 55,
  changePassword: 50,
  signup: 45,
  card: 40,
  identity: 40,
  generate: 35,
  login: 30,
  totpHint: 25,
  toast: 10,
  phishingBlock: 200,
  passkey: 30
};










const DEFAULT_JUST_CLOSED_SUPPRESS_MS = 800;

class OverlayManagerImpl {
  private _state: OverlayState = {
    active: new Map(),
    topmost: null,
    topmostBySlot: {
      card: null,
      floater: null,
      banner: null,
      toast: null,
      block: null
    }
  };

  private _listeners = new Set<OverlayListener>();
  private _requests = new Map<OverlayKind, symbol>();

  /** A request owns its slot until replaced, closed or navigation clears it. */
  beginRequest(kind: OverlayKind): () => boolean {
    this.installDismissListeners();
    if (getSlot(kind) === "card") {
      for (const otherKind of this._requests.keys()) {
        if (otherKind !== kind && getSlot(otherKind) === "card") {
          this._requests.delete(otherKind);
        }
      }
    }
    const token = Symbol(kind);
    this._requests.set(kind, token);
    return () => this._requests.get(kind) === token;
  }







  private _justClosedAt: Partial<Record<OverlayKind, number>> = {};
  // The anchor of the last closed spec: the just-closed suppression is
  // anti-flapping for the SAME anchor; a different anchor opening 30ms later
  // is a legitimate re-open (SPA swap: stale spec dies, fresh field opens).
  private _justClosedAnchor: Partial<Record<OverlayKind, HTMLElement | null>> = {};







  private _dismissedAnchors = new WeakMap<HTMLElement, number>();
  private _dismissDocument: Document | null = null;
  private _uninstallDismissListeners: (() => void) | null = null;


  rememberAnchorDismissed(anchor: HTMLElement | null | undefined): void {
    if (!anchor) return;
    this._dismissedAnchors.set(anchor, Date.now());
  }


  // A trusted user pointerdown on a site field is explicit intent to see the
  // picker again (e.g. switching accounts right after a fill or after an SPA
  // navigation): lift the post-fill anchor latch for that field only.
  clearAnchorDismissal(anchor: HTMLElement | null | undefined): void {
    if (!anchor) return;
    this._dismissedAnchors.delete(anchor);
  }

  wasAnchorDismissed(anchor: HTMLElement | null | undefined, withinMs = 30_000): boolean {
    if (!anchor) return false;
    const at = this._dismissedAnchors.get(anchor);
    if (at === undefined) return false;
    return Date.now() - at < withinMs;
  }




  private installDismissListeners(): void {
    if (typeof document === "undefined" || this._dismissDocument === document) return;
    this._uninstallDismissListeners?.();
    const doc = document;
    const onVisibility = () => {
      if (doc.visibilityState === "hidden") this.closeAll();
    };
    doc.addEventListener("visibilitychange", onVisibility);
    const unsubscribe = subscribeToNavigation(() => {
      // The URL poll can fire up to URL_POLL_MS after the pushState — i.e.
      // AFTER the debounced re-open on the fresh SPA field mounted. Wiping
      // everything then killed the legitimate re-open silently (no close
      // stamp): close only what the navigation made stale — null-anchored
      // overlays and specs whose anchor the route swap removed.
      for (const [kind, spec] of Array.from(this._state.active)) {
        const specAnchor = (spec.props as {anchor?: HTMLElement | null;} | undefined)?.anchor;
        if (!specAnchor || !specAnchor.isConnected) this.close(kind, specAnchor ?? undefined);
      }
      this.__resetJustClosed();
    });
    this._dismissDocument = doc;
    this._uninstallDismissListeners = () => {
      doc.removeEventListener("visibilitychange", onVisibility);
      unsubscribe();
    };
  }

  getState(): OverlayState {
    return this._state;
  }


















  open<TProps = unknown>(
  kind: OverlayKind,
  options: OverlayOpenOptions<TProps> = {},
  request?: () => boolean)
  : void {

    this.installDismissListeners();
    if (request && !request()) return;
    if (!request) this._requests.delete(kind);
    const anchor = (options.props as {anchor?: HTMLElement | null;} | undefined)?.anchor;
    // justClosed is anti-flapping for the SAME anchor. A different anchor
    // opening inside the window is a legitimate re-open: on SPA swaps the
    // stale spec (pre-navigation anchor) self-destructs ~40-110ms in and
    // must not poison the fresh field's debounced open.
    const closedAnchor = this._justClosedAnchor[kind];
    if (!options.bypassJustClosed && this.wasJustClosed(kind)
      && (anchor == null || closedAnchor == null || anchor === closedAnchor)) {
      return;
    }
    if (!options.bypassJustClosed && anchor && this.wasAnchorDismissed(anchor)) {
      return;
    }
    // A spec anchored to a detached node self-destructs: useDismissable closes
    // it ~40ms in (!isConnected) and justClosed then suppresses the real
    // re-open for the fresh field. Stale inline icons survive SPA swaps and
    // re-open with the pre-navigation field (bypass skips the latch above),
    // so refuse here — never anchor a picker to a disconnected node.
    if (anchor && !anchor.isConnected) {
      return;
    }
    // DIAG(spa-picker): temporary — who opens the login spec, with which anchor.
    try {
      if (kind === "login" && typeof document !== "undefined" && document.documentElement) {
        document.documentElement.setAttribute("data-vk-sdiag-open2", JSON.stringify({
          anchor: anchor?.id || anchor?.tagName || null,
          connected: anchor ? anchor.isConnected : null,
          bypass: options.bypassJustClosed ? 1 : 0,
          t: Date.now(),
          s: String(new Error("diag").stack).split("\n").slice(2, 7).join(" | ").slice(0, 400)
        }));
      }
    } catch {}
    const priority = options.priority ?? DEFAULT_PRIORITY[kind];
    const spec: OverlaySpec<TProps> = {
      kind,
      slot: getSlot(kind),
      props: (options.props ?? {} as TProps) as TProps,
      position: options.position,
      priority,
      openedAt: Date.now(),


      sourceFrameId: (options.props as {sourceFrameId?: number | null;} | undefined)?.
      sourceFrameId ?? null
    };









    if (getSlot(kind) === "card") {
      for (const otherKind of this._requests.keys()) {
        if (otherKind !== kind && getSlot(otherKind) === "card") {
          this._requests.delete(otherKind);
        }
      }
      for (const [otherKind] of Array.from(this._state.active)) {
        if (otherKind !== kind && getSlot(otherKind) === "card") {
          this._state.active.delete(otherKind);
        }
      }
    }

    this._state.active.set(kind, spec as OverlaySpec<unknown>);
    this._state.topmost = this.computeTopmost();
    this._state.topmostBySlot = this.computeTopmostBySlot();




    this._justClosedAt[kind] = undefined;
    this.emit();
  }


  close(kind: OverlayKind, fromAnchor?: HTMLElement | null): void {
    // Identity guard: a dismissable effect outliving its component (React
    // runs the unmount cleanup after the mutation that detached the old
    // SPA anchor) must only close the spec it was anchored to — never the
    // freshly opened one, and never mark the fresh anchor dismissed.
    const activeAnchor = (this._state.active.get(kind)?.props as {anchor?: HTMLElement | null;} | undefined)?.anchor;
    // DIAG(spa-picker): temporary — name the closing caller on the evidence snapshot.
    try {
      if (kind === "login" && typeof document !== "undefined" && document.documentElement) {
        document.documentElement.setAttribute("data-vk-sdiag-close", JSON.stringify({
          from: fromAnchor?.id || fromAnchor?.tagName || null,
          active: activeAnchor?.id || activeAnchor?.tagName || null,
          connected: activeAnchor ? activeAnchor.isConnected : null,
          at: this._state.active.get(kind)?.openedAt ?? null,
          t: Date.now(),
          s: String(new Error("diag").stack).split("\n").slice(2, 8).join(" | ").slice(0, 500)
        }));
      }
    } catch {}
    if (fromAnchor && activeAnchor && fromAnchor !== activeAnchor) return;

    this._requests.delete(kind);
    if (!this._state.active.has(kind)) return;


    const spec = this._state.active.get(kind);
    const anchor = (spec?.props as {anchor?: HTMLElement | null;} | undefined)?.anchor;
    if (anchor) this.rememberAnchorDismissed(anchor);
    this._state.active.delete(kind);
    this._state.topmost = this.computeTopmost();
    this._state.topmostBySlot = this.computeTopmostBySlot();



    this._justClosedAt[kind] = Date.now();
    this._justClosedAnchor[kind] = anchor ?? null;
    this.emit();
  }







  wasJustClosed(kind: OverlayKind, withinMs: number = DEFAULT_JUST_CLOSED_SUPPRESS_MS): boolean {
    const at = this._justClosedAt[kind];
    if (!at) return false;
    return Date.now() - at < withinMs;
  }







  __resetJustClosed(kind?: OverlayKind): void {
    if (kind) {
      this._justClosedAt[kind] = undefined;
      this._justClosedAnchor[kind] = undefined;
    } else {
      this._justClosedAt = {};
      this._justClosedAnchor = {};
    }
  }


  closeAll(): void {
    this._requests.clear();





    this._justClosedAt = {};
    this._justClosedAnchor = {};





    this._dismissedAnchors = new WeakMap();
    if (this._state.active.size === 0) return;
    this._state.active.clear();
    this._state.topmost = null;
    this._state.topmostBySlot = {
      card: null,
      floater: null,
      banner: null,
      toast: null,
      block: null
    };
    this.emit();
  }

  isOpen(kind: OverlayKind): boolean {
    return this._state.active.has(kind);
  }

  get<TProps = unknown>(kind: OverlayKind): OverlaySpec<TProps> | null {
    return this._state.active.get(kind) as OverlaySpec<TProps> ?? null;
  }





  subscribe(listener: OverlayListener): () => void {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }


  private computeTopmost(): OverlayKind | null {
    let best: OverlayKind | null = null;
    let bestPriority = -Infinity;
    for (const [kind, spec] of this._state.active) {
      if (spec.priority > bestPriority) {
        bestPriority = spec.priority;
        best = kind;
      }
    }
    return best;
  }







  private computeTopmostBySlot(): Record<OverlaySlot, OverlayKind | null> {
    const result: Record<OverlaySlot, OverlayKind | null> = {
      card: null,
      floater: null,
      banner: null,
      toast: null,
      block: null
    };
    const bestPriority: Record<OverlaySlot, number> = {
      card: -Infinity,
      floater: -Infinity,
      banner: -Infinity,
      toast: -Infinity,
      block: -Infinity
    };
    for (const [, spec] of this._state.active) {
      if (spec.priority > bestPriority[spec.slot]) {
        bestPriority[spec.slot] = spec.priority;
        result[spec.slot] = spec.kind;
      }
    }
    return result;
  }

  private emit(): void {
    for (const l of this._listeners) {
      try {
        l(this._state);
      } catch (err) {

        if (typeof console !== "undefined") logger.error(err);
      }
    }
  }
}

function getSlot(kind: OverlayKind): OverlaySpec["slot"] {
  switch (kind) {
    case "toast":
      return "toast";
    case "tos":
    case "phishing":
    case "totpHint":
      return "banner";
    case "phishingBlock":
      return "block";
    case "locked":
    case "totp":
    case "savePrompt":
    case "passkey":
      return "floater";
    case "login":
    case "signup":
    case "changePassword":
    case "card":
    case "identity":
    case "generate":
      return "card";
  }
}

export const overlayManager = new OverlayManagerImpl();