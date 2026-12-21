import type { Metadata } from "next";
import Link from "next/link";
import { Shield, ArrowRight, ArrowUpDown } from "lucide-react";
import { COMPETITORS } from "@/data/pSeoData";
import { isPasswordComparison } from "@/lib/compareContent";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { BreadcrumbScript } from "@/lib/schema";
import { headers } from "next/headers";

export const metadata: Metadata = {
  title: `Compare Password Managers & Free Options | ${APP_NAME}`,
  description:
    "Compare VaultKeepR against 1Password, Bitwarden, LastPass, and more. Side-by-side analysis of encryption, security, and privacy.",
  alternates: {
    canonical: "/compare",
    languages: {
      "x-default": "/compare",
      en: "/compare",
      fr: "/fr/compare"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Password Manager Comparisons & Free Alternatives | ${APP_NAME}`,
    description:
      "Detailed side-by-side security and privacy comparisons between VaultKeepR and traditional password managers.",
    url: "/compare"
  },
  twitter: {
    card: "summary_large_image",
    title: `Password Manager Comparisons & Free Alternatives | ${APP_NAME}`,
    description:
      "Detailed side-by-side security and privacy comparisons between VaultKeepR and traditional password managers."
  }
};

export default async function CompareIndexPage() {
  const origin = getSiteOrigin();
  const competitorsList = Object.values(COMPETITORS).filter(isPasswordComparison);
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: "/" },
        { name: "Comparisons", item: "/compare" }]
        } />

      <LandingHeader />
      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
        <div className="relative z-10">


          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-16 sm:py-24">
            {}
            <div className="text-center mb-16 relative">
              <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight mt-3 mb-6">
                VaultKeepR <span className="text-vk-accent">vs</span> The Market
              </h1>
              <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
                How does VaultKeepR stack up against standard password managers?
                Select a service below to compare encryption methods, storage
                architectures, and sovereignty models.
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
                        {APP_NAME}{" "}
                        <span className="text-xs font-semibold text-[var(--vk-text-muted)] mx-1">
                          vs
                        </span>{" "}
                        {comp.name}
                      </span>
                      <ArrowUpDown className="w-4 h-4 text-vk-soft group-hover:text-vk-accent transition-colors" />
                    </div>
                    <p className="text-sm text-vk-muted mb-6 leading-relaxed">
                      Compare technical specifications, pricing models, and
                      security architectures between VaultKeepR and {comp.name}.
                    </p>
                  </div>
                  <Link
                  href={`/compare/${comp.slug}`}
                  className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold bg-white/5 border border-white/10 hover:bg-vk-accent-solid hover:border-vk-accent text-white transition-all group-hover:shadow-md">

                    View Comparison <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}
            </div>

            {}
            <div className="border border-red-950/40 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
              <Shield className="w-12 h-12 text-vk-accent mx-auto mb-6" />
              <h2 className="text-2xl sm:text-3xl font-black mb-4">
                A local vault with IPFS sync
              </h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-xl mx-auto mb-8">
                VaultKeepR keeps an encrypted local vault and syncs an encrypted blob
                through IPFS. Remote access depends on gateways and continued pinning.
                Keep an independent backup. Shamir 3-of-5 recovery is part of Premium.
              </p>
              <Link
                href="/download"
                className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold bg-[var(--vk-accent-solid)] text-white hover:opacity-90 transition-all shadow-lg shadow-vk-accent/25">

                Get Started Free
              </Link>
            </div>
          </div>

          <LandingFooter />
        </div>
      </main>
    </>);

}
