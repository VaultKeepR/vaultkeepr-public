import { describe, it, expect } from "vitest";
import { sanitizeForChromeMessage } from "../../popup-src/src/lib/serialize.js";

describe("sanitizeForChromeMessage (popup)", () => {
  it("passes through primitives", () => {
    expect(sanitizeForChromeMessage("hello")).toBe("hello");
    expect(sanitizeForChromeMessage(42)).toBe(42);
    expect(sanitizeForChromeMessage(true)).toBe(true);
  });

  it("passes through null and undefined", () => {
    expect(sanitizeForChromeMessage(null)).toBeNull();
    expect(sanitizeForChromeMessage(undefined)).toBeUndefined();
  });

  it("removes functions", () => {
    const obj = { a: 1, fn: () => {} };
    expect(sanitizeForChromeMessage(obj)).toEqual({ a: 1 });
  });

  it("removes symbols", () => {
    const obj = { a: 1, sym: Symbol("test") };
    expect(sanitizeForChromeMessage(obj)).toEqual({ a: 1 });
  });

  it("converts BigInt to string", () => {
    const obj = { val: BigInt(123) };
    expect(sanitizeForChromeMessage(obj)).toEqual({ val: "123" });
  });

  it("handles circular references", () => {
    const obj: any = { a: 1 };
    obj.self = obj;
    const result = sanitizeForChromeMessage(obj);
    expect(result).toEqual({ a: 1 });
  });

  it("handles nested objects", () => {
    const obj = { a: { b: { c: 1 } } };
    expect(sanitizeForChromeMessage(obj)).toEqual({ a: { b: { c: 1 } } });
  });

  it("handles arrays", () => {
    const obj = { arr: [1, 2, 3] };
    expect(sanitizeForChromeMessage(obj)).toEqual({ arr: [1, 2, 3] });
  });
});