import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { ArrowRight, Download, Shield } from "lucide-react";
import { MIGRATION_PAGES } from "@/lib/migrationPages";
import { withBrandSuffix } from "@/lib/seoTitle";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";

// Hub francophone des six guides de migration hébergés sur le site. Il
// remplace l'ancienne 308 vers docs.vaultkeepr.xyz/fr/migrate : chaque guide
// reçoit ainsi un lien interne explorable depuis le site, et la documentation
// (catalogue élargi) reste accessible en bas de page.
export const metadata: Metadata = {
  title: withBrandSuffix("Guides de migration vers VaultKeepR"),
  description:
    "Passez à VaultKeepR : guides pas à pas pour exporter et importer depuis 1Password, Bitwarden et Vaultwarden, LastPass, Keeper et Trousseau Apple.",
  alternates: {
    canonical: "/fr/migrate",
    languages: {
      "x-default": "/migrate",
      en: "/migrate",
      fr: "/fr/migrate"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: withBrandSuffix("Guides de migration vers VaultKeepR"),
    description:
      "Exporter depuis votre gestionnaire actuel, importer dans VaultKeepR, puis vérifier chaque entrée avant de supprimer l’export en clair.",
    url: "/fr/migrate"
  },
  twitter: {
    card: "summary_large_image",
    title: withBrandSuffix("Guides de migration vers VaultKeepR"),
    description:
      "Exporter depuis votre gestionnaire actuel, importer dans VaultKeepR, puis vérifier chaque entrée avant de supprimer l’export en clair."
  }
};

export default async function MigrateHubPageFr() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();

  return (
    <>
      <LandingHeader />
      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
      <div className="relative z-10">
        <BreadcrumbScript
          nonce={nonce}
          items={[
          { name: "Accueil", item: `${origin}/fr` },
          { name: "Migration", item: `${origin}/fr/migrate` }]
          } />

        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-16 sm:py-24">
          <div className="text-center mb-16 relative">
            <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight mt-3 mb-6">
              Migrer vers VaultKeepR
            </h1>
            <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
              Chaque guide exporte votre coffre actuel, l’importe sur votre
              appareil et liste les champs à vérifier avant de supprimer le
              fichier d’export en clair. Choisissez votre gestionnaire actuel.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-6 mb-16">
            {MIGRATION_PAGES.map((page) =>
            <Link
              key={page.slug}
              href={`/fr/migrate/${page.slug}`}
              className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 hover:border-vk-accent/40 transition-colors">

                <div className="flex items-center gap-3 mb-3">
                  <Shield className="w-5 h-5 text-vk-accent" strokeWidth={2} />
                  <h2 className="text-lg font-bold">{page.fr.h1}</h2>
                </div>
                <p className="text-sm text-vk-muted leading-relaxed mb-4">
                  {page.fr.description}
                </p>
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-vk-accent">
                  Lire le guide <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                </span>
              </Link>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
            <h2 className="text-xl font-bold mb-3">
              Vous venez d’un autre gestionnaire ?
            </h2>
            <p className="text-sm text-vk-muted leading-relaxed mb-4">
              La documentation couvre plus de sources, dont Proton Pass, Dashlane,
              KeePass, Google Password Manager, Keeper, RoboForm et Enpass,
              ainsi que les exports CSV simples et les imports sans coffre
              exportable.{" "}
              <a
                className="text-vk-accent hover:underline"
                href="https://docs.vaultkeepr.xyz/fr/migrate">

                Tous les guides de migration dans la documentation
              </a>
              . Voir aussi{" "}
              <Link className="text-vk-accent hover:underline" href="/fr/auto-heberge">
                l’auto-hébergement
              </Link>
              .
            </p>
            <Link
              href="/fr/download"
              className="inline-flex items-center gap-2 text-sm font-semibold text-vk-accent hover:underline">

              <Download className="w-4 h-4" strokeWidth={2.5} />
              Installer VaultKeepR, puis ouvrir Réglages &gt; Données &gt; Importer
            </Link>
          </div>
        </div>

        <LandingFooter />
      </div>
      </main>
    </>);

}
