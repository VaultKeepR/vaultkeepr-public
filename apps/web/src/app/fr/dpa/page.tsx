import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { Logo } from "@/components/Logo";
import { LegalLanguageSwitch } from "@/components/legal/LegalLanguageSwitch";
import { dpaSections } from "@/lib/legal/enterprise-docs";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";

export const metadata: Metadata = {
  title: "Accord de traitement des données (DPA)",
  description:
    "DPA VaultKeepR Entreprise — rôles, mesures de sécurité, sous-traitants et obligations RGPD pour le gestionnaire de mots de passe à chiffrement zero-knowledge.",
  alternates: { canonical: "/fr/dpa", languages: { "x-default": "/dpa", en: "/dpa", fr: "/fr/dpa" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Accord de traitement des données | ${APP_NAME}`,
    url: "/fr/dpa"
  }
};

export default function FrDpaPage() {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background">
      <LandingHeader />

      <div className="max-w-3xl mx-auto px-6 py-16">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <Logo className="w-8 h-8" />
            <h1 className="text-2xl font-bold">Accord de traitement des données</h1>
          </div>
          <LegalLanguageSwitch current="fr" enPath="/dpa" frPath="/fr/dpa" />
        </div>
        <p className="text-sm text-vk-muted mb-2">
          Version « 2026-08 » — la DPA est incorporée par référence à tout contrat
          VaultKeepR Business &amp; Entreprise. L'acceptation est enregistrée par
          organisation dans la console d'administration.
        </p>
        <p className="text-sm text-vk-muted mb-10">
          Cet accord complète les{" "}
          <Link href="/fr/terms" className="text-vk-accent underline hover:no-underline">
            conditions d'utilisation
          </Link>{" "}
          et s'applique aux services chiffrés en zero-knowledge.
        </p>

        <div className="space-y-10">
          {dpaSections("fr").map((section) => (
            <section key={section.title}>
              <h2 className="text-lg font-semibold mb-3">{section.title}</h2>
              <div className="space-y-2 text-sm leading-relaxed text-vk-muted">
                {section.body.map((p) => (
                  <p key={p.slice(0, 24)}>{p}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-12 text-xs text-vk-muted">
          Questions sur cette DPA ? Contactez{" "}
          <a href="mailto:legal@vaultkeepr.xyz" className="text-vk-accent underline">legal@vaultkeepr.xyz</a>.
        </p>
      </div>

      <LandingFooter />
    </main>
  );
}
