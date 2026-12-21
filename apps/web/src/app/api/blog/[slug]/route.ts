import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { deleteManagedPost, readManagedPost, writeManagedPost } from "@/lib/blogStore";







interface BlogBody {
  slug?: string;
  title?: string;
  description?: string;
  author?: string;
  tags?: string[];
  date?: string;
  modified?: string;
  content?: string;
  cover?: string;
  coverAlt?: string;
  lang?: string;
  translationOf?: string;
  draft?: boolean;
  faq?: Array<{question: string;answer: string;}>;
  howTo?: Array<{step: string;description: string;}>;
}

function buildFrontmatter(body: Record<string, unknown>): string {
  const lines: string[] = ["---"];
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined || value === null) continue;
    if (key === "slug" || key === "content") continue;
    if (Array.isArray(value)) {
      if (key === "tags") {
        lines.push(`tags: [${value.map((t) => `"${t}"`).join(", ")}]`);
      } else if (value.length > 0 && typeof value[0] === "object") {

        lines.push(`${key}:`);
        for (const item of value) {
          const obj = item as Record<string, string>;
          for (const [k, v] of Object.entries(obj)) {
            lines.push(`  - ${k}: "${v.replace(/"/g, '\\"')}"`);
          }
        }
      }
    } else if (typeof value === "boolean") {
      lines.push(`${key}: ${value}`);
    } else if (typeof value === "string") {

      if (value.includes(":") || value.includes("#") || value.includes('"')) {
        lines.push(`${key}: "${value.replace(/"/g, '\\"')}"`);
      } else {
        lines.push(`${key}: ${value}`);
      }
    }
  }
  lines.push("---");
  return lines.join("\n");
}

function getContentDir(): string {
  const a = join(process.cwd(), "content", "blog");
  if (existsSync(a)) return a;
  return join(process.cwd(), "apps", "web", "content", "blog");
}

function checkAuth(request: NextRequest): boolean {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice("Bearer ".length);
  return token === process.env.BLOG_API_KEY;
}

export async function PATCH(
request: NextRequest,
{ params }: {params: Promise<{slug: string;}>;})
{
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;
  const dir = getContentDir();
  const repoPath = join(dir, `${slug}.mdx`);
  const managedRaw = readManagedPost(slug);

  let existingRaw: string;
  if (managedRaw) {
    existingRaw = managedRaw;
  } else if (existsSync(repoPath)) {
    existingRaw = readFileSync(repoPath, "utf-8");
  } else {
    return NextResponse.json({ error: "Post not found", slug }, { status: 404 });
  }

  let body: BlogBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const fmMatch = existingRaw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const existingContent = fmMatch ? existingRaw.slice(fmMatch[0].length).trim() : existingRaw;

  const existingMeta: Record<string, unknown> = {};
  if (fmMatch) {
    for (const line of fmMatch[1].split("\n")) {
      const m = line.match(/^(\w[\w-]*):\s*(.*)/);
      if (!m) continue;
      const [, key, val] = m;
      if (val.startsWith("[") && val.endsWith("]")) {
        existingMeta[key] = val.
        slice(1, -1).
        split(",").
        map((s) => s.trim().replace(/['"]/g, ""));
      } else if (val === "true") {
        existingMeta[key] = true;
      } else if (val === "false") {
        existingMeta[key] = false;
      } else {
        existingMeta[key] = val.replace(/^['"]|['"]$/g, "");
      }
    }
  }


  const merged: Record<string, unknown> = {
    title: body.title ?? existingMeta.title ?? slug,
    description: body.description ?? existingMeta.description ?? "",
    date: body.date ?? existingMeta.date ?? new Date().toISOString().split("T")[0],
    modified: body.modified ?? new Date().toISOString().split("T")[0],
    author: body.author ?? existingMeta.author ?? "VaultKeepR Team",
    tags: body.tags ?? existingMeta.tags ?? []
  };


  if (body.coverAlt !== undefined || existingMeta.coverAlt !== undefined) {
    merged.coverAlt = body.coverAlt ?? existingMeta.coverAlt;
  }
  if (body.cover !== undefined || existingMeta.cover !== undefined) {
    merged.cover = body.cover ?? existingMeta.cover;
  }
  if (body.lang !== undefined || existingMeta.lang !== undefined) {
    merged.lang = body.lang ?? existingMeta.lang;
  }
  if (body.translationOf !== undefined || existingMeta.translationOf !== undefined) {
    merged.translationOf = body.translationOf ?? existingMeta.translationOf;
  }
  if (body.draft !== undefined || existingMeta.draft !== undefined) {
    merged.draft = body.draft ?? existingMeta.draft;
  }
  if (body.faq !== undefined) merged.faq = body.faq;else
  if (existingMeta.faq) merged.faq = existingMeta.faq;
  if (body.howTo !== undefined) merged.howTo = body.howTo;else
  if (existingMeta.howTo) merged.howTo = existingMeta.howTo;

  const finalContent = body.content ?? existingContent;
  const frontmatter = buildFrontmatter(merged);
  const mdxContent = `${frontmatter}\n\n${finalContent}\n`;

  try {
    writeManagedPost(slug, mdxContent);
  } catch (err) {
    console.error("Failed to update blog post:", err);
    return NextResponse.json({ error: "Failed to update post" }, { status: 500 });
  }

  revalidatePath("/blog");
  revalidatePath(`/blog/${slug}`);
  revalidatePath("/fr/blog");
  revalidatePath(`/fr/blog/${slug}`);
  revalidatePath("/new-sitemap.xml");
  revalidatePath("/feed.xml");

  return NextResponse.json({ success: true, slug }, { status: 200 });
}

export async function DELETE(
request: NextRequest,
{ params }: {params: Promise<{slug: string;}>;})
{
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;
  const dir = getContentDir();
  const repoPath = join(dir, `${slug}.mdx`);

  if (deleteManagedPost(slug)) {
    revalidatePath("/blog");
    revalidatePath(`/blog/${slug}`);
    revalidatePath("/new-sitemap.xml");
    revalidatePath("/feed.xml");
    return NextResponse.json({ success: true, slug, deleted: true }, { status: 200 });
  }

  if (existsSync(repoPath)) {
    return NextResponse.json(
      {
        error:
          "This post is part of the repository — remove apps/web/content/blog/" +
          slug +
          ".mdx via git instead"
      },
      { status: 409 }
    );
  }

  return NextResponse.json({ error: "Post not found", slug }, { status: 404 });
}