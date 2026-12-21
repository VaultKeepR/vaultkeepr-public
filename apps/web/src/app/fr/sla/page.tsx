import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { Logo } from "@/components/Logo";
import { LegalLanguageSwitch } from "@/components/legal/LegalLanguageSwitch";
import { slaSections } from "@/lib/legal/enterprise-docs";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";

export const metadata: Metadata = {
  title: "Accord de niveau de service (SLA)",
  description:
    "SLA VaultKeepR Entreprise — engagements de disponibilité, délais de support et crédits de service pour les plans Business et Entreprise.",
  alternates: { canonical: "/fr/sla", languages: { "x-default": "/sla", en: "/sla", fr: "/fr/sla" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Accord de niveau de service | ${APP_NAME}`,
    url: "/fr/sla"
  }
};

export default function FrSlaPage() {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background">
      <LandingHeader />

      <div className="max-w-3xl mx-auto px-6 py-16">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <Logo className="w-8 h-8" />
            <h1 className="text-2xl font-bold">Accord de niveau de service</h1>
          </div>
          <LegalLanguageSwitch current="fr" enPath="/sla" frPath="/fr/sla" />
        </div>
        <p className="text-sm text-vk-muted mb-10">
          Applicable aux abonnements VaultKeepR Business &amp; Entreprise. Voir aussi
          l'{" "}
          <Link href="/fr/dpa" className="text-vk-accent underline hover:no-underline">
            accord de traitement des données
          </Link>.
        </p>

        <div className="space-y-10">
          {slaSections("fr").map((section) => (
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
          Questions ? Contactez{" "}
          <a href="mailto:support@vaultkeepr.xyz" className="text-vk-accent underline">support@vaultkeepr.xyz</a>.
        </p>
      </div>

      <LandingFooter />
    </main>
  );
}
