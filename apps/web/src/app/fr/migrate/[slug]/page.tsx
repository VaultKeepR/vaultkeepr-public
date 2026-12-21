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
  const copy = page.fr;
  return {
    title: withBrandSuffix(copy.title),
    description: copy.description,
    alternates: {
      canonical: `/fr/migrate/${slug}`,
      languages: {
        "x-default": `/migrate/${slug}`,
        en: `/migrate/${slug}`,
        fr: `/fr/migrate/${slug}`
      }
    },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "article",
      alternateLocale: ["en_US"],
      locale: "fr_FR",
      title: withBrandSuffix(copy.title),
      description: copy.description,
      url: `/fr/migrate/${slug}`
    },
    twitter: {
      card: "summary_large_image",
      title: withBrandSuffix(copy.title),
      description: copy.description
    }
  };
}

export default async function MigrateFrPage({ params }: Props) {
  const { slug } = await params;
  const page = getMigrationPage(slug);
  if (!page) notFound();

  const origin = getSiteOrigin();
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  // Mêmes entrées que la FAQ rendue par MigrationView, jamais une traduction
  // intermédiaire : le JSON-LD reprend la copie affichée.
  const faqJsonLd = page.fr.faq?.length
    ? buildFaqPageJsonLd(page.fr.faq, {
        url: `${origin}/fr/migrate/${page.slug}`,
        inLanguage: "fr-FR"
      })
    : null;

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
          { name: "Accueil", item: `${origin}/fr` },
          { name: "Migration", item: `${origin}/fr/migrate/${page.slug}` }
        ]}
      />
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      ) : null}
      <MigrationView page={page} lang="fr" />
    </>
  );
}
