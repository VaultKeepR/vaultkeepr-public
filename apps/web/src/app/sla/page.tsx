import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { Logo } from "@/components/Logo";
import { LegalLanguageSwitch } from "@/components/legal/LegalLanguageSwitch";
import { slaSections } from "@/lib/legal/enterprise-docs";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";

export const metadata: Metadata = {
  title: `Service Level Agreement (SLA) | ${APP_NAME}`,
  description:
    "VaultKeepR Enterprise SLA — uptime commitments, support response times and service credits for Business and Enterprise plans.",
  alternates: { canonical: "/sla", languages: { en: "/sla", fr: "/fr/sla" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Service Level Agreement | ${APP_NAME}`,
    url: "/sla"
  }
};

export default function SlaPage() {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background">
      <LandingHeader />

      <div className="max-w-3xl mx-auto px-6 py-16">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <Logo className="w-8 h-8" />
            <h1 className="text-2xl font-bold">Service Level Agreement</h1>
          </div>
          <LegalLanguageSwitch current="en" enPath="/sla" frPath="/fr/sla" />
        </div>
        <p className="text-sm text-vk-muted mb-10">
          Applies to VaultKeepR Business &amp; Enterprise subscriptions. See also the{" "}
          <Link href="/dpa" className="text-vk-accent underline hover:no-underline">Data Processing Agreement</Link>.
        </p>

        <div className="space-y-10">
          {slaSections("en").map((section) => (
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
          Questions? Contact{" "}
          <a href="mailto:support@vaultkeepr.xyz" className="text-vk-accent underline">support@vaultkeepr.xyz</a>.
        </p>
      </div>

      <LandingFooter />
    </main>
  );
}
