import { existsSync } from "node:fs";
import { join, resolve, sep } from "node:path";

const BLOG_SLUG_RE = /^[a-z0-9-]+$/;

export function getRepoBlogContentDir(): string {
  const a = join(process.cwd(), "content", "blog");
  if (existsSync(a)) return a;
  return join(process.cwd(), "apps", "web", "content", "blog");
}

export function isValidBlogSlug(slug: unknown): slug is string {
  return typeof slug === "string" && BLOG_SLUG_RE.test(slug);
}

/**
 * Resolves `<slug>.mdx` inside `dir` and verifies the normalized path stays in
 * that directory. The explicit resolve + startsWith guard is the check CodeQL
 * recognizes as path containment (and it rejects traversal defensively).
 */
export function resolveContainedPostPath(dir: string, slug: string): string | null {
  if (!isValidBlogSlug(slug)) return null;
  const base = resolve(dir);
  const joined = join(base, `${slug}.mdx`);
  const resolved = resolve(joined);
  if (!resolved.startsWith(base + sep)) return null;
  return resolved;
}

export function resolveRepoPostPath(slug: string): string | null {
  return resolveContainedPostPath(getRepoBlogContentDir(), slug);
}
