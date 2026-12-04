import { describe, it, expect, beforeEach } from "vitest";
import {
  assertPointerWriteAllowed,
  getCachedPointerState,
  PointerWriteRefusedError,
  pointerWriteAllowed,
  setCachedPointerState } from
"./passageWriteGuard";

describe("pointerWriteAllowed (keyPassage.ts rule)", () => {
  it("a device with the account key writes whatever the cached pointer says", () => {
    for (const pointer of ["none", "active", "moved", null] as const) {
      expect(pointerWriteAllowed({ hasSecretKey: true, pointer })).toBe(true);
    }
  });

  it("a key-less device writes while its pointer is active (passage still possible)", () => {
    expect(pointerWriteAllowed({ hasSecretKey: false, pointer: "active" })).toBe(true);
  });

  it("a key-less device is refused when the pointer has moved (pair required)", () => {
    expect(pointerWriteAllowed({ hasSecretKey: false, pointer: "moved" })).toBe(false);
  });

  it("a key-less device is refused when there is no pointer (join or create)", () => {
    expect(pointerWriteAllowed({ hasSecretKey: false, pointer: "none" })).toBe(false);
  });

  it("a key-less device is refused when the pointer state is unknown (fail closed)", () => {
    expect(pointerWriteAllowed({ hasSecretKey: false, pointer: null })).toBe(false);
  });
});

describe("pointer state cache", () => {
  beforeEach(() => setCachedPointerState(null));

  it("is unknown until a passage read sets it", () => {
    expect(getCachedPointerState()).toBeNull();
  });

  it("keeps the last state read, and can be reset to unknown", () => {
    setCachedPointerState("active");
    expect(getCachedPointerState()).toBe("active");
    setCachedPointerState(null);
    expect(getCachedPointerState()).toBeNull();
  });
});

describe("assertPointerWriteAllowed", () => {
  beforeEach(() => setCachedPointerState(null));

  it("refuses a key-less write while the pointer is unknown, with PointerWriteRefusedError", () => {
    expect(() => assertPointerWriteAllowed(false)).toThrow(PointerWriteRefusedError);
  });

  it("lets a key-less write through once the cached pointer is active", () => {
    setCachedPointerState("active");
    expect(() => assertPointerWriteAllowed(false)).not.toThrow();
  });

  it("refuses a key-less write once the cached pointer is moved", () => {
    setCachedPointerState("moved");
    expect(() => assertPointerWriteAllowed(false)).toThrow(PointerWriteRefusedError);
  });

  it("never blocks a device with the account key, whatever the cache holds", () => {
    expect(() => assertPointerWriteAllowed(true)).not.toThrow();
    setCachedPointerState("moved");
    expect(() => assertPointerWriteAllowed(true)).not.toThrow();
  });

  it("the refusal keeps its class and name (instanceof works after the throw)", () => {
    let caught: unknown = null;
    try {
      assertPointerWriteAllowed(false);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(PointerWriteRefusedError);
    expect((caught as Error).name).toBe("PointerWriteRefusedError");
  });
});
