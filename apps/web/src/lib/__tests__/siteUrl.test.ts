import { describe, expect, it } from "vitest";
import { toAbsoluteUrl } from "@/lib/siteUrl";

const ORIGIN = "https://vaultkeepr.xyz";

describe("toAbsoluteUrl", () => {
  it("leaves an already absolute URL untouched (no double origin)", () => {
    expect(toAbsoluteUrl("https://vaultkeepr.xyz/og/post.png", ORIGIN)).toBe(
      "https://vaultkeepr.xyz/og/post.png"
    );
    expect(toAbsoluteUrl("http://cdn.example.com/a.png", ORIGIN)).toBe(
      "http://cdn.example.com/a.png"
    );
    expect(toAbsoluteUrl("//cdn.example.com/a.png", ORIGIN)).toBe(
      "//cdn.example.com/a.png"
    );
  });

  it("prefixes the origin on a site-relative path", () => {
    expect(toAbsoluteUrl("/og/post.png", ORIGIN)).toBe(
      "https://vaultkeepr.xyz/og/post.png"
    );
    expect(toAbsoluteUrl("/blog/post/opengraph-image", ORIGIN)).toBe(
      "https://vaultkeepr.xyz/blog/post/opengraph-image"
    );
  });

  it("adds the missing slash and trims a trailing slash on the origin", () => {
    expect(toAbsoluteUrl("og/post.png", `${ORIGIN}/`)).toBe(
      "https://vaultkeepr.xyz/og/post.png"
    );
  });
});
