import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { withBrandSuffix } from "@/lib/seoTitle";
import { BreadcrumbScript } from "@/lib/schema";
import { getSiteOrigin } from "@/lib/siteUrl";
import { MIGRATION_PAGES, getMigrationPage } from "@/lib/migrationPages";
import { MigrationView } from "@/components/migrate/MigrationView";
import { buildFaqPageJsonLd } from "@/lib/seoFaq";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return MIGRATION_PAGES.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = getMigrationPage(slug);
  if (!page) return {};
  const copy = page.en;
  return {
    title: withBrandSuffix(copy.title),
    description: copy.description,
    alternates: {
      canonical: `/migrate/${slug}`,
      languages: {
        "x-default": `/migrate/${slug}`,
        en: `/migrate/${slug}`,
        fr: `/fr/migrate/${slug}`
      }
    },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "article",
      alternateLocale: ["fr_FR"],
      locale: "en_US",
      title: withBrandSuffix(copy.title),
      description: copy.description,
      url: `/migrate/${slug}`
    },
    twitter: {
      card: "summary_large_image",
      title: withBrandSuffix(copy.title),
      description: copy.description
    }
  };
}

export default async function MigratePage({ params }: Props) {
  const { slug } = await params;
  const page = getMigrationPage(slug);
  if (!page) notFound();

  const origin = getSiteOrigin();
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  // Same entries as the FAQ rendered by MigrationView.
  const faqJsonLd = page.en.faq?.length
    ? buildFaqPageJsonLd(page.en.faq, {
        url: `${origin}/migrate/${page.slug}`,
        inLanguage: "en-US"
      })
    : null;

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
          { name: "Home", item: "/" },
          { name: "Migration", item: `/migrate/${page.slug}` }
        ].map((item) =>
          item.item.startsWith("/") ? { ...item, item: `${origin}${item.item}` } : item
        )}
      />
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      ) : null}
      <MigrationView page={page} lang="en" />
    </>
  );
}
