import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { listManagedSlugs, readManagedPost } from "@/lib/blogStore";
import { isRetiredBlogSlug } from "@/lib/blogRedirects";





export interface BlogPostMeta {
  slug: string;
  title: string;
  description: string;
  date: string;
  author: string;
  tags: string[];
  readingTime: number;
  lang: "en" | "fr";
  translationOf?: string;
  cover?: string;
  coverAlt?: string;
  draft?: boolean;
  faq?: Array<{question: string;answer: string;}>;
  howTo?: Array<{step: string;description: string;}>;
  modified?: string;
}

export interface BlogPost extends BlogPostMeta {
  content: string;
}



function getContentDir(): string {

  const a = join(process.cwd(), "content", "blog");
  try {
    readdirSync(a);
    return a;
  } catch {}
  const b = join(process.cwd(), "apps", "web", "content", "blog");
  try {
    readdirSync(b);
    return b;
  } catch {}
  return a;
}



function parseYamlBlock(lines: string[]): Array<Record<string, string>> {
  const items: Array<Record<string, string>> = [];
  let current: Record<string, string> | null = null;
  for (const line of lines) {
    const itemMatch = line.match(/^\s+-\s+(\w[\w-]*):\s*(.*)/);
    if (itemMatch) {
      if (current) items.push(current);
      current = {};
      current[itemMatch[1]] = itemMatch[2].replace(/^['"]|['"]$/g, "");
    } else if (current) {
      const propMatch = line.match(/^\s+(\w[\w-]*):\s*(.*)/);
      if (propMatch) {
        current[propMatch[1]] = propMatch[2].replace(/^['"]|['"]$/g, "");
      }
    }
  }
  if (current) items.push(current);
  return items;
}



function parseFrontmatter(raw: string): {
  meta: Record<string, unknown>;
  content: string;
} {
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return { meta: {}, content: raw };

  const meta: Record<string, unknown> = {};
  const lines = fm[1].split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const m = line.match(/^(\w[\w-]*):\s*(.*)/);
    if (!m) {
      i++;
      continue;
    }
    const [, key, val] = m;

    if (val === "") {
      const blockLines: string[] = [];
      i++;
      while (i < lines.length && /^\s/.test(lines[i])) {
        blockLines.push(lines[i]);
        i++;
      }
      meta[key] = parseYamlBlock(blockLines);
    } else if (val.startsWith("[") && val.endsWith("]")) {
      meta[key] = val.
      slice(1, -1).
      split(",").
      map((s) => s.trim().replace(/['"]/g, ""));
      i++;
    } else if (val === "true") {
      meta[key] = true;
      i++;
    } else if (val === "false") {
      meta[key] = false;
      i++;
    } else {
      meta[key] = val.replace(/^['"]|['"]$/g, "");
      i++;
    }
  }
  const content = raw.slice(fm[0].length).trim();
  return { meta, content };
}



function estimateReadingTime(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 230));
}



function parseFaq(
faq: unknown)
: Array<{question: string;answer: string;}> | undefined {
  if (!Array.isArray(faq)) return undefined;
  return faq.map((item) => {
    if (typeof item === "object" && item !== null) {
      return {
        question: String((item as Record<string, unknown>).question ?? ""),
        answer: String((item as Record<string, unknown>).answer ?? "")
      };
    }
    return { question: "", answer: "" };
  });
}

function parseHowTo(
howTo: unknown)
: Array<{step: string;description: string;}> | undefined {
  if (!Array.isArray(howTo)) return undefined;
  return howTo.map((item) => {
    if (typeof item === "object" && item !== null) {
      return {
        step: String((item as Record<string, unknown>).step ?? ""),
        description: String(
          (item as Record<string, unknown>).description ?? ""
        )
      };
    }
    return { step: "", description: "" };
  });
}



function parsePostRaw(slug: string, raw: string): BlogPost {
  const { meta, content } = parseFrontmatter(raw);
  return {
    slug,
    title: String(meta.title ?? slug),
    description: String(meta.description ?? ""),
    date: String(meta.date ?? new Date().toISOString()),
    author: String(meta.author ?? "Justin Lacroix"),
    tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
    lang: meta.lang === "fr" ? "fr" : "en",
    readingTime: estimateReadingTime(content),
    cover: meta.cover ? String(meta.cover) : undefined,
    coverAlt: meta.coverAlt ? String(meta.coverAlt) : undefined,
    translationOf: meta.translationOf ? String(meta.translationOf) : undefined,
    draft: meta.draft === true,
    faq: parseFaq(meta.faq),
    howTo: parseHowTo(meta.howTo),
    modified: meta.modified ? String(meta.modified) : undefined,
    content
  };
}

export function getAllPosts(): BlogPostMeta[] {
  const dir = getContentDir();
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".mdx"));
  } catch {
    files = [];
  }

  const repoPosts = new Map<string, BlogPost>();
  for (const file of files) {
    const slug = file.replace(/\.mdx$/, "");
    let raw: string;
    try {
      raw = readFileSync(join(dir, file), "utf-8");
    } catch {
      continue;
    }
    repoPosts.set(slug, parsePostRaw(slug, raw));
  }

  const posts = new Map<string, BlogPost>(repoPosts);
  for (const slug of listManagedSlugs()) {
    const raw = readManagedPost(slug);
    if (raw) posts.set(slug, parsePostRaw(slug, raw));
  }

  // Retired slugs (301, see @/lib/blogRedirects) are excluded here rather than
  // in each caller: every listing — sitemap, /blog index, feed.xml,
  // llms-blog.txt, "keep reading" — must never point at a redirected URL.
  return Array.from(posts.values()).
  filter((p) => !p.draft && !isRetiredBlogSlug(p.slug)).
  sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

// A draft is unpublished: like getAllPosts, the article URL must not resolve
// until its frontmatter drops `draft: true` again.
function publishedOrNull(slug: string, raw: string): BlogPost | null {
  const post = parsePostRaw(slug, raw);
  return post.draft ? null : post;
}

export function getPostBySlug(slug: string): BlogPost | null {
  const managedRaw = readManagedPost(slug);
  if (managedRaw) return publishedOrNull(slug, managedRaw);

  const dir = getContentDir();
  let raw: string;
  try {
    raw = readFileSync(join(dir, `${slug}.mdx`), "utf-8");
  } catch {
    return null;
  }
  return publishedOrNull(slug, raw);
}

export function isBlogSlug(slug: string): boolean {
  return /^[a-z0-9-]+$/.test(slug);
}

export function getAllSlugs(): string[] {
  return getAllPosts().map((p) => p.slug);
}