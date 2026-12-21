import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Shield, ArrowRight, ArrowUpDown } from "lucide-react";
import { COMPETITORS } from "@/data/pSeoData";
import { isPasswordComparison } from "@/lib/compareContent";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";

export const metadata: Metadata = {
  title: `Comparatifs : alternatives aux gestionnaires | ${APP_NAME}`,
  description:
    "Comparatifs détaillés entre VaultKeepR et 1Password, Bitwarden, LastPass : chiffrement, architecture décentralisée et vie privée.",
  alternates: {
    canonical: "/fr/compare",
    languages: {
      "x-default": "/compare",
      en: "/compare",
      fr: "/fr/compare"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Comparatifs : alternatives aux gestionnaires | ${APP_NAME}`,
    description:
      "Comparatifs détaillés de sécurité et de confidentialité entre VaultKeepR et les gestionnaires de mots de passe traditionnels.",
    url: "/fr/compare"
  },
  twitter: {
    card: "summary_large_image",
    title: `Comparatifs : alternatives aux gestionnaires | ${APP_NAME}`,
    description:
      "Comparatifs détaillés de sécurité et de confidentialité entre VaultKeepR et les gestionnaires de mots de passe traditionnels."
  }
};

export default async function CompareIndexPageFr() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();
  const competitorsList = Object.values(COMPETITORS).filter(isPasswordComparison);

  return (
    <>
      <LandingHeader />
      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
      <div className="relative z-10">
        <BreadcrumbScript
          nonce={nonce}
          items={[
          { name: "Accueil", item: "/fr" },
          { name: "Comparatifs", item: "/fr/compare" }]
          } />


        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-16 sm:py-24">
          {}
          <div className="text-center mb-16 relative">
            <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight mt-3 mb-6">
              VaultKeepR <span className="text-vk-accent">vs</span> Le Marché
            </h1>
            <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
              Comment se situe VaultKeepR face aux gestionnaires de mots de passe traditionnels ? Sélectionnez un service ci-dessous pour comparer les méthodes de chiffrement, l'hébergement et la souveraineté.
            </p>
          </div>

          {}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
            {competitorsList.map((comp) =>
            <div
              key={comp.slug}
              className="border border-white/10 hover:border-vk-accent/30 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-6 flex flex-col justify-between transition-all duration-300 group hover:shadow-lg hover:shadow-red-950/20">

                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-bold text-xl text-white group-hover:text-vk-accent transition-colors">
                      {APP_NAME} <span className="text-xs font-semibold text-[var(--vk-text-muted)] mx-1">vs</span> {comp.name}
                    </span>
                    <ArrowUpDown className="w-4 h-4 text-vk-soft group-hover:text-vk-accent transition-colors" />
                  </div>
                  <p className="text-sm text-vk-muted mb-6 leading-relaxed">
                    Comparez les spécifications techniques, tarifs et architectures de sécurité entre VaultKeepR et {comp.name}.
                  </p>
                </div>
                <Link
                href={`/fr/compare/${comp.slug}`}
                className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold bg-white/5 border border-white/10 hover:bg-vk-accent-solid hover:border-vk-accent text-white transition-all group-hover:shadow-md">

                  Voir le Comparatif <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>

          {}
          <div className="border border-red-950/40 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
            <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
            <Shield className="w-12 h-12 text-vk-accent mx-auto mb-6" />
            <h2 className="text-2xl sm:text-3xl font-black mb-4">
              Un coffre local avec synchronisation IPFS
            </h2>
            <p className="text-vk-muted text-sm sm:text-base max-w-xl mx-auto mb-8">
              VaultKeepR conserve un coffre local chiffré et synchronise un bloc chiffré
              via IPFS. L'accès distant dépend des passerelles et du maintien de l'épinglage.
              Gardez une sauvegarde indépendante. La récupération Shamir 3-sur-5 fait partie de Premium.
            </p>
            <Link href="/fr/download" className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all shadow-lg shadow-vk-accent/25">
              Essayer Gratuitement
            </Link>
          </div>
        </div>

        <LandingFooter />
      </div>
      </main>
    </>);

}
