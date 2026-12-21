import type { Metadata } from "next";
import Link from "next/link";
import { Shield, ArrowRight, UserX, Download, CreditCard, Unplug, Clock } from "lucide-react";
import { DELETE_SERVICES } from "@/data/pSeoData";
import { migrationGuideHref } from "@/lib/migrationLinks";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { ParticleBackground } from "@/components/landing/ParticleBackground";
import { BreadcrumbScript } from "@/lib/schema";
import { headers } from "next/headers";
import { Faq } from "@/components/landing/Faq";

export const metadata: Metadata = {
  title: `How to Permanently Delete Online Accounts | ${APP_NAME}`,
  description:
    "Step-by-step guides to permanently close or delete your accounts on Google, Apple, Facebook, Amazon, Netflix, and more.",
  alternates: {
    canonical: "/delete-account",
    languages: {
      "x-default": "/delete-account",
      en: "/delete-account",
      fr: "/fr/supprimer-compte"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `How to Permanently Delete Online Accounts | ${APP_NAME}`,
    description:
      "Step-by-step guides to permanently close or delete your accounts on popular platforms.",
    url: "/delete-account"
  },
  twitter: {
    card: "summary_large_image",
    title: `How to Permanently Delete Online Accounts | ${APP_NAME}`,
    description:
      "Step-by-step guides to permanently close or delete your accounts on popular platforms."
  }
};

const FEATURED = ["google", "facebook", "amazon", "instagram", "netflix"];

const FAQ_ITEMS = [
  {
    question: "What is the difference between deactivating and deleting an account?",
    answer:
      "Deactivation hides your profile but keeps your data, and you can log back in any time. Deletion erases the account permanently. Facebook, Instagram and Steam make you choose between the two, so read the confirmation screen before you click."
  },
  {
    question: "Can I recover an account after deleting it?",
    answer:
      "Often, yes. Most services keep the account in a deactivated state for two to four weeks before erasing it. Logging back in during that window cancels the deletion. Once the window closes, the account and its data are gone, and support cannot restore them."
  },
  {
    question: "How do I delete an account I can no longer log into?",
    answer:
      "Recover the password first, then delete. An account you cannot authenticate to cannot be deleted, which is deliberate: it stops anyone from erasing an account that is not theirs. Our forgot-password guides cover the exact recovery flow for major services."
  },
  {
    question: "What happens to my data after the account is deleted?",
    answer:
      "The live copy is erased, but backup copies survive for a while. Each company states its backup window in its privacy policy. If the data matters to you, read that policy before deleting rather than after."
  },
  {
    question: "Should I bother deleting old accounts?",
    answer:
      "Prioritize accounts that hold payment details, identity documents, or health data. An unused account nobody watches is the easiest target for account takeover. For accounts holding nothing sensitive, deleting is still worth ten minutes, but the urgency is lower."
  }
];

export default async function DeleteAccountIndexPage() {
  const origin = getSiteOrigin();
  const servicesList = Object.values(DELETE_SERVICES);
  const featured = FEATURED.map((slug) => DELETE_SERVICES[slug]).filter(Boolean);
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer }
    }))
  };

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: "/" },
        { name: "Delete Account", item: "/delete-account" }]
        } />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />

      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
        <ParticleBackground />
        <div className="relative z-10">
          <LandingHeader />

          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-16 sm:py-24">
            <div className="text-center mb-16 relative">
              <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight mt-3 mb-6">
                How to delete your online accounts permanently
              </h1>
              <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
                Old accounts keep your personal data on servers you no longer
                control. This page gives you the exact deletion steps for 15
                major services, the cleanup to do before you click delete, and
                what happens to your data afterwards.
              </p>
            </div>

            {/* Brand-intent section first: people searching "delete VaultKeepR
                account" land here, but the page used to answer only for
                third-party services. */}
            <section className="mb-16 rounded-3xl border border-vk-accent/20 bg-vk-accent-solid/[0.04] p-6 sm:p-8">
              <h2 className="text-2xl sm:text-3xl font-black mb-4">
                Deleting your VaultKeepR vault and data
              </h2>
              <p className="text-sm text-vk-muted leading-relaxed mb-4">
                VaultKeepR has no server-side account to close. Deleting the
                vault means erasing the encrypted local copy on each device and
                stopping the IPFS pointer updates.
              </p>
              <ol className="list-decimal pl-5 space-y-2 text-sm text-vk-muted leading-relaxed">
                <li>Export anything you want to keep before deleting: an export is the only copy you control.</li>
                <li>In the app, open Settings, then Delete vault. This removes the encrypted local database and the stored secret key.</li>
                <li>Repeat on every device that held the vault. Removing it on one device does not erase the others.</li>
                <li>Pinned IPFS blobs may remain reachable on public gateways until they are garbage-collected. They are encrypted, and nobody can decrypt them without your key.</li>
                <li>If you used fragmented recovery, the encrypted shares you distributed are useless without the other shares, but you may still want to retrieve them.</li>
              </ol>
              <a
                className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-vk-accent hover:text-vk-accent"
                href="https://docs.vaultkeepr.xyz/docs/security-policy"
              >
                Data handling documentation
                <ArrowRight className="w-4 h-4" />
              </a>
            </section>

            <section className="mb-16">
              <h2 className="text-2xl sm:text-3xl font-black mb-8">
                Before you delete anything
              </h2>
              <div className="grid sm:grid-cols-2 gap-6">
                <div className="border border-white/10 rounded-2xl bg-[#120a0a]/90 backdrop-blur-md p-6">
                  <Download className="w-5 h-5 text-vk-accent mb-3" />
                  <h3 className="font-bold text-white mb-2">
                    Export what you want to keep
                  </h3>
                  <p className="text-sm text-vk-muted leading-relaxed">
                    Google Takeout, Facebook&apos;s &quot;Download your
                    information&quot; and Amazon&apos;s order reports all let you
                    download your data first. Once the account is gone, the
                    download link is gone with it.
                  </p>
                </div>
                <div className="border border-white/10 rounded-2xl bg-[#120a0a]/90 backdrop-blur-md p-6">
                  <CreditCard className="w-5 h-5 text-vk-accent mb-3" />
                  <h3 className="font-bold text-white mb-2">
                    Detach payment methods
                  </h3>
                  <p className="text-sm text-vk-muted leading-relaxed">
                    Cancel subscriptions and remove stored cards before closing
                    the account. A deleted account can keep billing you until
                    the card is detached.
                  </p>
                </div>
                <div className="border border-white/10 rounded-2xl bg-[#120a0a]/90 backdrop-blur-md p-6">
                  <Unplug className="w-5 h-5 text-vk-accent mb-3" />
                  <h3 className="font-bold text-white mb-2">
                    Revoke third-party access
                  </h3>
                  <p className="text-sm text-vk-muted leading-relaxed">
                    Apps and games that log in with Google or Facebook keep
                    working against their token until you revoke them in the
                    connected-apps settings.
                  </p>
                </div>
                <div className="border border-white/10 rounded-2xl bg-[#120a0a]/90 backdrop-blur-md p-6">
                  <Clock className="w-5 h-5 text-vk-accent mb-3" />
                  <h3 className="font-bold text-white mb-2">
                    Expect a grace period
                  </h3>
                  <p className="text-sm text-vk-muted leading-relaxed">
                    Most services deactivate first and erase weeks later. Steam,
                    for example, locks the account for 30 days after your
                    request. The account is not gone until the window closes.
                  </p>
                </div>
              </div>
            </section>

            <section className="mb-16">
              <h2 className="text-2xl sm:text-3xl font-black mb-8">
                Step-by-step: the big five
              </h2>
              <div className="grid md:grid-cols-2 gap-6">
                {featured.map((service, index) => (
                <div
                  key={service.slug}
                  className={`border border-white/10 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-6 ${index === 0 ? "md:col-span-2" : ""}`}>
                  <h3 className="font-bold text-lg text-white mb-4">
                    Delete your {service.name} account
                  </h3>
                  <ol className="text-sm text-vk-muted leading-relaxed space-y-2 mb-6 list-decimal list-inside">
                    {service.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                  <div className="flex flex-wrap gap-3">
                    <a
                      href={service.officialDeleteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl text-sm font-medium bg-white/5 border border-white/10 hover:bg-white/10 text-white transition-all">
                      Official page <ArrowRight className="w-4 h-4" />
                    </a>
                    <Link
                      href={`/delete-account/${service.slug}`}
                      className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl text-sm font-medium bg-vk-accent/10 border border-vk-accent/30 hover:bg-vk-accent/20 text-vk-accent transition-all">
                      Full guide
                    </Link>
                  </div>
                </div>
                ))}
              </div>
            </section>

            <section className="mb-16">
              <h2 className="text-2xl sm:text-3xl font-black mb-8">
                All 15 services
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {servicesList.map((service) =>
                <div
                  key={service.slug}
                  className="border border-white/10 hover:border-vk-accent/30 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-6 flex flex-col justify-between transition-all duration-300 group hover:shadow-lg hover:shadow-red-950/20">

                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="font-bold text-lg text-white group-hover:text-vk-accent transition-colors">
                        Delete {service.name}
                      </span>
                      <UserX className="w-4 h-4 text-vk-soft group-hover:text-vk-accent transition-colors" />
                    </div>
                    <p className="text-sm text-vk-muted mb-6 leading-relaxed">
                      Official closure links, instructions, and consequences of
                      permanently deleting your {service.name} account.
                    </p>
                  </div>
                  <Link
                  href={`/delete-account/${service.slug}`}
                  className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold bg-white/5 border border-white/10 hover:bg-vk-accent-solid hover:border-vk-accent text-white transition-all group-hover:shadow-md">

                    Deletion steps <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
                )}
              </div>
              <p className="text-sm text-[var(--vk-text-muted)] mt-8 text-center">
                Looking for a service not on this list?{" "}
                <a
                  href="https://justdelete.me"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-vk-accent hover:underline">
                  justdelete.me
                </a>{" "}
                maintains direct deletion links for hundreds of smaller ones.
              </p>
            </section>

            <section className="mb-16 max-w-3xl mx-auto">
              <h2 className="text-2xl sm:text-3xl font-black mb-8">
                Questions people ask before deleting
              </h2>
                            <Faq items={FAQ_ITEMS} linkLabel="Direct link to this question" />
            </section>

            <div className="border border-red-950/40 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
              <Shield className="w-12 h-12 text-vk-accent mx-auto mb-6" />
              <h2 className="text-2xl sm:text-3xl font-black mb-4">
                Secure the accounts you keep
              </h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-xl mx-auto mb-8">
                Protect the services you still use with long, randomized,
                cryptographic credentials. VaultKeepR handles generation,
                storage, and auto-filling without centralized single points of
                failure.
              </p>
              <Link
                href="/download"
                className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all shadow-lg shadow-vk-accent/25">

                Protect your identity
              </Link>
            </div>

            <div className="border border-white/5 bg-white/[0.02] rounded-3xl p-8 sm:p-12 text-center">
              <h2 className="text-2xl sm:text-3xl font-black mb-4">
                Switching password managers?
              </h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-xl mx-auto mb-8">
                Export your vault from Bitwarden, Vaultwarden, 1Password or
                LastPass and import it locally in VaultKeepR: no account, no
                email, the import runs entirely in your browser.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/migrate"
                  className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all">
                  Migration guides
                </Link>
                {["bitwarden", "1password", "lastpass"].map((s) => (
                  <Link
                    key={s}
                    href={migrationGuideHref(s)}
                    className="inline-flex items-center justify-center px-5 h-11 rounded-xl text-sm font-medium bg-white/5 border border-white/10 hover:bg-white/10 text-white transition-all capitalize">
                    {s.replace("1password", "1Password")}
                  </Link>
                ))}
              </div>
            </div>
          </div>

          <LandingFooter />
        </div>
      </main>
    </>
  );
}
