import { describe, expect, it } from "vitest";
import { isValidBlogSlug, resolveContainedPostPath, resolveRepoPostPath } from "./blogPaths";

describe("blog path containment", () => {
  it("accepts a normal slug inside the blog directory", () => {
    const resolved = resolveContainedPostPath("/srv/blog", "valid-slug-1");
    expect(resolved).toBe("/srv/blog/valid-slug-1.mdx");
  });

  it("rejects traversal, separators and empty slugs", () => {
    for (const bad of ["", "../secret", "..", "a/b", "a\\b", "a.mdx", "UPPER", "a b"]) {
      expect(isValidBlogSlug(bad), bad).toBe(false);
      expect(resolveContainedPostPath("/srv/blog", bad), bad).toBeNull();
    }
  });

  it("resolves repository posts through the contained helper", () => {
    expect(resolveRepoPostPath("../escape")).toBeNull();
    expect(resolveRepoPostPath("valid-slug")).toMatch(/valid-slug\.mdx$/);
  });
});
