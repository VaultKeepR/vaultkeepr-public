import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Download, Shield } from "lucide-react";
import { MIGRATION_PAGES } from "@/lib/migrationPages";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { BreadcrumbScript } from "@/lib/schema";
import { headers } from "next/headers";

// Hub of the six migration guides hosted on the site. It replaces the old
// 308 to docs.vaultkeepr.xyz/migrate so that every guide has a crawlable
// internal link from the site itself; the docs hub keeps its own deeper
// catalogue of further sources) and is linked at the bottom of this page.
export const metadata: Metadata = {
  title: `Password Manager Migration Guides | ${APP_NAME}`,
  description:
    "Move your vault to VaultKeepR: step-by-step export and import guides for 1Password, Bitwarden and Vaultwarden, LastPass, Keeper and Apple Keychain.",
  alternates: {
    canonical: "/migrate",
    languages: {
      "x-default": "/migrate",
      en: "/migrate",
      fr: "/fr/migrate"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Password Manager Migration Guides | ${APP_NAME}`,
    description:
      "Export from your current password manager, import into VaultKeepR, and verify every entry before deleting the plaintext export.",
    url: "/migrate"
  },
  twitter: {
    card: "summary_large_image",
    title: `Password Manager Migration Guides | ${APP_NAME}`,
    description:
      "Export from your current password manager, import into VaultKeepR, and verify every entry before deleting the plaintext export."
  }
};

export default async function MigrateHubPage() {
  const origin = getSiteOrigin();
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: `${origin}/` },
        { name: "Migration", item: `${origin}/migrate` }]
        } />
      <LandingHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">

        <div className="relative z-10">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-16 sm:py-24">
            <div className="text-center mb-16 relative">
              <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight mt-3 mb-6">
                Migrate to VaultKeepR
              </h1>
              <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
                Each guide exports your current vault, imports it on your device
                and lists the fields to check before you delete the plaintext
                export file. Pick your current password manager below.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-6 mb-16">
              {MIGRATION_PAGES.map((page) =>
              <Link
                key={page.slug}
                href={`/migrate/${page.slug}`}
                className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 hover:border-vk-accent/40 transition-colors">

                  <div className="flex items-center gap-3 mb-3">
                    <Shield className="w-5 h-5 text-vk-accent" strokeWidth={2} />
                    <h2 className="text-lg font-bold">{page.en.h1}</h2>
                  </div>
                  <p className="text-sm text-vk-muted leading-relaxed mb-4">
                    {page.en.description}
                  </p>
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-vk-accent">
                    Read the guide <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                  </span>
                </Link>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <h2 className="text-xl font-bold mb-3">
                Coming from another manager?
              </h2>
              <p className="text-sm text-vk-muted leading-relaxed mb-4">
                The documentation covers more sources, including Proton Pass,
                Dashlane, KeePass, Google Password Manager, Keeper,
                RoboForm and Enpass, plus plain CSV exports and imports with no
                exportable vault.{" "}
                <a
                  className="text-vk-accent hover:underline"
                  href="https://docs.vaultkeepr.xyz/migrate">

                  All migration guides in the documentation
                </a>
                .
              </p>
              <Link
                href="/download"
                className="inline-flex items-center gap-2 text-sm font-semibold text-vk-accent hover:underline">

                <Download className="w-4 h-4" strokeWidth={2.5} />
                Install VaultKeepR, then open Settings &gt; Data &gt; Import
              </Link>
            </div>
          </div>

          <LandingFooter />
        </div>
      </main>
    </>);

}
