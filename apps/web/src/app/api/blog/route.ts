import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { hasManagedPost, writeManagedPost } from "@/lib/blogStore";






interface BlogBody {
  slug: string;
  title: string;
  description: string;
  author?: string;
  tags?: string[];
  date?: string;
  modified?: string;
  content: string;
  cover?: string;
  coverAlt?: string;
  draft?: boolean;
  lang?: string;
  translationOf?: string;
  faq?: Array<{question: string;answer: string;}>;
  howTo?: Array<{step: string;description: string;}>;
}

function buildFrontmatter(body: BlogBody): string {
  const lines: string[] = ["---"];
  lines.push(`title: "${body.title.replace(/"/g, '\\"')}"`);
  lines.push(`description: "${body.description.replace(/"/g, '\\"')}"`);
  lines.push(`date: ${body.date ?? new Date().toISOString().split("T")[0]}`);
    lines.push(`author: "${(body.author ?? "Justin Lacroix").replace(/"/g, '\\"')}"`);
  if (body.tags && body.tags.length > 0) {
    lines.push(`tags: [${body.tags.map((t) => `"${t}"`).join(", ")}]`);
  }
  if (body.modified) lines.push(`modified: ${body.modified}`);
  if (body.lang === "fr") lines.push("lang: fr");
  if (body.translationOf) lines.push(`translationOf: "${body.translationOf.replace(/"/g, '\\"')}"`);
  if (body.cover) lines.push(`cover: "${body.cover.replace(/"/g, '\\"')}"`);
  if (body.coverAlt) lines.push(`coverAlt: "${body.coverAlt.replace(/"/g, '\\"')}"`);
  if (body.draft === true) lines.push("draft: true");
  if (body.faq && body.faq.length > 0) {
    lines.push("faq:");
    for (const item of body.faq) {
      lines.push(
        `  - question: "${item.question.replace(/"/g, '\\"')}"`
      );
      lines.push(
        `    answer: "${item.answer.replace(/"/g, '\\"')}"`
      );
    }
  }
  if (body.howTo && body.howTo.length > 0) {
    lines.push("howTo:");
    for (const item of body.howTo) {
      lines.push(
        `  - step: "${item.step.replace(/"/g, '\\"')}"`
      );
      lines.push(
        `    description: "${item.description.replace(/"/g, '\\"')}"`
      );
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

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: BlogBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }


  if (!body.slug || !body.title || !body.description || !body.content) {
    return NextResponse.json(
      { error: "Missing required fields: slug, title, description, content" },
      { status: 400 }
    );
  }


  const slug = body.slug.
  toLowerCase().
  replace(/[^a-z0-9-]/g, "-").
  replace(/--+/g, "-").
  replace(/^-|-$/g, "");

  if (!slug) {
    return NextResponse.json({ error: "Invalid slug after sanitization" }, { status: 400 });
  }

  const repoPath = join(getContentDir(), `${slug}.mdx`);
  if (existsSync(repoPath) || hasManagedPost(slug)) {
    return NextResponse.json(
      { error: "A post with this slug already exists", slug },
      { status: 409 }
    );
  }

  const frontmatter = buildFrontmatter({ ...body, slug });
  const mdxContent = `${frontmatter}\n\n${body.content}\n`;

  try {
    writeManagedPost(slug, mdxContent);
  } catch (err) {
    console.error("Failed to write blog post:", err);
    return NextResponse.json({ error: "Failed to write post" }, { status: 500 });
  }


  revalidatePath("/blog");
  revalidatePath(`/blog/${slug}`);
  revalidatePath(`/blog/${slug}/page`);
  revalidatePath("/new-sitemap.xml");
  revalidatePath("/feed.xml");
  if (body.lang === "fr") {
    revalidatePath("/fr/blog");
    revalidatePath(`/fr/blog/${slug}`);
  }

  return NextResponse.json(
    { success: true, slug, path: `/blog/${slug}` },
    { status: 201 }
  );
}

export async function DELETE(request: NextRequest) {
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { slug: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.slug) {
    return NextResponse.json({ error: "Missing required field: slug" }, { status: 400 });
  }

  const repoPath = join(getContentDir(), `${body.slug}.mdx`);

  if (existsSync(repoPath)) {
    return NextResponse.json(
      {
        error:
          "This post is part of the repository — remove apps/web/content/blog/" +
          body.slug +
          ".mdx via git instead"
      },
      { status: 409 }
    );
  }

  const { deleteManagedPost } = await import("@/lib/blogStore");
  if (!deleteManagedPost(body.slug)) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  revalidatePath("/blog");
  revalidatePath(`/blog/${body.slug}`);
  revalidatePath(`/blog/${body.slug}/page`);
  revalidatePath("/new-sitemap.xml");
  revalidatePath("/feed.xml");
  revalidatePath("/fr/blog");
  revalidatePath(`/fr/blog/${body.slug}`);

  return NextResponse.json({ success: true, slug: body.slug }, { status: 200 });
}