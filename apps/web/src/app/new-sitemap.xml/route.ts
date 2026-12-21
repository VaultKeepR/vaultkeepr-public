import { NextResponse } from "next/server";
import { buildSitemapEntries, serializeSitemapXml } from "@/lib/buildSitemap";
import { getAllPosts } from "@/lib/blogUtils";
import { resolveHreflangLanguages } from "@/lib/blogTranslations";
import { resolveBlogLastmod } from "@/lib/blogLastmod";
import { getSiteOrigin } from "@/lib/siteUrl";
import type { MetadataRoute } from "next";

export const revalidate = 3600;
export const dynamic = "force-dynamic";

export async function GET() {
  const base = getSiteOrigin().replace(/\/$/, "");
  // Blog posts live on disk and change without a build: read them at request
  // time and append their entries to the static route list. Confirmed
  // translation pairs carry the same reciprocal hreflang alternates as the
  // page head (see @/lib/blogTranslations).
  const posts = getAllPosts();
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const blogEntries: MetadataRoute.Sitemap = posts.map((p) => {
    const languages = resolveHreflangLanguages(
      p.slug,
      (slug) => bySlug.get(slug) ?? null,
      base
    );
    return {
      url: `${base}/blog/${p.slug}`,
      lastModified: resolveBlogLastmod(p),
      changeFrequency: "monthly" as const,
      priority: 0.6,
      ...(languages ? { alternates: { languages } } : {})
    };
  });
  const xml = serializeSitemapXml([...buildSitemapEntries(), ...blogEntries]);
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=3600"
    }
  });
}
