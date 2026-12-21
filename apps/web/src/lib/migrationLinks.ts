import { MIGRATION_PAGES } from "@/lib/migrationPages";

// Only the six guides below are served on the site. Every other manager keeps
// the documentation hub, which is where its guide lives (SEO fix 2026-12-10,
// item 3: comparison and product pages linked straight to the docs subdomain
// even when a local, crawlable guide existed).
//
// Kept out of migrationPages.ts on purpose: that file is the guide copy, and
// buildSitemap derives the twelve migration lastmod values from its git date.
const LOCAL_MIGRATION_SLUGS = new Set(MIGRATION_PAGES.map((page) => page.slug));

export function migrationGuideHref(slug: string, locale: "en" | "fr" = "en"): string {
  if (LOCAL_MIGRATION_SLUGS.has(slug)) return locale === "fr" ? `/fr/migrate/${slug}` : `/migrate/${slug}`;
  return `https://docs.vaultkeepr.xyz/${locale === "fr" ? "fr/" : ""}migrate/${slug}`;
}
