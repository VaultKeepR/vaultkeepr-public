import { describe, it, expect } from "vitest";
import { sanitizeForChromeMessage } from "./serialize";

describe("sanitizeForChromeMessage", () => {
  it("passes through primitives", () => {
    expect(sanitizeForChromeMessage("hello")).toBe("hello");
    expect(sanitizeForChromeMessage(42)).toBe(42);
    expect(sanitizeForChromeMessage(true)).toBe(true);
  });

  it("passes through null and undefined", () => {
    expect(sanitizeForChromeMessage(null)).toBeNull();
    expect(sanitizeForChromeMessage(undefined)).toBeUndefined();
  });

  it("serializes plain objects", () => {
    expect(sanitizeForChromeMessage({ a: 1, b: "two" })).toEqual({ a: 1, b: "two" });
  });

  it("converts BigInt to string", () => {
    const input = { val: BigInt(123) };
    expect(sanitizeForChromeMessage(input)).toEqual({ val: "123" });
  });

  it("removes functions", () => {
    const input = { fn: () => {}, keep: "yes" };
    expect(sanitizeForChromeMessage(input)).toEqual({ keep: "yes" });
  });

  it("removes symbols", () => {
    const input = { sym: Symbol("test"), keep: 1 };
    expect(sanitizeForChromeMessage(input)).toEqual({ keep: 1 });
  });

  it("handles circular references", () => {
    const a: any = { x: 1 };
    a.self = a;
    const result = sanitizeForChromeMessage(a);
    expect(result.x).toBe(1);
    expect(result.self).toBeUndefined();
  });

  it("handles nested objects", () => {
    const input = { level1: { level2: { val: "deep" } } };
    expect(sanitizeForChromeMessage(input)).toEqual(input);
  });

  it("handles arrays", () => {
    expect(sanitizeForChromeMessage([1, 2, 3])).toEqual([1, 2, 3]);
  });

  it("handles Date objects (serialized as string)", () => {
    const d = new Date("2024-01-01");
    const result = sanitizeForChromeMessage({ date: d });
    expect(typeof result.date).toBe("string");
  });
});