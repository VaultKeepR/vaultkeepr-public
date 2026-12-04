import { describe, it, expect, beforeEach } from "vitest";
import { assertCanWrite, canWriteNow, setCachedPointerState } from "./writeGate";

describe("write gate", () => {
  beforeEach(() => setCachedPointerState(undefined));

  it("lets a device that holds the account key write, whatever the cached state", () => {
    expect(canWriteNow(true)).toBe(true);
  });

  it("refuses a key-less device whose pointer state is unknown", () => {
    expect(canWriteNow(false)).toBe(false);
  });

  it("lets a key-less device write while the account has not moved", () => {
    setCachedPointerState("active");
    expect(canWriteNow(false)).toBe(true);
  });

  it("refuses a key-less device once the pointer has moved", () => {
    setCachedPointerState("moved");
    expect(canWriteNow(false)).toBe(false);
  });

  it("refuses a key-less device with no pointer", () => {
    setCachedPointerState("none");
    expect(canWriteNow(false)).toBe(false);
  });

  it("throws the read-only error when a write is refused", () => {
    expect(() => assertCanWrite(false)).toThrow("Lecture seule");
  });

  it("does not throw for a device with the account key", () => {
    expect(() => assertCanWrite(true)).not.toThrow();
  });
});
