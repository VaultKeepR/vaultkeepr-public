import { describe, it, expect } from "vitest";
import { getTagColor, getTagHexColor, TAG_COLORS } from "../../popup-src/src/lib/tags.js";


describe("getTagColor", () => {
  it("returns a TagColor object with bg, text, border", () => {
    const color = getTagColor("banking");
    expect(color).toHaveProperty("bg");
    expect(color).toHaveProperty("text");
    expect(color).toHaveProperty("border");
  });

  it("returns first color for empty string", () => {
    const color = getTagColor("");
    expect(color.text).toBe("#3b82f6");
  });

  it("returns consistent color for same input", () => {
    const c1 = getTagColor("mytag");
    const c2 = getTagColor("mytag");
    expect(c1.text).toBe(c2.text);
  });

  it("returns different colors for different inputs (likely)", () => {
    const c1 = getTagColor("aaa");
    const c2 = getTagColor("zzz");

    expect(c1.text).not.toBe(c2.text);
  });

  it("always returns a valid color from palette", () => {
    const palette = [
    "#3b82f6", "#10b981", "#f59e0b", "#ef4444",
    "#8b5cf6", "#ec4899", "#06b6d4", "#f97316"];

    for (const tag of ["test", "hello", "world", "banking", "social"]) {
      expect(palette).toContain(getTagColor(tag).text);
    }
  });
});


describe("getTagHexColor", () => {
  it("returns a hex string", () => {
    const hex = getTagHexColor("test");
    expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });
});


describe("TAG_COLORS", () => {
  it("has predefined colors for common categories", () => {
    expect(TAG_COLORS.banking).toBeDefined();
    expect(TAG_COLORS.social).toBeDefined();
    expect(TAG_COLORS.email).toBeDefined();
    expect(TAG_COLORS.shopping).toBeDefined();
    expect(TAG_COLORS.dev).toBeDefined();
  });

  it("all values are valid hex colors", () => {
    for (const [key, value] of Object.entries(TAG_COLORS)) {
      expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});