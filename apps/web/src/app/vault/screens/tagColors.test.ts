import { describe, it, expect } from "vitest";
import { getTagColor } from "./tagColors";

describe("getTagColor", () => {
  it("is stable per tag", () => {
    expect(getTagColor("crypto")).toEqual(getTagColor("crypto"));
  });

  it("matches the extension palette hash for known tags", () => {
    expect(getTagColor("email").text).toBe("#8b5cf6");
    expect(getTagColor("crypto").text).toBe("#f97316");
  });

  it("returns the first palette color for empty tags", () => {
    expect(getTagColor("").text).toBe("#3b82f6");
  });

  it("keeps distinct colors across tags", () => {
    const colors = new Set(["other", "email", "crypto", "banking"].map((t) => getTagColor(t).text));
    expect(colors.size).toBeGreaterThan(1);
  });
});
