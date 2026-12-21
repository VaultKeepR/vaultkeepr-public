import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { blogFallbackPath } from "@/lib/blogRedirects";

type PageProps = {
  params: Promise<{slug: string;}>;
};

export const metadata: Metadata = {
  robots: { index: false, follow: true }
};

export const dynamic = "force-dynamic";

export default async function BlogFrArticlePage({ params }: PageProps) {
  const { slug } = await params;
  const fallback = blogFallbackPath(slug, "fr");
  if (fallback) permanentRedirect(fallback);
  permanentRedirect(`/blog/${slug}`);
}