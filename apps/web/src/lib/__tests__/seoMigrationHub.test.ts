import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSitemapEntries } from "@/lib/buildSitemap";
import { MIGRATION_PAGES } from "@/lib/migrationPages";
import lastmodByPath from "@/data/sitemap-lastmod.json";

/**
 * SEO fix 2026-12-10, items 3, 4 and 6.
 *
 * The six migration guides are the site's only pages for slugs that used to
 * 308 to docs.vaultkeepr.xyz. Before this fix their twelve URLs were listed in the
 * sitemap with NO lastmod, and /migrate itself was a redirect to the docs, so
 * the guides had no crawlable internal link from the site. These tests pin the
 * resulting shape: hubs, reciprocal alternates, and an attested lastmod for
 * every migration URL in the file the production build actually reads.
 */
const APP = join(import.meta.dirname, "..", "..", "..");
const pathsOf = () => buildSitemapEntries().map((entry) => new URL(entry.url).pathname);
const MIGRATION_PATHS = MIGRATION_PAGES.flatMap((page) => [
  `/migrate/${page.slug}`,
  `/fr/migrate/${page.slug}`
]);

describe("migration hub and guides in the sitemap", () => {
  it("lists both hubs and exactly the twelve local guide URLs", () => {
    const paths = pathsOf();
    expect(paths).toContain("/migrate");
    expect(paths).toContain("/fr/migrate");
    const migratePaths = paths.filter((path) => /^\/(fr\/)?migrate\//.test(path)).sort();
    expect(migratePaths).toEqual([...MIGRATION_PATHS].sort());
    expect(migratePaths).toHaveLength(12);
  });

  it("declares reciprocal en/fr/x-default alternates on every migration URL", () => {
    for (const entry of buildSitemapEntries()) {
      const origin = new URL(entry.url).origin;
      const base = origin;
      const path = new URL(entry.url).pathname;
      const isMigration = /^\/(fr\/)?migrate(\/|$)/.test(path);
      if (!isMigration) continue;
      const en = path.replace(/^\/fr/, "");
      const fr = path === "/migrate" || path.startsWith("/migrate/") ? `/fr${path}` : path;
      expect(entry.alternates?.languages, path).toEqual({
        "x-default": `${base}${en}`,
        en: `${base}${en}`,
        fr: `${base}${fr}`
      });
    }
  });

  it("keeps an attested lastmod for the hubs and all twelve guides in the committed map", () => {
    const map = lastmodByPath as Record<string, string>;
    for (const path of ["/migrate", "/fr/migrate", ...MIGRATION_PATHS]) {
      const value = map[path];
      expect(value, `${path} must carry a lastmod: the production build reads this file, git is absent`).toBeTruthy();
      expect(Number.isNaN(new Date(value).getTime()), `${path} lastmod must be an ISO date`).toBe(false);
    }
    // The copy shipped on 2026-12-02; an older date would be a lie to the crawler.
    for (const path of MIGRATION_PATHS) {
      expect(new Date(map[path]).getTime()).toBeGreaterThanOrEqual(Date.parse("2026-12-02T00:00:00Z"));
    }
  });

  it("documents that the docs-only redirect no longer swallows the hubs", () => {
    const config = readFileSync(join(APP, "next.config.js"), "utf-8");
    expect(config).not.toMatch(/source: "\/migrate",\s*\n\s*destination: "https:\/\/docs\.vaultkeepr\.xyz/);
    expect(config).not.toMatch(/source: "\/fr\/migrate",\s*\n\s*destination: "https:\/\/docs\.vaultkeepr\.xyz/);
    expect(config).toContain("source: \"/migrate/:slug((?!1password$|bitwarden$|vaultwarden$|lastpass$|keeper$|apple-keychain$).*)\"");
  });
});

describe("blog language switch wiring", () => {
  const index = readFileSync(join(APP, "src", "app", "blog", "page.tsx"), "utf-8");
  const article = readFileSync(join(APP, "src", "app", "blog", "[slug]", "page.tsx"), "utf-8");

  it("gives the blog index an explicit, non-looping language target", () => {
    expect(index).toContain("langSwitchHref={blogLangHref(lang === \"fr\" ? \"en\" : \"fr\")}");
    expect(index).toContain("langSwitchTarget={lang === \"fr\" ? \"en\" : \"fr\"}");
  });

  it("sends the article nav to the twin, else to the French list, with a distinct label", () => {
    expect(article).toContain("resolveBlogTranslationTwin(slug, getPostBySlug)");
    expect(article).toContain("langSwitchHref={langSwitchHref}");
    expect(article).toContain("Articles en français");
    expect(article).toContain("Articles in English");
    // The filtered list stays noindex,cannonical /blog.
    expect(index).toContain("robots: { index: false, follow: true }");
  });
});

describe("migrationGuideHref", () => {
  it("keeps the six on-site guides on the site, in both locales", async () => {
    const { migrationGuideHref } = await import("@/lib/migrationLinks");
    for (const page of MIGRATION_PAGES) {
      expect(migrationGuideHref(page.slug)).toBe(`/migrate/${page.slug}`);
      expect(migrationGuideHref(page.slug, "fr")).toBe(`/fr/migrate/${page.slug}`);
    }
  });

  it("leaves every other manager on the documentation hub", async () => {
    const { migrationGuideHref } = await import("@/lib/migrationLinks");
    expect(migrationGuideHref("dashlane")).toBe("https://docs.vaultkeepr.xyz/migrate/dashlane");
    expect(migrationGuideHref("dashlane", "fr")).toBe("https://docs.vaultkeepr.xyz/fr/migrate/dashlane");
  });
});
