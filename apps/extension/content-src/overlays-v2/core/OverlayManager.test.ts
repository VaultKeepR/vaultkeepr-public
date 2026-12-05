




import { describe, it, expect, beforeEach, vi } from "vitest";
import { overlayManager } from "./OverlayManager";
import type { OverlayKind } from "./types";

describe("OverlayManager", () => {
  beforeEach(() => {
    overlayManager.closeAll();
  });

  it("starts empty", () => {
    const s = overlayManager.getState();
    expect(s.active.size).toBe(0);
    expect(s.topmost).toBeNull();
    expect(s.topmostBySlot).toEqual({
      card: null,
      floater: null,
      banner: null,
      toast: null,
      block: null
    });
  });

  it("opens and closes an overlay", () => {
    overlayManager.open("toast", { props: { message: "hi" } });
    expect(overlayManager.isOpen("toast")).toBe(true);

    overlayManager.close("toast");
    expect(overlayManager.isOpen("toast")).toBe(false);
  });

  it("close() from a stale anchor cannot close the freshly anchored spec", () => {
    const oldAnchor = document.createElement("input");
    const freshAnchor = document.body.appendChild(document.createElement("input"));
    try {
      overlayManager.open("login", { props: { anchor: freshAnchor } });

      // Stale dismissable effect (pre-navigation anchor) must not close it.
      overlayManager.close("login", oldAnchor);
      expect(overlayManager.isOpen("login")).toBe(true);
      // ...and must not have marked the fresh anchor dismissed.
      expect(overlayManager.wasAnchorDismissed(freshAnchor)).toBe(false);

      // The spec's own anchor still closes it.
      overlayManager.close("login", freshAnchor);
      expect(overlayManager.isOpen("login")).toBe(false);
    } finally {
      freshAnchor.remove();
    }
  });

  it("navigation closes null-anchored and detached-anchor overlays, never a fresh connected-anchor re-open", () => {
    const fresh = document.body.appendChild(document.createElement("input"));
    const stale = document.body.appendChild(document.createElement("input"));
    try {
      overlayManager.open("login", { props: { anchor: fresh } });
      overlayManager.open("savePrompt", { props: { anchor: stale } });
      overlayManager.open("totp", {});

      // The route swap removes the old field; the URL poll then detects the
      // navigation AFTER the fresh field's re-open mounted.
      stale.remove();
      window.history.pushState({}, "", "/next-spa-route");

      expect(overlayManager.isOpen("savePrompt")).toBe(false);
      expect(overlayManager.isOpen("totp")).toBe(false);
      expect(overlayManager.isOpen("login")).toBe(true);
      // ...and the fresh anchor must not be marked dismissed.
      expect(overlayManager.wasAnchorDismissed(fresh)).toBe(false);
    } finally {
      fresh.remove();
      overlayManager.closeAll();
    }
  });

  it("open() refuses a spec anchored to a detached node (stale SPA icon)", () => {
    const detached = document.createElement("input"); // never appended
    overlayManager.open("login", { props: { anchor: detached }, bypassJustClosed: true });

    expect(overlayManager.isOpen("login")).toBe(false);
    // No spec was created, so no just-closed latch poisons the real re-open.
    expect(overlayManager.wasJustClosed("login")).toBe(false);

    // A connected anchor still opens (bypass or not).
    const connected = document.body.appendChild(document.createElement("input"));
    try {
      overlayManager.open("login", { props: { anchor: connected } });
      expect(overlayManager.isOpen("login")).toBe(true);
    } finally {
      connected.remove();
    }
  });

  it("justClosed suppresses the SAME anchor's re-open, never a different anchor's", () => {
    const a1 = document.body.appendChild(document.createElement("input"));
    const b1 = document.body.appendChild(document.createElement("input"));
    try {
      overlayManager.open("login", { props: { anchor: a1 } });
      overlayManager.close("login", a1); // spec self-destructs (detached anchor)
      expect(overlayManager.wasJustClosed("login")).toBe(true);

      // Same anchor: flapping, suppressed (non-bypass).
      overlayManager.open("login", { props: { anchor: a1 } });
      expect(overlayManager.isOpen("login")).toBe(false);

      // Different anchor: the SPA fresh field's re-open is legitimate.
      overlayManager.open("login", { props: { anchor: b1 } });
      expect(overlayManager.isOpen("login")).toBe(true);
    } finally {
      a1.remove();
      b1.remove();
    }
  });

  it("computes topmost by priority (phishing > login > toast)", () => {
    overlayManager.open("login", {});
    expect(overlayManager.getState().topmost).toBe("login");

    overlayManager.open("toast", { props: { message: "saved" } });

    expect(overlayManager.getState().topmost).toBe("login");

    overlayManager.open("phishing", { props: { reason: "bad" } });
    expect(overlayManager.getState().topmost).toBe("phishing");
  });

  it("computes topmostBySlot so overlays in different slots coexist (TOS + login)", () => {



    overlayManager.open("tos", { props: { url: "x", phase: "loading" } });
    overlayManager.open("login", {});

    const s = overlayManager.getState();

    expect(s.topmost).toBe("tos");

    expect(s.topmostBySlot.banner).toBe("tos");
    expect(s.topmostBySlot.card).toBe("login");
  });

  it("topmostBySlot is independent across slots (phishing + login + locked)", () => {
    overlayManager.open("phishing", {});
    overlayManager.open("login", {});
    overlayManager.open("locked", {});

    const s = overlayManager.getState();
    expect(s.topmostBySlot.banner).toBe("phishing");
    expect(s.topmostBySlot.card).toBe("login");
    expect(s.topmostBySlot.floater).toBe("locked");
    expect(s.topmostBySlot.toast).toBeNull();
    expect(s.topmost).toBe("phishing");
  });

  it("topmostBySlot picks the higher-priority overlay WITHIN a slot", () => {








    overlayManager.open("login", {});
    overlayManager.open("signup", {});

    const s = overlayManager.getState();
    expect(s.topmostBySlot.card).toBe("signup");
    expect(s.active.has("login")).toBe(false);
    expect(s.active.has("signup")).toBe(true);
  });

  it("stale-card eviction: opening a card overlay removes other card overlays from active", () => {





    overlayManager.open("signup", {});
    expect(overlayManager.isOpen("signup")).toBe(true);

    overlayManager.open("login", {});
    expect(overlayManager.isOpen("login")).toBe(true);
    expect(overlayManager.isOpen("signup")).toBe(false);
  });

  it("closeAll clears every slot", () => {
    overlayManager.open("tos", { props: { url: "x", phase: "loading" } });
    overlayManager.open("login", {});
    overlayManager.open("toast", { props: { message: "saved" } });
    expect(overlayManager.getState().active.size).toBe(3);

    overlayManager.closeAll();
    const s = overlayManager.getState();
    expect(s.active.size).toBe(0);
    expect(s.topmost).toBeNull();
    expect(s.topmostBySlot).toEqual({
      card: null,
      floater: null,
      banner: null,
      toast: null,
      block: null
    });
  });

  it("identical field attributes in separate forms do not share dismissal ownership", () => {
    let now = 10_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    const formA = document.createElement("form");
    const formB = document.createElement("form");
    const a = document.createElement("input");
    const b = document.createElement("input");
    a.type = b.type = "password";
    a.name = b.name = "password";
    a.className = b.className = "credential";
    formA.append(a);
    formB.append(b);
    document.body.append(formA, formB);
    try {
      overlayManager.open("login", { props: { anchor: a } });
      overlayManager.close("login");
      now += 1_001;
      expect(overlayManager.wasAnchorDismissed(a)).toBe(true);
      expect(overlayManager.wasAnchorDismissed(b)).toBe(false);
      overlayManager.open("login", { props: { anchor: b } });
      expect(overlayManager.isOpen("login")).toBe(true);
    } finally {
      clock.mockRestore();
      formA.remove();
      formB.remove();
    }
  });

  it("returns the spec with typed props", () => {
    overlayManager.open("toast", { props: { message: "saved", durationMs: 1500 } });
    const spec = overlayManager.get<{message: string;durationMs?: number;}>("toast");
    expect(spec?.props.message).toBe("saved");
    expect(spec?.props.durationMs).toBe(1500);
    expect(spec?.kind).toBe("toast");
    expect(spec?.slot).toBe("toast");
  });

  it("notifies subscribers on open and close", () => {
    const events: string[] = [];
    const unsub = overlayManager.subscribe((s) => {
      events.push(`top=${s.topmost ?? "null"}`);
    });

    overlayManager.open("toast", { props: { message: "x" } });
    overlayManager.open("locked", {});
    overlayManager.close("toast");

    expect(events).toEqual([
    "top=toast",
    "top=locked",
    "top=locked"]
    );

    unsub();
  });

  it("unsubscribe stops notifications", () => {
    let count = 0;
    const unsub = overlayManager.subscribe(() => count++);
    overlayManager.open("toast", { props: { message: "x" } });
    expect(count).toBe(1);
    unsub();
    overlayManager.open("locked", {});
    expect(count).toBe(1);
  });

  it("re-opening the same kind replaces props", () => {
    overlayManager.open("toast", { props: { message: "first" } });
    overlayManager.open("toast", { props: { message: "second" } });
    const spec = overlayManager.get<{message: string;}>("toast");
    expect(spec?.props.message).toBe("second");
    expect(overlayManager.isOpen("toast")).toBe(true);
  });

  it("closeAll empties the state", () => {
    overlayManager.open("login", {});
    overlayManager.open("locked", {});
    overlayManager.open("toast", { props: { message: "x" } });
    expect(overlayManager.getState().active.size).toBe(3);

    overlayManager.closeAll();
    expect(overlayManager.getState().active.size).toBe(0);
    expect(overlayManager.getState().topmost).toBeNull();
  });

  it("listener errors don't break the manager", () => {
    overlayManager.subscribe(() => {
      throw new Error("boom");
    });
    const spy = () => {};
    overlayManager.subscribe(spy);


    expect(() => overlayManager.open("toast", { props: { message: "x" } })).not.toThrow();
  });

  it.each<[OverlayKind, number]>([
  ["phishing", 100],
  ["locked", 80],
  ["tos", 70],
  ["savePrompt", 60],
  ["totp", 55],
  ["changePassword", 50],
  ["signup", 45],
  ["card", 40],
  ["identity", 40],
  ["login", 30],
  ["totpHint", 25],
  ["toast", 10]]
  )("%s has default priority %i", (kind, expected) => {
    overlayManager.open(kind, {});
    const spec = overlayManager.get(kind);
    expect(spec?.priority).toBe(expected);
  });






  describe("re-open suppression (just-closed guard)", () => {
    it("suppresses open() of the same kind within the default 800ms window", () => {
      overlayManager.open("login", {});
      overlayManager.close("login");
      expect(overlayManager.wasJustClosed("login")).toBe(true);

      overlayManager.open("login", {});
      expect(overlayManager.isOpen("login")).toBe(false);
    });

    it("re-opens the same kind after the 800ms window expires", async () => {
      overlayManager.open("login", {});
      overlayManager.close("login");

      await new Promise((r) => setTimeout(r, 850));
      overlayManager.open("login", {});
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("bypassJustClosed=true re-opens even within the window", () => {
      overlayManager.open("login", {});
      overlayManager.close("login");
      expect(overlayManager.wasJustClosed("login")).toBe(true);

      overlayManager.open("login", { bypassJustClosed: true });
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("suppression is per-kind — opening a different kind is not blocked", () => {
      overlayManager.open("login", {});
      overlayManager.close("login");
      expect(overlayManager.wasJustClosed("login")).toBe(true);
      expect(overlayManager.wasJustClosed("signup")).toBe(false);


      overlayManager.open("signup", {});
      expect(overlayManager.isOpen("signup")).toBe(true);
    });

    it("successful open() clears the just-closed marker for that kind", () => {
      overlayManager.open("login", {});
      overlayManager.close("login");

      overlayManager.open("login", { bypassJustClosed: true });


      expect(overlayManager.wasJustClosed("login")).toBe(false);
    });

    it("closeAll clears the just-closed markers (clean-slate path)", () => {
      overlayManager.open("login", {});
      overlayManager.close("login");
      expect(overlayManager.wasJustClosed("login")).toBe(true);

      overlayManager.closeAll();
      expect(overlayManager.wasJustClosed("login")).toBe(false);


      overlayManager.open("login", {});
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("wasJustClosed is false for kinds that were never closed", () => {
      expect(overlayManager.wasJustClosed("login")).toBe(false);
    });

    it("__resetJustClosed clears the marker for one or all kinds", () => {
      overlayManager.open("login", {});
      overlayManager.close("login");
      overlayManager.open("signup", {});
      overlayManager.close("signup");

      overlayManager.__resetJustClosed("login");
      expect(overlayManager.wasJustClosed("login")).toBe(false);
      expect(overlayManager.wasJustClosed("signup")).toBe(true);

      overlayManager.__resetJustClosed();
      expect(overlayManager.wasJustClosed("signup")).toBe(false);
    });

    it("wasJustClosed respects the custom withinMs window", () => {
      overlayManager.open("login", {});
      overlayManager.close("login");

      expect(overlayManager.wasJustClosed("login", 0)).toBe(false);

      expect(overlayManager.wasJustClosed("login", 800)).toBe(true);
    });
  });
});