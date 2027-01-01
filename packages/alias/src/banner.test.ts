import { describe, expect, it } from "vitest";
import { buildAliasForwardBannerHtml, escapeAliasHtml } from "./banner";

describe("alias forward banner", () => {
  it("uses the public brand theme and public logo host", () => {
    const html = buildAliasForwardBannerHtml({
      from: "Camille Martin <camille@example.test>",
      aliasAddress: "courses@alias.vaultkeepr.xyz",
    });
    expect(html).toContain("https://vaultkeepr.xyz/logos/vaultkeepr-shield-og.png");
    expect(html).not.toContain("app.vaultkeepr.xyz");
    expect(html).toContain("#131010");
    expect(html).toContain("#e55757");
    expect(html).toContain("Transféré / Forwarded");
    expect(html).toContain("De / From :");
    expect(html).toContain("Camille Martin &lt;camille@example.test&gt;");
    expect(html).toContain("courses@alias.vaultkeepr.xyz");
    expect(html).toContain('role="presentation"');
    expect(html).not.toContain("border-left:4px");
    expect(html).toContain('width="4"');
    expect(html).toContain("border-radius:0 12px 12px 0");
  });

  it("escapes sender and alias values", () => {
    const html = buildAliasForwardBannerHtml({
      from: '<img src=x onerror="alert(1)">',
      aliasAddress: "<script>alert(2)</script>@vaultkeepr.xyz",
    });
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(escapeAliasHtml("a'b&c")).toBe("a&#39;b&amp;c");
  });
});
