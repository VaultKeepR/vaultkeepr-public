import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import {
  ArrowRight,
  ShieldAlert,
  Key,
  HelpCircle,
  Lock } from
"lucide-react";
import { DELETE_SERVICES } from "@/data/pSeoData";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { ParticleBackground } from "@/components/landing/ParticleBackground";

interface Props {
  params: Promise<{service: string;}>;
}

export async function generateStaticParams() {
  return Object.keys(DELETE_SERVICES).map((service) => ({ service }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { service } = await params;
  const s = DELETE_SERVICES[service];
  if (!s) return {};

  const origin = getSiteOrigin();
  const title = `How to Delete Your ${s.name} Account Permanently`;
  const description = `Follow this step-by-step guide to permanently delete and close your ${s.name} account. Learn about privacy risks and how to secure your other accounts with VaultKeepR.`;

  return {
    title,
    description,
    robots: { index: false, follow: true },
    alternates: {
      canonical: `/delete-account/${service}`,
      languages: {
        "x-default": `/delete-account/${service}`,
        en: `/delete-account/${service}`,
        fr: `/fr/supprimer-compte/${service}`
      }
    },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "website",
      alternateLocale: ["fr_FR"],
      locale: "en_US",
      title,
      description,
      url: `/delete-account/${service}`
    },
    twitter: {
      title,
      description
    }
  };
}

export default async function DeleteAccountPage({ params }: Props) {
  const { service } = await params;
  const s = DELETE_SERVICES[service];
  if (!s) notFound();

  const headersList = await headers();
  const nonce = headersList.get("x-nonce") ?? undefined;

  const origin = getSiteOrigin();
  const pageUrl = `${origin}/delete-account/${service}`;


  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
    {
      "@type": "HowTo",
      name: `How to permanently delete your ${s.name} account`,
      description: `Step-by-step account closure process for ${s.name}.`,
      step: s.steps.map((step, index) => ({
        "@type": "HowToStep",
        position: index + 1,
        text: step
      }))
    },
    {
      "@type": "FAQPage",
      mainEntity: [
      {
        "@type": "Question",
        name: `Will deleting my ${s.name} account delete my data permanently?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Yes, most platforms permanently remove your personal profile, files, and subscription history after a cooldown period (typically 30 days). Make sure to download a backup of your data before closing the account.`
        }
      },
      {
        "@type": "Question",
        name: `How can I secure my remaining accounts after deleting ${s.name}?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: "By using a zero-knowledge password manager like VaultKeepR. It generates and stores strong, unique passwords locally on your device, ensuring that a single breach cannot compromise your other logins."
        }
      }]

    }]

  };

  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
        <ParticleBackground />
        <div className="relative z-10">
          <LandingHeader />

          <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 sm:py-24">
            {}
            <script
              type="application/ld+json"
              nonce={nonce}
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "BreadcrumbList",
                  itemListElement: [
                  {
                    "@type": "ListItem",
                    position: 1,
                    name: "Home",
                    item: origin
                  },
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: "Delete Account Guides",
                    item: `${origin}/delete-account`
                  },
                  {
                    "@type": "ListItem",
                    position: 3,
                    name: `Delete ${s.name} Account`,
                    item: pageUrl
                  }]

                })
              }} />


            {}
            <div className="mb-14 relative">
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight mt-3 mb-5">
                How to Permanently Delete Your {s.name} Account
              </h1>
              <p className="text-lg text-vk-muted leading-relaxed">
                Take control of your digital footprint. Follow this
                straightforward step-by-step guide to close your {s.name}{" "}
                account and purge your personal data securely.
              </p>
            </div>

            {}
            <div className="border border-white/10 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-8 sm:p-10 shadow-2xl mb-12">
              <h2 className="text-xl font-bold mb-8 flex items-center gap-2.5">
                <ShieldAlert className="w-5.5 h-5.5 text-vk-accent" /> Account
                Closure Steps for {s.name} :
              </h2>
              <div className="space-y-6 relative before:absolute before:left-[17px] before:top-2 before:bottom-2 before:w-[2px] before:bg-white/5">
                {s.steps.map((step, index) =>
                <div key={index} className="flex gap-6 relative">
                    <div className="w-9 h-9 rounded-full bg-red-950 text-vk-accent border border-vk-accent/30 flex items-center justify-center font-bold text-sm shrink-0 z-10">
                      {index + 1}
                    </div>
                    <p className="text-vk-muted text-base leading-relaxed pt-1">
                      {step}
                    </p>
                  </div>
                )}
              </div>

              {}
              <div className="mt-8 pt-6 border-t border-white/5 text-center">
                <a
                  href={s.officialDeleteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-xl text-sm font-semibold bg-white/5 border border-white/10 hover:bg-white/10 transition-all">

                  Official {s.name} Account Settings{" "}
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            {}
            <div className="space-y-12 mb-12">
              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Lock className="w-5.5 h-5.5 text-vk-accent" /> Why You Should
                  Delete Unused Accounts
                </h3>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>
                    Every online profile you create holds personal data: email
                    addresses, phone numbers, search histories, credit card
                    details, and passwords. When these platforms suffer a data
                    breach, your credentials are leaked onto the dark web,
                    exposing you to credential stuffing attacks across other
                    websites.
                  </p>
                  <p>
                    <strong>Minimize Attack Surface:</strong> Deleting inactive
                    accounts is the most effective way to reduce your personal
                    attack surface. If a service does not hold your information,
                    that information cannot be compromised or sold.
                  </p>
                  <p>
                    <strong>Corporate Surveillance:</strong> Many web platforms
                    continue to track your location, browsing habits, and device
                    configuration long after you stop actively using their
                    service. A formal account deletion requests a purge of this
                    tracking metadata.
                  </p>
                </div>
              </section>

              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <ShieldAlert className="w-5.5 h-5.5 text-vk-accent" /> Securing
                  Your Digital Identity After Deletion
                </h3>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>
                    After deleting your {s.name} account, make sure you clean up
                    your remaining digital footprint. Often, users recycle the
                    same password across multiple services. If you used your{" "}
                    {s.name} password elsewhere, those accounts are now
                    vulnerable.
                  </p>
                  <p>
                    We recommend auditing your active logins and updating them
                    to strong, randomly generated keys.
                  </p>
                </div>
              </section>

              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Key className="w-5.5 h-5.5 text-vk-accent" /> Total Privacy
                  with Decentralized Password Storage
                </h3>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>
                    Traditional password managers ask you to trust their
                    corporate clouds to secure your database. But central
                    servers remain high-value targets for hackers.
                  </p>
                  <p>
                    <strong>{APP_NAME}</strong> solves this by storing your
                    passwords locally or dynamically syncing them using the
                    peer-to-peer **IPFS (InterPlanetary File System)**. Your
                    vault is encrypted directly on your device with
                    **XChaCha20-Poly1305** before any sync occurs. We require no
                    emails, no accounts, and no central sign-ups. Your privacy
                    remains absolute.
                  </p>
                </div>
              </section>

              {}
              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <HelpCircle className="w-5.5 h-5.5 text-vk-accent" /> Frequently
                  Asked Questions (FAQ)
                </h3>
                <div className="space-y-6 text-sm text-vk-muted">
                  <div className="bg-[#120a0a]/40 border border-white/5 rounded-2xl p-6">
                    <h4 className="font-bold text-white mb-2">
                      Can I recover a deleted account?
                    </h4>
                    <p className="leading-relaxed">
                      Most services offer a grace period (usually 14 to 30 days)
                      during which logging back in will cancel the deletion
                      request. After this window closes, all databases, files,
                      and profile identifiers are permanently purged from their
                      active servers and cannot be recovered.
                    </p>
                  </div>
                  <div className="bg-[#120a0a]/40 border border-white/5 rounded-2xl p-6">
                    <h4 className="font-bold text-white mb-2">
                      How does VaultKeepR protect my logins without an account?
                    </h4>
                    <p className="leading-relaxed">
                      Instead of relying on a centralized account login,
                      VaultKeepR uses biometric WebAuthn Passkeys or
                      Ethereum-compatible smart accounts (ERC-4337). Your device
                      holds the cryptographic keys, meaning only you have the
                      mathematical authority to decrypt and unlock your
                      database.
                    </p>
                  </div>
                </div>
              </section>
            </div>

            {}
            <div className="border border-vk-accent/10 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-10 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
              <Key className="w-12 h-12 text-vk-accent mx-auto mb-6" />
              <h2 className="text-2xl font-bold mb-4">
                Reclaim control of your security.
              </h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-lg mx-auto mb-8">
                Clean up your old accounts, and secure the ones you keep. Use
                VaultKeepR to generate unique keys for every website, completely
                local and zero-knowledge.
              </p>
              <Link
                href="/download"
                className="inline-flex items-center justify-center gap-2 px-8 h-12 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all shadow-lg shadow-vk-accent/25">

                Get VaultKeepR Free
              </Link>
            </div>
          </div>

          <LandingFooter />
        </div>
      </main>
    </>);

}
