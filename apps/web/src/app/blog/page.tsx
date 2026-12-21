import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getAllPosts } from "@/lib/blogUtils";
import type { BlogPostMeta } from "@/lib/blogUtils";
import { getBlogSeoTitle, stripBrandSuffix } from "@/lib/blogSeo";
import { APP_NAME } from "@/lib/branding";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { blogLangHref } from "@/lib/i18nRouting";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { RevealRuntime } from "@/components/site/RevealRuntime";

// Posts are read from disk at request time: publishing a post must be a file
// drop, no rebuild and no server restart.
export const dynamic = "force-dynamic";

const DESCRIPTION =
  "Articles on password security, encryption and account recovery.";

const SEO_TITLE = `Password manager security & zero-knowledge blog | ${APP_NAME}`;
const SEO_DESCRIPTION =
  "Guides on password manager security, zero-knowledge encryption and self-hosted vaults — compare tools and migrate without an email account.";

const metadataBase: Metadata = {
  title: SEO_TITLE,
  description: SEO_DESCRIPTION,
  alternates: { canonical: "/blog" },
  openGraph: {
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    url: "/blog",
    type: "website",
    images: [{ url: "/opengraph-image" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
  },
};

// /blog is the canonical index; its language-filtered views (?lang=…) share the
// exact same title and description, so they must never be indexed as separate
// duplicates — canonical points to /blog, and any parameterized request carries
// `noindex, follow` (SEO audit 2026-11-26).
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}): Promise<Metadata> {
  const { lang: langParam } = await searchParams;
  if (!langParam) return metadataBase;
  return { ...metadataBase, robots: { index: false, follow: true } };
}

function formatDate(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

function displayTitle(post: BlogPostMeta): string {
  return stripBrandSuffix(getBlogSeoTitle(post));
}

// Covers live either in content/blog/images (relative name) or, in the
// managed production store, as absolute CDN URLs: use those as-is.
function coverUrl(cover?: string): string | undefined {
  if (!cover) return undefined;
  if (/^https?:\/\//i.test(cover)) return cover;
  return `/blog/images/${cover}`;
}

type LangFilter = "all" | "en" | "fr";

function parseLang(value: string | undefined): LangFilter {
  return value === "fr" || value === "en" ? value : "all";
}

function filterPosts(posts: BlogPostMeta[], lang: LangFilter): BlogPostMeta[] {
  return lang === "all" ? posts : posts.filter((post) => post.lang === lang);
}

function langHref(value: LangFilter): string {
  return value === "all" ? "/blog" : `/blog?lang=${value}`;
}

function readingTime(post: BlogPostMeta): string {
  return `${post.readingTime} ${post.lang === "fr" ? "min de lecture" : "min read"}`;
}

function readLabel(post: BlogPostMeta): string {
  return post.lang === "fr" ? "Lire l’article" : "Read article";
}

function PostCard({ post }: { post: BlogPostMeta }) {
  const cover = coverUrl(post.cover);
  return (
    <article className="vk-post-card vk-reveal">
      <Link
        className="vk-card-media"
        href={`/blog/${encodeURIComponent(post.slug)}`}
        aria-hidden
        tabIndex={-1}
      >
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" width={1200} height={630} loading="lazy" />
        ) : (
          <span aria-hidden style={{ display: "block", aspectRatio: "1200 / 630" }} />
        )}
      </Link>
      <div className="vk-card-body">
        <p className="vk-post-meta">
          {formatDate(post.date)} · {readingTime(post)}
        </p>
        <h3>
          <Link href={`/blog/${encodeURIComponent(post.slug)}`}>{displayTitle(post)}</Link>
        </h3>
        {post.description ? <p className="vk-post-excerpt">{post.description}</p> : null}
        <Link className="vk-readmore" href={`/blog/${encodeURIComponent(post.slug)}`}>
          {readLabel(post)} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const { lang: langParam } = await searchParams;
  const lang = parseLang(langParam);
  const allPosts = getAllPosts();
  const posts = filterPosts(allPosts, lang);
  const [lead, ...rest] = posts;
  const groups = lang === "all"
    ? [
        { lang: "en", label: "Articles in English", posts: rest.filter((post) => post.lang === "en") },
        { lang: "fr", label: "Articles en français", posts: rest.filter((post) => post.lang === "fr") },
      ]
    : [{ lang, label: lang === "fr" ? "Articles en français" : "Articles in English", posts: rest }];

  const leadCover = lead ? coverUrl(lead.cover) : undefined;

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--vk-bg)", color: "var(--vk-text)" }}>
      <RevealRuntime />
      {/* The blog lives on the English path only, so the nav language control
          is given an explicit target: on ?lang=fr it offers the English list
          instead of linking back to the page it is on (audit 2026-12-10). */}
      <LandingHeader
        langSwitchHref={blogLangHref(lang === "fr" ? "en" : "fr")}
        langSwitchTarget={lang === "fr" ? "en" : "fr"} />
      <main id="main-content" tabIndex={-1}>
        {/* Hero: display scale, not a 100vh block (spec §4.2) */}
        <section className="vk-page-hero">
          <div className="vk-hero-bg" aria-hidden />
          <div className="vk-container vk-hero-inner">
            <h1 className="vk-hero-in">Blog</h1>
            <p className="vk-hero-sub vk-hero-in" style={{ "--hd": "0.14s" } as CSSProperties}>
              {DESCRIPTION}
            </p>
            <nav className="vk-filters vk-hero-in" aria-label="Filter articles by language" style={{ "--hd": "0.28s" } as CSSProperties}>
              {(["all", "en", "fr"] as const).map((value) => (
                <Link
                  key={value}
                  href={langHref(value)}
                  aria-current={lang === value ? "page" : undefined}
                  className="vk-filter-pill"
                >
                  {value === "all" ? "All" : value.toUpperCase()}
                </Link>
              ))}
            </nav>
          </div>
        </section>

        <section className="vk-posts">
          <div className="vk-container">
            {lead ? (
              <article className="vk-featured vk-reveal">
                <Link className="vk-featured-media" href={`/blog/${encodeURIComponent(lead.slug)}`} aria-hidden tabIndex={-1}>
                  {leadCover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={leadCover} alt="" width={1200} height={630} loading="eager" />
                  ) : (
                    <span aria-hidden style={{ display: "block", aspectRatio: "1200 / 630" }} />
                  )}
                </Link>
                <div className="vk-featured-body">
                  <span className="vk-label">{lead.lang === "fr" ? "À la une" : "Featured"}</span>
                  <p className="vk-post-meta">
                    {formatDate(lead.date)} · {readingTime(lead)}
                  </p>
                  <h2>
                    <Link href={`/blog/${encodeURIComponent(lead.slug)}`}>{displayTitle(lead)}</Link>
                  </h2>
                  {lead.description ? <p className="vk-post-excerpt">{lead.description}</p> : null}
                  <Link className="vk-readmore" href={`/blog/${encodeURIComponent(lead.slug)}`}>
                    {readLabel(lead)} <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            ) : null}

            <div className="vk-posts-head vk-reveal">
              <h2>
                {lang === "all" ? "All articles" : lang === "fr" ? "Articles en français" : "Articles in English"}
                <span className="vk-post-meta" style={{ marginLeft: 12 }}>
                  {posts.length}
                </span>
              </h2>
            </div>

            {posts.length === 0 ? (
              <p className="vk-post-excerpt">No posts published yet.</p>
            ) : (
              groups.map((group) =>
                group.posts.length > 0 ? (
                  <div key={group.lang} style={{ marginBottom: 40 }}>
                    {lang === "all" ? (
                      <h3 className="vk-post-meta" style={{ margin: "0 0 12px" }}>
                        {group.label}
                      </h3>
                    ) : null}
                    <div className="vk-post-grid" data-stagger>
                      {group.posts.map((post) => (
                        <PostCard key={post.slug} post={post} />
                      ))}
                    </div>
                  </div>
                ) : null,
              )
            )}
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}