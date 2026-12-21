import { NextResponse } from "next/server";
import { getAllPosts } from "@/lib/blogUtils";
import { getBlogSeoTitle } from "@/lib/blogSeo";
import { getSiteOrigin } from "@/lib/siteUrl";

export const revalidate = 3600;
export const dynamic = "force-dynamic";

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Built from the same on-disk post list as the /blog pages: publishing a post
// updates the feed on the next request, no rebuild.
export async function GET() {
  const origin = getSiteOrigin().replace(/\/$/, "");
  const posts = getAllPosts();
  const items = posts
    .map((p) => {
      const url = `${origin}/blog/${p.slug}`;
      return [
        "    <item>",
        `      <title>${escapeXml(getBlogSeoTitle(p))}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `      <pubDate>${new Date(p.date).toUTCString()}</pubDate>`,
        `      <description>${escapeXml(p.description)}</description>`,
        "    </item>"
      ].join("\n");
    })
    .join("\n");

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    "    <title>VaultKeepR Blog</title>",
    `    <link>${escapeXml(`${origin}/blog`)}</link>`,
    "    <description>Technical security guides from the VaultKeepR blog.</description>",
    items,
    "  </channel>",
    "</rss>",
    ""
  ].join("\n");

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=3600"
    }
  });
}
