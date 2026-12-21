import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { headers } from "next/headers";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { getAllPosts, getPostBySlug, isBlogSlug } from "@/lib/blogUtils";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin, toAbsoluteUrl } from "@/lib/siteUrl";
import { resolveBlogTranslationTwin, resolveHreflangLanguages } from "@/lib/blogTranslations";
import { blogLangHref } from "@/lib/i18nRouting";
import { BreadcrumbScript } from "@/lib/schema";
import { Faq } from "@/components/landing/Faq";
import { ReadingProgress } from "@/components/blog/ReadingProgress";
import { ShareBar } from "@/components/blog/ShareBar";
import { ReadInFrench } from "@/components/blog/ReadInFrench";
import { getBlogRelatedLinks } from "@/lib/blogRelatedLinks";
import { getBlogSeoTitle, stripBrandSuffix } from "@/lib/blogSeo";
import { blogFallbackPath } from "@/lib/blogRedirects";
import { renderBlogMarkdown } from "@/lib/blogRender";
import { addHeadingIds } from "@/lib/blogToc";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { RevealRuntime } from "@/components/site/RevealRuntime";
import { Toc } from "@/components/site/Toc";

// Read from disk at request time: publishing a post is a file drop, no
// rebuild and no server restart.
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{slug: string;}>;
};

// Covers live either in content/blog/images (relative name) or, in the
// managed production store, as absolute CDN URLs: use those as-is.
function coverUrl(cover?: string): string | undefined {
  if (!cover) return undefined;
  if (/^https?:\/\//i.test(cover)) return cover;
  return `/blog/images/${cover}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isBlogSlug(slug)) return {};
  const post = getPostBySlug(slug);
  if (!post) return { robots: { index: false, follow: true } };
  const title = getBlogSeoTitle(post);
  // Reciprocal fr/en/x-default hreflang cluster, only on confirmed translation
  // pairs (see @/lib/blogTranslations) and only when both sides resolve.
  const hreflang = resolveHreflangLanguages(slug, getPostBySlug, getSiteOrigin());
  // Prefer the pre-rendered static card (public/og) over the dynamic route:
  // richer visuals, cached by the CDN, no per-request rendering cost.
  const staticOg = join(process.cwd(), "public", "og", `${slug}.png`);
  const image =
    coverUrl(post.cover) ??
    (existsSync(staticOg) ? `/og/${slug}.png` : `/blog/${slug}/opengraph-image`);
  return {
    title,
    description: post.description,
    alternates: {
      canonical: `/blog/${slug}`,
      ...(hreflang ? { languages: hreflang } : {})
    },
    authors: [{ name: post.author }],
    keywords: post.tags.length > 0 ? post.tags : undefined,
    openGraph: {
      type: "article",
      title,
      description: post.description,
      url: `/blog/${slug}`,
      publishedTime: post.date,
      modifiedTime: post.modified,
      locale: post.lang === "fr" ? "fr_FR" : "en_US",
      images: [{ url: image }]
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: post.description,
      images: [image]
    }
  };
}

function formatDate(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

export default async function BlogArticlePage({ params }: PageProps) {
  const { slug } = await params;
  if (!isBlogSlug(slug)) notFound();
  const post = getPostBySlug(slug);
  if (!post) {
    // Legacy /blog/<slug> URLs for articles that no longer exist anywhere:
    // keep the old fallback redirect instead of a dead end.
    const fallback = blogFallbackPath(slug, "en");
    if (fallback) permanentRedirect(fallback);
    notFound();
  }
  // Markdown headings ship without anchors: add ids so the sticky TOC and
  // deep links land on the right section (additive, copy untouched).
  const html = addHeadingIds(renderBlogMarkdown(post.content, post.lang));
  const image = coverUrl(post.cover);
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();
  const imageUrl = toAbsoluteUrl(
    image ?? `/blog/${slug}/opengraph-image`,
    origin
  );
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: stripBrandSuffix(getBlogSeoTitle(post)),
    description: post.description,
    datePublished: post.date,
    dateModified: post.modified ?? post.date,
    inLanguage: post.lang === "fr" ? "fr-FR" : "en-US",
    image: imageUrl,
    mainEntityOfPage: `${origin}/blog/${slug}`,
    author: {
      "@type": "Person",
      name: post.author,
      jobTitle: "Founder",
      url: `${origin}/about`,
      sameAs: ["https://x.com/0xjust1"]
    },
    publisher: { "@type": "Organization", name: APP_NAME }
  };
  const faqJsonLd = post.faq?.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: post.faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer }
        }))
      }
    : null;
  const others = getAllPosts().filter((p) => p.slug !== slug).slice(0, 2);
  // Language switch: the twin article when the pair exists, otherwise the
  // filtered list in the target language. Before 2026-12-10 an unpaired
  // article offered a translation that pointed back at itself.
  const twin = resolveBlogTranslationTwin(slug, getPostBySlug);
  const switchTarget = post.lang === "fr" ? "en" : "fr";
  const langSwitchHref = twin ? `/blog/${twin.slug}` : blogLangHref(switchTarget);
  const role = post.lang === "fr" ? "Fondateur de VaultKeepR" : "Founder of VaultKeepR";
  const relatedLinks = getBlogRelatedLinks(slug);

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--vk-bg)", color: "var(--vk-text)" }}>
      <ReadingProgress />
      <RevealRuntime />
      <LandingHeader langSwitchHref={langSwitchHref} langSwitchTarget={switchTarget} />
      <BreadcrumbScript
        nonce={nonce}
        items={[
          { name: "Home", item: "/" },
          { name: "Blog", item: "/blog" },
          { name: post.title, item: `/blog/${slug}` }
        ]}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      ) : null}
      <main id="main-content" tabIndex={-1}>
        <div className="vk-container vk-post-shell">
          <div className="vk-post-layout">
            <article className="vk-post-col">
              <Link className="vk-back-link" href="/blog">
                <span aria-hidden="true">←</span> Blog
              </Link>
              {!twin ? (
                <p className="vk-post-meta vk-post-meta-row" data-testid="blog-language-list-link">
                  <Link
                    className="text-vk-accent hover:underline"
                    href={langSwitchHref}
                    hrefLang={switchTarget}
                  >
                    {post.lang === "fr" ? "Articles in English" : "Articles en français"}
                  </Link>
                </p>
              ) : null}
              <h1>{stripBrandSuffix(getBlogSeoTitle(post))}</h1>
              <p className="vk-post-meta vk-post-meta-row">
                {formatDate(post.date)} · {post.readingTime} min read
              </p>
              {post.tags.length > 0 ? (
                <div className="vk-post-tags" aria-label="Tags">
                  {post.tags.map((tag) => (
                    <span className="vk-tag-mono" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}
              {image ? (
                <figure className="vk-cover-card vk-reveal" style={{ margin: 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image}
                    alt={post.coverAlt || ""}
                    width={1200}
                    height={630}
                    loading="eager"
                  />
                </figure>
              ) : null}

              <div className="vk-byline">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/blog/images/justin-lacroix.jpg"
                  alt="Justin Lacroix"
                  width={256}
                  height={256}
                  loading="lazy"
                />
                <div>
                  <p className="vk-byline-name">Justin Lacroix</p>
                  <p className="vk-byline-role">
                    {role} · @0xjust1
                  </p>
                </div>
              </div>

              <div className="vk-post-body" dangerouslySetInnerHTML={{ __html: html }} />

              {relatedLinks.length > 0 ? (
                <p className="vk-post-related" style={{ marginTop: 28 }}>
                  Next step:{" "}
                  {relatedLinks.map((link, index) => (
                    <span key={link.href}>
                      {index > 0 ? " · " : null}
                      <Link href={link.href}>{link.label}</Link>
                    </span>
                  ))}
                </p>
              ) : null}

              <div style={{ marginTop: 34 }}>
                <ShareBar url={`${origin}/blog/${slug}`} title={post.title} lang={post.lang} />
              </div>

              {post.lang === "en" ? <ReadInFrench /> : null}

              <aside className="vk-author-card vk-reveal" aria-label="About the author">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/blog/images/justin-lacroix.jpg"
                  alt="Justin Lacroix"
                  width={256}
                  height={256}
                  loading="lazy"
                />
                <div className="who">
                  <p className="name">Justin Lacroix</p>
                  <p className="role">{role} · @0xjust1</p>
                </div>
                <a
                  className="x-link"
                  href="https://x.com/0xjust1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  @0xjust1
                </a>
              </aside>

              {post.faq?.length ? (
                <section style={{ marginTop: 48 }}>
                  <h2 className="vk-keep-head" style={{ margin: "0 0 18px", fontSize: "1.45rem" }}>
                    FAQ
                  </h2>
                  <Faq items={post.faq.map((f) => ({ question: f.question, answer: f.answer }))} />
                </section>
              ) : null}

              {others.length > 0 ? (
                <>
                  <div className="vk-keep-head vk-reveal">
                    <h2>Keep reading</h2>
                  </div>
                  <div className="vk-keep-grid" data-stagger>
                    {others.map((p) => (
                      <article className="vk-keep-card vk-reveal" key={p.slug}>
                        <span className="vk-tag-mono">
                          {formatDate(p.date)} · {p.readingTime} min read
                        </span>
                        <h3>
                          <Link href={`/blog/${encodeURIComponent(p.slug)}`}>{p.title}</Link>
                        </h3>
                        {p.description ? <p>{p.description}</p> : null}
                      </article>
                    ))}
                  </div>
                </>
              ) : null}
            </article>

            <Toc
              rootSelector=".vk-post-body"
              label={post.lang === "fr" ? "Sur cette page" : "On this page"}
            />
          </div>
        </div>
      </main>
      <LandingFooter variant="compact" />
    </div>
  );
}