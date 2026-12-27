import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BLOG_301_REDIRECTS,
  RETIRED_BLOG_SLUGS,
  isRetiredBlogSlug
} from "@/lib/blogRedirects";
import { getAllPosts } from "@/lib/blogUtils";

// The URLs retired by the 2026-11-14 deduplication (targets verified in
// production on 2026-11-17 with curl -sI → 301 + Location), plus the eight
// safe merges approved on 2026-12-27 (redirections.csv high-confidence rows).
// The two medium-confidence candidates stay live.
const EXPECTED_REDIRECTS: Record<string, string> = {
  "/blog/gestionnaire-sans-email-2026": "/blog/meilleur-gestionnaire-sans-email",
  "/blog/gestionnaire-sans-email-ni-telephone": "/blog/meilleur-gestionnaire-sans-email",
  "/blog/no-email-password-manager-2026": "/blog/password-manager-without-email-or-phone",
  "/blog/best-self-hosted-password-managers": "/blog/best-self-hosted-password-manager",
  "/blog/best-password-manager-without-email": "/blog/password-manager-without-email-or-phone",
  "/blog/zero-knowledge-password-manager": "/blog/what-is-zero-knowledge-encryption",
  "/blog/zero-knowledge-architecture": "/blog/what-is-zero-knowledge-encryption",
  "/blog/password-managers-that-don-t-require-an-account-your-2026-guide": "/blog/password-manager-without-email-or-phone",
  "/blog/ipfs-for-password-security": "/blog/decentralized-password-storage",
  "/blog/ipfs-pour-la-securite-des-mots-de-passe": "/blog/stockage-decentralise-mots-de-passe",
  "/blog/seed-phrase-storage-security": "/blog/how-to-store-crypto-seed-phrases-safely",
  "/blog/shamir-secret-sharing-password-manager": "/blog/shamir-secret-sharing-explained",
  "/blog/digital-inheritance-web3": "/blog/digital-inheritance-password-manager"
};

let storeRoot: string;
let postsDir: string;

function writePost(slug: string) {
  writeFileSync(join(postsDir, `${slug}.mdx`), [
    "---",
    `title: Post ${slug}`,
    "description: Fixture description",
    "date: 2026-03-20",
    "lang: en",
    "---",
    "# Body title",
    "",
    "Fixture body.",
    ""
  ].join("\n"));
}

beforeEach(() => {
  storeRoot = mkdtempSync(join(tmpdir(), "vk-blog-redirects-"));
  postsDir = join(storeRoot, "posts");
  mkdirSync(postsDir);
  vi.stubEnv("BLOG_STORE_DIR", storeRoot);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(storeRoot, { recursive: true, force: true });
});

describe("blog 301 table", () => {
  it("holds exactly the retired slugs of the dedup decision and the 2026-12-27 safe merges", () => {
    expect(BLOG_301_REDIRECTS).toEqual(EXPECTED_REDIRECTS);
  });

  it("exposes the retired slugs without the /blog/ prefix", () => {
    expect([...RETIRED_BLOG_SLUGS].sort()).toEqual(
      Object.keys(EXPECTED_REDIRECTS).map((p) => p.replace("/blog/", "")).sort()
    );
  });

  it("never chains a retired URL to another retired URL", () => {
    for (const target of Object.values(BLOG_301_REDIRECTS)) {
      expect(RETIRED_BLOG_SLUGS.has(target.replace("/blog/", ""))).toBe(false);
    }
  });

  it("recognises retired and active slugs", () => {
    expect(isRetiredBlogSlug("gestionnaire-sans-email-2026")).toBe(true);
    expect(isRetiredBlogSlug("best-password-manager-without-email")).toBe(true);
    expect(isRetiredBlogSlug("meilleur-gestionnaire-sans-email")).toBe(false);
    expect(isRetiredBlogSlug("argon2id-explique")).toBe(false);
  });
});

describe("getAllPosts", () => {
  it("drops retired slugs so no listing can link a 301", () => {
    writePost("gestionnaire-sans-email-2026");
    writePost("best-password-manager-without-email");
    writePost("meilleur-gestionnaire-sans-email");

    const slugs = getAllPosts().map((p) => p.slug);

    expect(slugs).toContain("meilleur-gestionnaire-sans-email");
    for (const retired of RETIRED_BLOG_SLUGS) {
      expect(slugs).not.toContain(retired);
    }
  });
});
