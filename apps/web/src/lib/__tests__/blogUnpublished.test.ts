// Posts unpublished with `draft: true` stay in git as source but leave every
// public surface: listings (sitemap, RSS, llms-blog, index) and their own URL.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getAllPosts, getPostBySlug } from "@/lib/blogUtils";
import { BLOG_TRANSLATION_PAIRS } from "@/lib/blogTranslations";
import { GET as getBlogImage } from "@/app/blog/images/[name]/route";
import { NextRequest } from "next/server";

const UNPUBLISHED = [
  "post-quantum-password-manager",
  "gestionnaire-mots-de-passe-post-quantique"
];

let storeRoot: string;
let postsDir: string;

function writeManagedPost(slug: string, extraFrontmatter = "") {
  writeFileSync(join(postsDir, `${slug}.mdx`), [
    "---",
    `title: Post ${slug}`,
    "description: Fixture description",
    "date: 2026-03-20",
    "lang: en",
    extraFrontmatter,
    "---",
    "Fixture body.",
    ""
  ].join("\n"));
}

beforeEach(() => {
  storeRoot = mkdtempSync(join(tmpdir(), "vk-blog-unpublished-"));
  postsDir = join(storeRoot, "posts");
  mkdirSync(postsDir);
  vi.stubEnv("BLOG_STORE_DIR", storeRoot);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(storeRoot, { recursive: true, force: true });
});

describe("unpublished blog posts", () => {
  it("keeps the two post-quantum articles in git as drafts", () => {
    for (const slug of UNPUBLISHED) {
      const path = join(process.cwd(), "content", "blog", `${slug}.mdx`);
      expect(existsSync(path), `${slug}.mdx source stays in git`).toBe(true);
      expect(readFileSync(path, "utf-8")).toMatch(/^draft: true$/m);
    }
  });

  it("removes them from every listing and from their own URL", () => {
    const slugs = getAllPosts().map((post) => post.slug);
    for (const slug of UNPUBLISHED) {
      expect(slugs).not.toContain(slug);
      expect(getPostBySlug(slug)).toBeNull();
    }
  });

  it("declares no hreflang pair or llms-full link for them", () => {
    const paired = BLOG_TRANSLATION_PAIRS.flatMap((pair) => [pair.fr, pair.en]);
    const llmsFull = readFileSync(
      join(process.cwd(), "public", "llms-full.txt"),
      "utf-8"
    );
    for (const slug of UNPUBLISHED) {
      expect(paired).not.toContain(slug);
      expect(llmsFull).not.toContain(`/blog/${slug}`);
    }
  });

  it("keeps the light PQ covers archived outside served paths", () => {
    const archiveDir = join(
      process.cwd(),
      "content",
      "blog-unpublished",
      "images"
    );
    for (const slug of UNPUBLISHED) {
      const name = `${slug}-cover.png`;
      // The old heavy covers must not remain in served content or public.
      expect(existsSync(join(process.cwd(), "content", "blog", "images", name))).toBe(false);
      expect(existsSync(join(process.cwd(), "public", "blog", "images", name))).toBe(false);
      expect(existsSync(join(process.cwd(), "public", "blog", "images"))).toBe(true);
      // The light old-style covers are archived for a later republication.
      const archived = join(archiveDir, name);
      expect(existsSync(archived), `${name} archived`).toBe(true);
      expect(statSync(archived).size).toBeLessThan(100 * 1024);
    }
    expect(archiveDir.startsWith(join(process.cwd(), "content", "blog", "images"))).toBe(false);
    expect(archiveDir.startsWith(join(process.cwd(), "public"))).toBe(false);
  });

  it("returns 404 for unpublished covers and archived covers, 200 for CLI covers", async () => {
    for (const slug of UNPUBLISHED) {
      const name = `${slug}-cover.png`;
      const res = await getBlogImage(
        new NextRequest(`http://localhost/blog/images/${name}`),
        { params: Promise.resolve({ name }) }
      );
      expect(res.status).toBe(404);
    }
    for (const name of [
      "vaultkeepr-cli-agent-mcp-cover.png",
      "outils-terminal-agent-mcp-vaultkeepr-cover.png"
    ]) {
      const res = await getBlogImage(
        new NextRequest(`http://localhost/blog/images/${name}`),
        { params: Promise.resolve({ name }) }
      );
      expect(res.status).toBe(200);
    }
  });

  it("treats a draft in the managed store as absent from listings and URL", () => {
    writeManagedPost("draft-managed-post", "draft: true");
    writeManagedPost("published-managed-post");
    const slugs = getAllPosts().map((post) => post.slug);
    expect(slugs).not.toContain("draft-managed-post");
    expect(slugs).toContain("published-managed-post");
    expect(getPostBySlug("draft-managed-post")).toBeNull();
    expect(getPostBySlug("published-managed-post")?.slug).toBe(
      "published-managed-post"
    );
  });
});
