import { NextResponse } from "next/server";
import { getAllPosts } from "@/lib/blogUtils";
import { getSiteOrigin } from "@/lib/siteUrl";

// Replaces the static public/llms-blog.txt: listing must follow the posts on
// disk, so a published post appears here without rebuild.
export const dynamic = "force-dynamic";

export async function GET() {
  const origin = getSiteOrigin().replace(/\/$/, "");
  const posts = getAllPosts();
  const lines = [
    "# VaultKeepR Engineering Blog",
    "",
    "> Technical articles on zero-knowledge password managers, Shamir recovery, Bitwarden and Vaultwarden comparisons.",
    "",
    `- [Blog home](${origin}/blog)`,
    ""
  ];
  for (const p of posts) {
    lines.push(`- [${p.title}](${origin}/blog/${p.slug})`);
  }
  lines.push("");
  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=3600"
    }
  });
}
