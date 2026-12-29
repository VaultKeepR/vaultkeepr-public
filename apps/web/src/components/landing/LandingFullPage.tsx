"use client";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { HeroSection } from "@/components/landing/HeroSection";
import { ReceiptsSection } from "@/components/landing/ReceiptsSection";
import { FounderSection } from "@/components/landing/FounderSection";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { AgentSection } from "@/components/landing/AgentSection";
import { MiniPricing } from "@/components/landing/MiniPricing";
import { CTASection } from "@/components/landing/CTASection";
import { RevealRuntime } from "@/components/site/RevealRuntime";
import { WorksWithMarquee } from "@/components/site/WorksWithMarquee";
import { useLocale } from "@/context/LocaleContext";
import type { ScorecardSnapshot } from "@/lib/scorecard";
import Link from "next/link";

/**
 * Landing, redesign of 2026-11 (design spec §4.1): sticky nav, hero with the
 * real app capture, "works with" band, then receipts / quote / steps / features
 * / pricing / final CTA, all in the glass-on-crimson kit.
 *
 * Server-rendered by default (no ssr:false): no ghost regions, no CLS. The only
 * client behaviour is the entrance animation runtime (zero dependency).
 */
interface LandingFullPageProps {
  scorecard?: ScorecardSnapshot | null;
}

export function LandingFullPage({ scorecard = null }: LandingFullPageProps = {}) {
  const { locale } = useLocale();
  const downloadHref = locale === "fr" ? "/fr/download" : "/download";

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="min-h-screen relative antialiased"
      style={{ backgroundColor: "var(--vk-bg)", color: "var(--vk-text)" }}
    >
      <RevealRuntime />
      <div className="relative z-10">
        <LandingHeader />

        <HeroSection ctaHref={downloadHref} />
        <WorksWithMarquee />
        {locale === "fr" && (
          <section className="mx-auto max-w-5xl px-4 sm:px-6 py-10">
            <h2 className="text-xl font-bold mb-4" style={{ color: "var(--vk-text)" }}>
              Pour aller plus loin
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 text-sm">
              <li><Link className="text-vk-accent hover:underline" href="/fr/gestionnaire-mots-de-passe">Comment choisir un gestionnaire de mots de passe</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/fr/auto-heberge">Auto-hébergement</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/fr/compare">Comparatifs</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/blog/gestionnaire-mots-de-passe-open-source">Ce que « open source » couvre vraiment</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/blog/meilleur-gestionnaire-sans-email">Gestionnaire sans email ni compte</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/blog/vaultkeepr-face-a-1password">VaultKeepR face à 1Password</Link></li>
            </ul>
            <h3 className="text-base font-semibold mt-8 mb-3" style={{ color: "var(--vk-text)" }}>
              Quitter un autre gestionnaire
            </h3>
            <ul className="grid gap-3 sm:grid-cols-2 text-sm">
              <li><Link className="text-vk-accent hover:underline" href="/fr/migrate">Tous les guides de migration</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/fr/migrate/1password">Migrer depuis 1Password</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/fr/migrate/bitwarden">Migrer depuis Bitwarden</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/fr/migrate/lastpass">Migrer depuis LastPass</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/fr/migrate/keeper">Migrer depuis Keeper</Link></li>
              <li><Link className="text-vk-accent hover:underline" href="/fr/migrate/apple-keychain">Migrer depuis Trousseau iCloud</Link></li>
            </ul>
          </section>
        )}
        <ReceiptsSection scorecard={scorecard} />
        <FounderSection />
        <HowItWorks />
        <FeaturesSection />
        <AgentSection />
        <MiniPricing />
        <CTASection ctaHref={downloadHref} />

        <LandingFooter />
      </div>
    </main>
  );
}