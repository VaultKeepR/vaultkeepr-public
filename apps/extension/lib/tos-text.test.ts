import { describe, expect, it } from "vitest";
import { readableArticleText } from "./tos-text";

describe("readableArticleText", () => {
  it("keeps a heading and the paragraph after it apart", () => {
    const html =
      "<h3>Third-party services</h3><p>The Service relies on third parties.</p>" +
      "<h3>Changes</h3><p>We may modify the Service.</p>";
    const out = readableArticleText(html);
    expect(out).not.toMatch(/servicesThe/);
    expect(out).not.toMatch(/changesWe/);
    expect(out).toContain("Third-party services The Service relies on third parties.");
    expect(out).toContain("Changes We may modify the Service.");
  });

  it("separates list items and collapses whitespace", () => {
    const out = readableArticleText("<ol><li>First  point.</li><li>Second point.</li></ol>");
    expect(out).toBe("First point. Second point.");
  });
});
