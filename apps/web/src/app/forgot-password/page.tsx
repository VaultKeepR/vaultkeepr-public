import type { Metadata } from "next";
import Link from "next/link";
import { Shield, ArrowRight, KeyRound } from "lucide-react";
import { FORGOT_SERVICES } from "@/data/pSeoData";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { ParticleBackground } from "@/components/landing/ParticleBackground";
import { BreadcrumbScript } from "@/lib/schema";
import { headers } from "next/headers";

export const metadata: Metadata = {
  title: `Account Recovery & Password Reset Guides | ${APP_NAME}`,
  description:
    "Step-by-step procedures to recover forgotten passwords and restore account access on Google, Apple, Facebook, and more.",
  alternates: {
    canonical: "/forgot-password",
    languages: {
      "x-default": "/forgot-password",
      en: "/forgot-password",
      fr: "/fr/mot-de-passe-oublie"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Account Recovery & Password Reset Guides | ${APP_NAME}`,
    description:
      "Find direct links and official step-by-step procedures to recover your forgotten passwords.",
    url: "/forgot-password"
  },
  twitter: {
    card: "summary_large_image",
    title: `Account Recovery & Password Reset Guides | ${APP_NAME}`,
    description:
      "Find direct links and official step-by-step procedures to recover your forgotten passwords."
  }
};

export default async function ForgotPasswordIndexPage() {
  const origin = getSiteOrigin();
  const servicesList = Object.values(FORGOT_SERVICES);
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: "/" },
        { name: "Forgot Password", item: "/forgot-password" }]
        } />

      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
        <ParticleBackground />
        <div className="relative z-10">
          <LandingHeader />

          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-16 sm:py-24">
            {}
            <div className="text-center mb-16 relative">
              <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight mt-3 mb-6">
                Forgot Your Password?
              </h1>
              <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
                Losing access to your accounts is stressful. We compiled
                official recovery paths and quick reset instructions for the
                most popular online services. Select a service to restore your
                access.
              </p>
            </div>

            {/* This URL attracts "I lost my VaultKeepR password" intent, which the
                third-party directory below cannot answer: the product has no
                account and therefore no reset email. */}
            <aside className="mb-14 rounded-2xl border border-vk-accent/20 bg-vk-accent-solid/[0.04] p-6 text-left">
              <h2 className="text-lg font-bold text-white mb-2">
                Looking for your VaultKeepR vault?
              </h2>
              <p className="text-sm text-vk-muted leading-relaxed">
                VaultKeepR has no account and no password reset email. Unlock with
                your master password on any device, or restore with three of the
                five recovery shares if you configured Shamir backup. Nothing can
                be reset by email, by us, or by anyone else.
              </p>
              <a
                className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-vk-accent hover:text-vk-accent"
                href="https://docs.vaultkeepr.xyz/docs/recovery"
              >
                Vault recovery documentation
                <ArrowRight className="w-4 h-4" />
              </a>
            </aside>

            {}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
              {servicesList.map((service) =>
              <div
                key={service.slug}
                className="border border-white/10 hover:border-vk-accent/30 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-6 flex flex-col justify-between transition-all duration-300 group hover:shadow-lg hover:shadow-red-950/20">

                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="font-bold text-lg text-white group-hover:text-vk-accent transition-colors">
                        {service.name} Reset
                      </span>
                      <KeyRound className="w-4 h-4 text-vk-soft group-hover:text-vk-accent transition-colors" />
                    </div>
                    <p className="text-sm text-vk-muted mb-6 leading-relaxed">
                      Official recovery links, verification steps, and security
                      procedures to reset your {service.name} password.
                    </p>
                  </div>
                  <Link
                  href={`/forgot-password/${service.slug}`}
                  className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold bg-white/5 border border-white/10 hover:bg-vk-accent-solid hover:border-vk-accent text-white transition-all group-hover:shadow-md">

                    Recovery Steps <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}
            </div>

            {}
            <div className="border border-red-950/40 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
              <Shield className="w-12 h-12 text-vk-accent mx-auto mb-6" />
              <h2 className="text-2xl sm:text-3xl font-black mb-4">
                Never Lose a Password Again
              </h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-xl mx-auto mb-8">
                Store your newly generated credentials securely inside
                VaultKeepR. Encrypted client-side, synced via decentralized
                IPFS. Zero accounts required, 100% private.
              </p>
              <Link
                href="/download"
                className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all shadow-lg shadow-vk-accent/25">

                Start Using VaultKeepR
              </Link>
            </div>
          </div>

          <LandingFooter />
        </div>
      </main>
    </>);

}
