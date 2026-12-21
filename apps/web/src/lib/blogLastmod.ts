import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Effective `<lastmod>` for a blog entry of `new-sitemap.xml`.
 *
 * Two stores feed the blog:
 * - `content/blog/*.mdx`, versioned with the site: the author bumps `date` or
 *   `modified` in the frontmatter, so the declared content date is trustworthy
 *   and no file mtime is ever used (a checkout would restamp every post).
 * - the managed store (`data/blog/posts`, written at publish time by the admin
 *   API): its frontmatter date is frozen as soon as the post is published, even
 *   when the body is edited afterwards. There the store file's mtime is the
 *   publish/edit date, so the sitemap takes the later of the two
 *   (SEO audit 2026-12-13, item P3.2).
 */
export function resolveBlogLastmod(
  post: { slug: string; date: string; modified?: string },
  options: { cwd?: string; managedPostsDir?: string } = {}
): Date {
  const contentDate = new Date(post.modified ?? post.date);
  const cwd = options.cwd ?? process.cwd();
  const slugPattern = /^[a-z0-9-]+$/;
  if (!slugPattern.test(post.slug)) return contentDate;

  // A versioned post keeps its declared date: no mtime, ever.
  if (existsSync(join(cwd, "content", "blog", `${post.slug}.mdx`))) {
    return contentDate;
  }

  const storeDir = options.managedPostsDir ?? join(cwd, "data", "blog", "posts");
  const storePath = join(storeDir, `${post.slug}.mdx`);
  try {
    const mtime = statSync(storePath).mtime;
    return mtime > contentDate ? mtime : contentDate;
  } catch {
    // No source file available: keep the declared date rather than invent one.
    return contentDate;
  }
}
