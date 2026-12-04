


import { describe, it, expect } from "vitest";

describe("sanitizeSvg.ts", () => {
  it("returns empty string for non-SVG input", async () => {
    const { sanitizeSvg } = await import("../../popup-src/src/utils/sanitizeSvg");
    expect(sanitizeSvg("")).toBe("");
    expect(sanitizeSvg("hello")).toBe("");
    expect(sanitizeSvg("<p>not svg</p>")).toBe("");
  });

  it("returns empty string for malformed SVG", async () => {
    const { sanitizeSvg } = await import("../../popup-src/src/utils/sanitizeSvg");
    expect(sanitizeSvg("<svg><<</svg>")).toBe("");
  });

  it("sanitizes a valid SVG with allowed tags", async () => {
    const { sanitizeSvg } = await import("../../popup-src/src/utils/sanitizeSvg");
    const input = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><rect x="0" y="0" width="100" height="100" fill="red"/><circle cx="50" cy="50" r="25" fill="blue"/></svg>`;
    const result = sanitizeSvg(input);
    expect(result).toContain("<svg");
    expect(result).toContain("<rect");
    expect(result).toContain("<circle");
  });

  it("removes script tags", async () => {
    const { sanitizeSvg } = await import("../../popup-src/src/utils/sanitizeSvg");
    const input = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert('xss')</script><rect width="10" height="10"/></svg>`;
    const result = sanitizeSvg(input);
    expect(result).not.toContain("<script>");
    expect(result).toContain("<rect");
  });

  it("removes event handler attributes", async () => {
    const { sanitizeSvg } = await import("../../popup-src/src/utils/sanitizeSvg");
    const input = `<svg xmlns="http://www.w3.org/2000/svg"><rect onclick="alert(1)" width="10" height="10"/></svg>`;
    const result = sanitizeSvg(input);
    expect(result).not.toContain("onclick");
  });

  it("removes non-SVG tags like div, img, iframe", async () => {
    const { sanitizeSvg } = await import("../../popup-src/src/utils/sanitizeSvg");
    const input = `<svg xmlns="http://www.w3.org/2000/svg"><div>text</div><img src="x"/><iframe src="y"/></svg>`;
    const result = sanitizeSvg(input);
    expect(result).not.toContain("<div>");
    expect(result).not.toContain("<img");
    expect(result).not.toContain("<iframe");
  });

  it("preserves allowed attributes like fill, stroke, d", async () => {
    const { sanitizeSvg } = await import("../../popup-src/src/utils/sanitizeSvg");
    const input = `<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 10" fill="red" stroke="blue" stroke-width="2"/></svg>`;
    const result = sanitizeSvg(input);
    expect(result).toContain('d="M0 0L10 10"');
    expect(result).toContain('fill="red"');
    expect(result).toContain('stroke="blue"');
  });

  it("removes disallowed attributes", async () => {
    const { sanitizeSvg } = await import("../../popup-src/src/utils/sanitizeSvg");
    const input = `<svg xmlns="http://www.w3.org/2000/svg"><rect data-evil="true" width="10" height="10"/></svg>`;
    const result = sanitizeSvg(input);
    expect(result).not.toContain("data-evil");
  });

  it("handles SVG with nested groups", async () => {
    const { sanitizeSvg } = await import("../../popup-src/src/utils/sanitizeSvg");
    const input = `<svg xmlns="http://www.w3.org/2000/svg"><g transform="translate(10,10)"><rect width="50" height="50"/></g></svg>`;
    const result = sanitizeSvg(input);
    expect(result).toContain("<g");
    expect(result).toContain("<rect");
  });
});