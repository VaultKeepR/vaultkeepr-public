import type { Metadata } from "next";
import Link from "next/link";
import { Shield, ArrowRight, KeyRound } from "lucide-react";
import { FORGOT_SERVICES } from "@/data/pSeoData";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { ParticleBackground } from "@/components/landing/ParticleBackground";

export const metadata: Metadata = {
  title: `Réinitialisation de Mot de Passe Perdu | ${APP_NAME}`,
  description:
    "Guides officiels et procédures pas à pas pour récupérer vos mots de passe et accès sur Google, Apple, Facebook, Netflix, etc.",
  alternates: {
    canonical: "/fr/mot-de-passe-oublie",
    languages: {
      "x-default": "/forgot-password",
      en: "/forgot-password",
      fr: "/fr/mot-de-passe-oublie"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Réinitialisation de Mot de Passe Perdu | ${APP_NAME}`,
    description:
      "Retrouvez les liens directs et les étapes officielles de récupération pour vos comptes et mots de passe perdus ou oubliés.",
    url: "/fr/mot-de-passe-oublie"
  },
  twitter: {
    card: "summary_large_image",
    title: `Réinitialisation de Mot de Passe Perdu | ${APP_NAME}`,
    description:
      "Retrouvez les liens directs et les étapes officielles de récupération pour vos comptes et mots de passe perdus ou oubliés."
  }
};

export default function ForgotPasswordIndexPageFr() {
  const origin = getSiteOrigin();
  const servicesList = Object.values(FORGOT_SERVICES);

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
      <ParticleBackground />
      <div className="relative z-10">
        <LandingHeader />

        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-16 sm:py-24">
          {}
          <div className="text-center mb-16 relative">
            <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight mt-3 mb-6">
              Mot de passe oublié ?
            </h1>
            <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
              Perdre l'accès à un compte est frustrant. Nous avons rassemblé les canaux officiels de récupération et les procédures de réinitialisation pour les services en ligne les plus populaires. Sélectionnez un service pour démarrer.
            </p>
          </div>

          {}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
            {servicesList.map((service) =>
            <div
              key={service.slug}
              className="border border-white/10 hover:border-vk-accent/30 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-6 flex flex-col justify-between transition-all duration-300 group hover:shadow-lg hover:shadow-red-950/20">

                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-bold text-lg text-white group-hover:text-vk-accent transition-colors">
                      Reset {service.name}
                    </span>
                    <KeyRound className="w-4 h-4 text-vk-soft group-hover:text-vk-accent transition-colors" />
                  </div>
                  <p className="text-sm text-vk-muted mb-6 leading-relaxed">
                    Liens officiels de récupération, étapes de validation et conseils de sécurité pour réinitialiser votre mot de passe {service.name}.
                  </p>
                </div>
                <Link
                href={`/fr/mot-de-passe-oublie/${service.slug}`}
                className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold bg-white/5 border border-white/10 hover:bg-vk-accent-solid hover:border-vk-accent text-white transition-all group-hover:shadow-md">

                  Procédures de Reset <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>

          {}
          <div className="border border-red-950/40 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
            <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
            <Shield className="w-12 h-12 text-vk-accent mx-auto mb-6" />
            <h2 className="text-2xl sm:text-3xl font-black mb-4">
              Ne perdez plus jamais un mot de passe
            </h2>
            <p className="text-vk-muted text-sm sm:text-base max-w-xl mx-auto mb-8">
              Enregistrez vos nouveaux identifiants générés en toute sécurité dans VaultKeepR. Chiffrement local sur votre appareil, synchronisation décentralisée via IPFS.
            </p>
            <Link href="/fr/download" className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all shadow-lg shadow-vk-accent/25">
              Télécharger VaultKeepR
            </Link>
          </div>
        </div>

        <LandingFooter />
      </div>
    </main>);

}
