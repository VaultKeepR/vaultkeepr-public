import redirects from "@/data/blogRedirects.json";

/**
 * Single source of truth for the blog URLs retired by the 2026-11-14
 * deduplication (decision `20261114-0245_DECISION_blog-dedup.md`, §5 phase 3).
 *
 * Each entry maps a retired `/blog/<slug>` path to its canonical target. Two
 * consumers read this table, so a slug is retired once and stays retired:
 * - `next.config.js` turns every entry into a permanent (301) redirect, which
 *   keeps the application coherent with the edge rules even when the CDN
 *   ruleset is not reachable;
 * - `@/lib/blogUtils` filters them out of every listing (sitemap, /blog index,
 *   feed.xml, llms-blog.txt) so no XML entry or internal link points at a 301.
 *
 * Removing an entry re-exposes the URL everywhere: only do it if the article
 * is republished under that exact slug.
 */
export const BLOG_301_REDIRECTS: Readonly<Record<string, string>> = redirects;

/** Slugs (without the `/blog/` prefix) whose URL answers 301. */
export const RETIRED_BLOG_SLUGS: ReadonlySet<string> = new Set(
  Object.keys(BLOG_301_REDIRECTS).map((path) => path.replace(/^\/blog\//, ""))
);

export function isRetiredBlogSlug(slug: string): boolean {
  return RETIRED_BLOG_SLUGS.has(slug);
}

/**
 * Slugs whose article no longer exists on blog.vaultkeepr.xyz (the blog host
 * answers 410 Gone). The landing used to 308 every /blog/<slug> to the blog
 * host, so these slugs sent search traffic and real clicks into a dead end.
 * Keep the entry until the article is restored or replaced, then delete it.
 *
 * Slugs already listed in `BLOG_301_REDIRECTS` are handled by that table and
 * never reach this fallback.
 */
export const DEAD_BLOG_SLUGS = new Set<string>(["best-password-manager-without-email"]);

export function blogFallbackPath(slug: string, locale: "en" | "fr"): string | null {
  if (!DEAD_BLOG_SLUGS.has(slug)) return null;
  return locale === "fr" ? "/fr/gestionnaire-mots-de-passe" : "/password-manager";
}
