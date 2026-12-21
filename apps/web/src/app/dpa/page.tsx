import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { Logo } from "@/components/Logo";
import { LegalLanguageSwitch } from "@/components/legal/LegalLanguageSwitch";
import { dpaSections, DPA_VERSION } from "@/lib/legal/enterprise-docs";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";

export const metadata: Metadata = {
  title: `Data Processing Agreement (DPA) | ${APP_NAME}`,
  description:
    `VaultKeepR Enterprise Data Processing Agreement — roles, security measures, subprocessors and obligations under GDPR for the password manager with zero-knowledge encryption.`,
  alternates: { canonical: "/dpa", languages: { en: "/dpa", fr: "/fr/dpa" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Data Processing Agreement | ${APP_NAME}`,
    url: "/dpa"
  }
};

export default function DpaPage() {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background">
      <LandingHeader />

      <div className="max-w-3xl mx-auto px-6 py-16">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <Logo className="w-8 h-8" />
            <h1 className="text-2xl font-bold">Data Processing Agreement</h1>
          </div>
          <LegalLanguageSwitch current="en" enPath="/dpa" frPath="/fr/dpa" />
        </div>
        <p className="text-sm text-vk-muted mb-2">
          Version {DPA_VERSION} — DPA incorporated by reference into every VaultKeepR
          Business &amp; Enterprise contract. Acceptance is recorded per organisation
          in the admin console.
        </p>
        <p className="text-sm text-vk-muted mb-10">
          This agreement supplements the{" "}
          <Link href="/terms" className="text-vk-accent underline hover:no-underline">
            Terms of Service
          </Link>{" "}
          and applies to zero-knowledge encrypted services.
        </p>

        <div className="space-y-10">
          {dpaSections("en").map((section) => (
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
          Questions about this DPA? Contact <a href="mailto:legal@vaultkeepr.xyz" className="text-vk-accent underline">legal@vaultkeepr.xyz</a>.
        </p>
      </div>

      <LandingFooter />
    </main>
  );
}
