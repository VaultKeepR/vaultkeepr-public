import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import Image from "next/image";
import {
  Check,
  X,
  Shield,
  ArrowRight,
  Lock,
  Database,
  UserCheck,
  HelpCircle } from
"lucide-react";
import { COMPETITORS } from "@/data/pSeoData";
import { APP_NAME } from "@/lib/branding";
import { getComparisonFaqs, isPasswordComparison, VAULTKEEPR_COMPARE_COPY } from "@/lib/compareContent";
import { getSiteOrigin } from "@/lib/siteUrl";
import { COMPARISON_FACTS_CHECKED } from "@/lib/seoDates";
import { getCompareSeo } from "@/lib/compareSeo";
import { COMPARE_DEEP_DIVE } from "@/lib/compareDeepDive";
import { migrationGuideHref } from "@/lib/migrationLinks";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { Faq } from "@/components/landing/Faq";
import { RelatedComparisons } from "@/components/landing/RelatedComparisons";

interface Props {
  params: Promise<{competitor: string;}>;
}

export async function generateStaticParams() {
  return Object.keys(COMPETITORS).map((competitor) => ({ competitor }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { competitor } = await params;
  const comp = COMPETITORS[competitor];
  if (!comp) return {};

  const isSubstitute = isPasswordComparison(comp);
  // Per-competitor copy, not a template with the name swapped: fifteen
  // identical descriptions gave Google no reason to rank any single page.
  const seo = getCompareSeo(competitor);
  const pageTitle = isSubstitute
    ? seo?.titleEn ?? `${comp.name} Alternative, Free and No Email`
    : `${comp.name} and VaultKeepR: different uses`;
  const pageDescription = isSubstitute
    ? seo?.descriptionEn ??
      `Compare ${comp.name} and VaultKeepR on encryption, storage, access and exports, with the points that actually differ.`
    : `${comp.name} is not a password manager. Learn how its role differs from VaultKeepR without treating the products as substitutes.`;

  return {
    title: `${pageTitle} | ${APP_NAME}`,
    description: pageDescription,
    robots: {
      index: isSubstitute,
      follow: true,
      googleBot: { index: isSubstitute, follow: true }
    },
    alternates: {
      canonical: `/compare/${competitor}`,
      languages: {
        "x-default": `/compare/${competitor}`,
        en: `/compare/${competitor}`,
        fr: `/fr/compare/${competitor}`
      }
    },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "website",
      alternateLocale: ["fr_FR"],
      locale: "en_US",
      title: `${pageTitle} | ${APP_NAME}`,
      description: pageDescription,
      url: `/compare/${competitor}`
    },
    twitter: {
      card: "summary_large_image",
      title: `${pageTitle} | ${APP_NAME}`,
      description: pageDescription
    }
  };
}

export default async function ComparePage({ params }: Props) {
  const { competitor } = await params;
  const comp = COMPETITORS[competitor];
  if (!comp) notFound();
  const seo = getCompareSeo(competitor);
  const deep = COMPARE_DEEP_DIVE[competitor];

  const headersList = await headers();
  const nonce = headersList.get("x-nonce") ?? undefined;

  const origin = getSiteOrigin();
  const pageUrl = `${origin}/compare/${competitor}`;
  const faqs = getComparisonFaqs(comp, "en");

  // Circular rotation within the category: each comparison gets exactly 4 incoming cross-links.
  const siblings = Object.values(COMPETITORS).filter((c) => c.comparisonKind === comp.comparisonKind);
  const self = siblings.findIndex((c) => c.slug === comp.slug);
  const related = Array.from({ length: Math.min(4, siblings.length - 1) }, (_, k) => siblings[(self + 1 + k) % siblings.length])
    .map((c) => ({ slug: c.slug, name: c.name }));
  const comparison = comp.comparison.en;
  const isSubstitute = isPasswordComparison(comp);
  const copy = VAULTKEEPR_COMPARE_COPY.en;
  const docsBase = "https://docs.vaultkeepr.xyz/docs";


  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
    {
      // Scoped to this URL: a shared #product id across 30 pages collides with
      // the paid offer sets on /pricing and /premium.
      "@type": "Product",
      "@id": `${pageUrl}#product`,
      name: APP_NAME,
      description: "Decentralized, zero-knowledge password manager",
      brand: { "@type": "Brand", name: APP_NAME },
      image: [`${origin}/logos/vaultkeepr-shield-og.png`],
      offers: {
        "@type": "Offer",
        name: "Free",
        price: "0",
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
        url: `${origin}/download`
      }
    },
    {
      "@type": "WebPage",
      "@id": `${pageUrl}/#webpage`,
      url: pageUrl,
      name: `${APP_NAME} vs ${comp.name} Comparison`,
      description: `Detailed comparison table between ${APP_NAME} and ${comp.name}.`,
      dateModified: COMPARISON_FACTS_CHECKED,
      inLanguage: "en-US"
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer }
      }))

    }]

  };

  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <LandingHeader />
      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
        <div className="relative z-10">


          <div className="mx-auto max-w-4xl px-4 sm:px-6 py-16 sm:py-24">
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
                    name: "Comparisons",
                    item: `${origin}/compare`
                  },
                  {
                    "@type": "ListItem",
                    position: 3,
                    name: `${APP_NAME} vs ${comp.name}`,
                    item: pageUrl
                  }]

                })
              }} />


            {}
            <div className="text-center mb-16 relative">
              <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight mt-3 mb-6 hyphens-auto break-words">
                {seo?.h1En ?? `${APP_NAME} vs ${comp.name}`}
              </h1>
              <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
                Compare {comp.name} and VaultKeepR by encryption, storage,
                access, and export format. The notes below distinguish supported
                settings and account models.
              </p>

              {isSubstitute && seo && (
                <div className="mt-8 max-w-2xl mx-auto rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-left">
                  <p className="text-xs font-mono uppercase tracking-wider text-vk-soft mb-3">
                    The short answer
                  </p>
                  <ul className="space-y-2 text-sm text-vk-muted leading-relaxed">
                    {seo.verdict.en.map((line) => (
                      <li key={line} className="flex gap-2">
                        <span aria-hidden className="text-vk-accent">›</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                  <a
                    href="/download"
                    data-testid="compare-verdict-cta"
                    className="mt-5 inline-flex items-center gap-2 rounded-xl px-6 h-12 text-sm font-bold transition-all hover:opacity-[0.96] active:scale-[0.99]"
                    style={{
                      background: "linear-gradient(145deg, #c13f3f 0%, #96302b 100%)",
                      color: "#fff"
                    }}
                  >
                    Try VaultKeepR free
                    <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                  </a>
                  <p className="mt-3 text-xs text-vk-soft">
                    {seo.migrationEn}{" "}
                    <a className="text-vk-accent hover:underline" href={migrationGuideHref(competitor)}>
                      Migration steps
                    </a>
                  </p>
                </div>
              )}

              {isSubstitute && (
                <div className="mt-10 flex items-end justify-center gap-4 sm:gap-6">
                  <Image
                    src="/screenshots/ext-sc1.webp"
                    alt="VaultKeepR browser extension showing the credential list"
                    width={804}
                    height={1174}
                    loading="lazy"
                    sizes="(max-width: 640px) 120px, 180px"
                    className="w-[120px] sm:w-[180px] h-auto rounded-xl border border-white/10"
                  />
                  <Image
                    src="/screenshots/ios-sc2.webp"
                    alt="VaultKeepR iOS app unlocked on a phone"
                    width={540}
                    height={1171}
                    loading="lazy"
                    sizes="(max-width: 640px) 110px, 160px"
                    className="w-[110px] sm:w-[160px] h-auto rounded-xl border border-white/10"
                  />
                </div>
              )}
            </div>

            {!isSubstitute && (
              <aside id="comparison-scope" role="note" className="border border-white/10 rounded-2xl p-6 mb-8 text-sm text-vk-muted leading-relaxed">
                {`${comp.name} is not a password manager. These tools serve different purposes and are not substitutes. This page is retained to explain those differences and any separate legacy export scenario.`}
              </aside>
            )}

            {}
            <p id="comparison-scroll-hint" className="text-sm text-vk-muted mb-3">
              Swipe or scroll sideways to see all columns. With a keyboard, focus the table and use the left and right arrow keys.
            </p>
            <div
              role="region"
              aria-label="Comparison table"
              aria-describedby="comparison-scroll-hint"
              tabIndex={0}
              className="w-full max-w-full overflow-x-auto overscroll-x-contain border border-white/10 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md mb-16 shadow-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-vk-accent focus-visible:outline-offset-4">
              <table className="w-full min-w-[720px] table-fixed text-left border-collapse">
                <caption className="sr-only">{`${APP_NAME} and ${comp.name}: comparison of capabilities and plans`}</caption>
                <colgroup>
                  <col style={{ width: "28%" }} />
                  <col style={{ width: "36%" }} />
                  <col style={{ width: "36%" }} />
                </colgroup>
                <thead>
                  <tr className="border-b border-white/10 bg-white/[0.02]">
                    <th scope="col" className="p-5 font-semibold text-sm text-vk-muted">
                      Comparison
                    </th>
                    <th scope="col" className="p-5 font-bold text-sm text-white">
                      {APP_NAME}
                    </th>
                    <th scope="col" className="p-5 font-semibold text-sm text-vk-muted">
                      {comp.name}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">
                      Encryption and key derivation
                    </td>
                    <td className="p-5 text-sm font-bold text-vk-accent">
                      XChaCha20-Poly1305 + Argon2id
                    </td>
                    <td className="p-5 text-sm text-vk-muted">
                      {comp.encryption}
                    </td>
                  </tr>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">
                      Storage location
                    </td>
                    <td className="p-5 text-sm font-bold text-vk-accent">
                      Local encrypted vault / IPFS sync
                    </td>
                    <td className="p-5 text-sm text-vk-muted">
                      {comp.storageType}
                    </td>
                  </tr>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">
                      Access & Auth
                    </td>
                    <td className="p-5 text-sm font-bold text-vk-accent">
                      Password + Secret Key / compatible passkey
                    </td>
                    <td className="p-5 text-sm text-vk-muted">
                      {comp.authMethod}
                    </td>
                  </tr>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">
                      Open-source license
                    </td>
                    <td className="p-5 text-sm">
                      <Check className="w-5 h-5 text-green-500" />
                      <span className="sr-only">Yes</span>
                    </td>
                    <td className="p-5 text-sm">
                      {comp.openSource ?
                      <>
                        <Check className="w-5 h-5 text-green-500" />
                        <span className="sr-only">Yes</span>
                      </> :

                      <>
                        <X className="w-5 h-5 text-vk-accent" />
                        <span className="sr-only">No</span>
                      </>
                      }
                    </td>
                  </tr>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">
                      Public implementation for review
                    </td>
                    <td className="p-5 text-sm text-vk-muted">
                      Public SDK; not an external security audit
                    </td>
                    <td className="p-5 text-sm">
                      {comp.auditable ?
                      <>
                        <Check className="w-5 h-5 text-green-500" />
                        <span className="sr-only">Yes</span>
                      </> :

                      <>
                        <X className="w-5 h-5 text-vk-accent" />
                        <span className="sr-only">No</span>
                      </>
                      }
                    </td>
                  </tr>
                  <tr>
                    <td className="p-5 text-sm font-medium text-vk-muted">
                      Pricing
                    </td>
                    <td className="p-5 text-sm font-bold text-vk-accent">
                      Free local vault and IPFS sync; Premium extras
                    </td>
                    <td className="p-5 text-sm text-vk-muted">{comp.price}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {deep && (
              <section className="mb-16 max-w-3xl">
                <h2 className="text-2xl font-bold mb-4">
                  What actually changes when you leave {comp.name}
                </h2>
                {deep.en.map((paragraph) => (
                  <p key={paragraph.slice(0, 40)} className="text-sm text-vk-muted leading-relaxed mb-4">
                    {paragraph}
                  </p>
                ))}
                {seo?.articleEn && isSubstitute && (
                  <p className="text-sm text-vk-muted leading-relaxed mb-4">
                    For the full length-by-length breakdown, read{" "}
                    <Link href={seo.articleEn} className="text-vk-accent hover:underline">
                      {APP_NAME} vs {comp.name}: encryption, ownership and cost
                    </Link>
                    .
                  </p>
                )}
              </section>
            )}

            {}
            <div className="grid md:grid-cols-2 gap-8 mb-16">
              <div className="border border-white/5 bg-[#120a0a]/60 rounded-3xl p-8">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Check className="w-5 h-5 text-green-500" /> Why users choose{" "}
                  {comp.name}
                </h3>
                <ul className="space-y-3">
                  {comp.pros.map((pro, index) =>
                  <li
                    key={index}
                    className="text-sm text-vk-muted flex items-start gap-2">

                      <span className="text-green-500 font-bold">•</span> {pro}
                    </li>
                  )}
                </ul>
              </div>

              <div className="border border-vk-accent/10 bg-red-950/5 rounded-3xl p-8">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <X className="w-5 h-5 text-vk-accent" /> What to check with{" "}
                  {comp.name}
                </h3>
                <ul className="space-y-3">
                  {comp.cons.map((con, index) =>
                  <li
                    key={index}
                    className="text-sm text-vk-muted flex items-start gap-2">

                      <span className="text-vk-accent font-bold">•</span> {con}
                    </li>
                  )}
                </ul>
              </div>
            </div>

            {}
            <div className="space-y-12 mb-16">
              <section id="competitor-security" className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2.5">
                  <Lock className="w-6 h-6 text-vk-accent" /> Encryption and key derivation
                </h2>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>{comparison.security}</p>
                  <p>{copy.encryption}</p>
                </div>
              </section>

              <section id="competitor-storage" className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2.5">
                  <Database className="w-6 h-6 text-vk-accent" /> Vault copies and remote availability
                </h2>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>{comparison.storage}</p>
                  <p>{copy.storage}</p>
                </div>
              </section>

              <section id="competitor-access" className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2.5">
                  <UserCheck className="w-6 h-6 text-vk-accent" /> Account and unlocking methods
                </h2>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>{comparison.access}</p>
                  <p>{copy.access}</p>
                </div>
              </section>

              {comp.extraCompareSectionEn &&
              <section className="border-t border-white/10 pt-10">
                  <h2 className="text-2xl font-bold mb-4 flex items-center gap-2.5">
                    <Shield className="w-6 h-6 text-vk-accent" />{" "}
                    {comp.extraCompareSectionEn.title}
                  </h2>
                  <p className="text-sm text-vk-muted space-y-4 leading-relaxed">
                    {comp.extraCompareSectionEn.body}
                  </p>
                </section>
              }

              {}
              <section className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2.5">
                  <Shield className="w-6 h-6 text-vk-accent" /> Recovery and independent backups
                </h2>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>{copy.pricing}</p>
                  <p>{copy.recovery}</p>
                  <p>
                    <Link
                      href="https://blog.vaultkeepr.xyz/zero-knowledge-password-manager"
                      className="text-vk-accent hover:text-vk-accent underline underline-offset-4">
                      Read the full guide: What is a Zero-Knowledge Password Manager?
                    </Link>
                  </p>
                </div>
              </section>

              <section id="comparison-sources" className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-4">Sources and scope</h2>
                <p className="text-sm text-vk-muted mb-4 leading-relaxed">
                  Facts checked on <time dateTime={comp.factsCheckedAt}>{comp.factsCheckedAt}</time>.
                  {" "}Features depend on the client, format, KDF settings, and account model. Pricing can change by region, billing period, and promotion. USD prices are not converted to EUR here.
                </p>
                <ul className="space-y-2 text-sm">
                  {comp.sources.map((source) => (
                    <li key={source.url}>
                      <a href={source.url} className="text-vk-accent underline underline-offset-4 break-words">
                        {source.label}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-vk-muted mt-6">
                  VaultKeepR references:{" "}
                  <a href={`${docsBase}/architecture`} className="text-vk-accent underline">Architecture</a>{", "}
                  <a href={`${docsBase}/threat-model`} className="text-vk-accent underline">threat model</a>{", "}
                  <a href={`${docsBase}/recovery`} className="text-vk-accent underline">recovery</a>{", "}
                  <Link href="/pricing" className="text-vk-accent underline">pricing</Link>.
                </p>
              </section>

              {}
              <section className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2.5">
                  <HelpCircle className="w-6 h-6 text-vk-accent" /> Frequently asked questions
                </h2>
                                <Faq items={faqs} linkLabel="Direct link to this question" />
              </section>

              <RelatedComparisons heading="Other comparisons" basePath="/compare" items={related} />
            </div>

            <div className="border border-white/5 bg-white/[0.02] rounded-2xl p-6 text-center">
              <p className="text-sm text-vk-muted">
                Switching managers is also a good time to close the accounts you
                no longer use.{" "}
                <Link href="/delete-account" className="text-vk-accent hover:underline">
                  Our guides cover how to delete accounts on 15 major services.
                </Link>
              </p>
            </div>

            {}
            <div className="border border-red-950/40 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
              <Shield className="w-12 h-12 text-vk-accent mx-auto mb-6" />
              <h2 className="text-2xl sm:text-3xl font-black mb-4">
                Try a local-first vault
              </h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-xl mx-auto mb-8">
                {isSubstitute
                  ? `Use the transfer method for ${comp.name} above, then verify the imported entries. Keep a backup and your unlocking material available.`
                  : `Use these tools for their separate roles. If you are moving a legacy password database, follow its own export guide and verify the contents.`}
              </p>
              <div className="flex flex-col sm:flex-row justify-center gap-4">
                <Link
                  href={migrationGuideHref(comp.slug)}
                  className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold border border-white/20 hover:bg-white/5 transition-all">

                  {isSubstitute ? "Migration guide" : "Related guide"} <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/download"
                  className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all shadow-lg shadow-vk-accent/25">

                  Try VaultKeepR Free
                </Link>
              </div>
            </div>
          </div>

          <LandingFooter />
        </div>
      </main>
    </>);

}
