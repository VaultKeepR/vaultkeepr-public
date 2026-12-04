import { describe, it, expect } from "vitest";
import { getTagColor, getTagHexColor, TAG_COLORS } from "./tags";

describe("getTagColor", () => {
  it("returns a TagColor with bg, text, border", () => {
    const c = getTagColor("banking");
    expect(c).toHaveProperty("bg");
    expect(c).toHaveProperty("text");
    expect(c).toHaveProperty("border");
  });

  it("returns deterministic colors for same tag", () => {
    expect(getTagColor("social")).toEqual(getTagColor("social"));
  });

  it("returns first color for empty tag", () => {
    const c = getTagColor("");
    expect(c.text).toBe("#3b82f6");
  });

  it("different tags can produce different colors", () => {
    const colors = new Set(
      ["banking", "social", "email", "gaming", "crypto", "travel"].map(
        (t) => getTagColor(t).text
      )
    );

    expect(colors.size).toBeGreaterThanOrEqual(3);
  });
});

describe("getTagHexColor", () => {
  it("returns just the hex text color", () => {
    const hex = getTagHexColor("social");
    expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("matches getTagColor().text", () => {
    expect(getTagHexColor("banking")).toBe(getTagColor("banking").text);
  });
});

describe("TAG_COLORS", () => {
  it("has 16 named tags", () => {
    expect(Object.keys(TAG_COLORS)).toHaveLength(16);
  });

  it("all values are valid hex colors", () => {
    for (const [, color] of Object.entries(TAG_COLORS)) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("includes expected tags", () => {
    expect(TAG_COLORS.banking).toBe("#f59e0b");
    expect(TAG_COLORS.social).toBe("#3b82f6");
    expect(TAG_COLORS.email).toBe("#8b5cf6");
    expect(TAG_COLORS.crypto).toBe("#a855f7");
  });
});