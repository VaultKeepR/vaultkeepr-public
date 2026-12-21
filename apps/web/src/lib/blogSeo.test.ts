import { describe, expect, it } from "vitest";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { BLOG_SEO_TITLES, fallbackBlogTitle, getBlogSeoTitle } from "@/lib/blogSeo";
import { getAllPosts, getPostBySlug } from "@/lib/blogUtils";
import { APP_NAME } from "@/lib/branding";

// The managed posts store (gitignored, populated in production only) is needed for the orphan check.
// An empty or absent store is a local checkout, not a broken SEO map: skip instead of failing.
const managedStoreDir = process.env.BLOG_STORE_DIR?.trim() || join(process.cwd(), "data", "blog", "posts");
const managedStoreAvailable = existsSync(managedStoreDir) && readdirSync(managedStoreDir).length > 0;

const TITLE_BUDGET = 65;

const MANAGED_ONLY_SLUGS = new Set([
  "zero-knowledge-architecture",
  "shamir-secret-sharing-password-manager",
  "password-audit-checklist",
  "encrypted-password-sharing",
  "family-password-manager",
  "password-reuse-statistics",
  "dark-web-password-monitoring",
  "no-subscription-password-manager",
  "password-manager-security-risks",
  "passkeys-vs-passwords",
  "phishing-attack-prevention",
  "digital-inheritance-password-manager",
  "zero-knowledge-password-manager",
  "master-password-vs-biometric"
]);

describe("getBlogSeoTitle", () => {
  const posts = getAllPosts();

  it("keeps every mapped title within the SERP budget", () => {
    const overrides = posts
      .map((post) => ({ post, title: getBlogSeoTitle(post) }))
      .filter(({ post, title }) => title !== fallbackBlogTitle(post.title));

    expect(overrides.length).toBeGreaterThan(0);
    for (const { post, title } of overrides) {
      expect(title.length, `${post.slug} -> "${title}"`).toBeLessThanOrEqual(
        TITLE_BUDGET
      );
      expect(title.endsWith(`| ${APP_NAME}`)).toBe(true);
    }
  });

  it("maps every post whose legacy title exceeds the budget", () => {
    const unmapped = posts
      .filter((post) => fallbackBlogTitle(post.title).length > TITLE_BUDGET)
      .filter((post) => getBlogSeoTitle(post) === fallbackBlogTitle(post.title))
      .map((post) => post.slug);

    expect(unmapped).toEqual([]);
  });

  // Unmapped posts fall back to their own title plus the one canonical brand
  // suffix ("| VaultKeepR"); skip only if every post has a SERP override.
  it.skipIf(posts.every((post) => BLOG_SEO_TITLES[post.slug] !== undefined))(
    "keeps unmapped posts on the brand suffix",
    () => {
      const unmapped = posts.filter((post) => !BLOG_SEO_TITLES[post.slug]);
      expect(unmapped.length).toBeGreaterThan(0);
      for (const post of unmapped) {
        expect(getBlogSeoTitle(post), post.slug).toBe(
          fallbackBlogTitle(post.title)
        );
        expect(getBlogSeoTitle(post).endsWith(`| ${APP_NAME}`)).toBe(true);
      }
    }
  );

  it.skipIf(!managedStoreAvailable)("does not reference slugs that have no post", () => {
    // Managed posts live in the gitignored apps/web/data/blog/posts store, so
    // they are absent from a local checkout but present in production.
    const orphans = Object.keys(BLOG_SEO_TITLES).filter(
      (slug) => !MANAGED_ONLY_SLUGS.has(slug) && !getPostBySlug(slug)
    );
    expect(orphans).toEqual([]);
  });
});
