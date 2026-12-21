import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Check, X, Shield, ArrowRight, Lock, Database, UserCheck, HelpCircle } from "lucide-react";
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
  const seo = getCompareSeo(competitor);
  const pageTitle = isSubstitute
    ? seo?.titleFr ?? `Alternative à ${comp.name}, gratuite et sans e-mail`
    : `${comp.name} et VaultKeepR : des usages distincts`;
  const pageDescription = isSubstitute
    ? seo?.descriptionFr ??
      `Comparez ${comp.name} et VaultKeepR sur le chiffrement, le stockage, les accès et les exports, avec les différences qui comptent.`
    : `${comp.name} n'est pas un gestionnaire de mots de passe. Découvrez son rôle distinct de VaultKeepR sans présenter ces produits comme substituts.`;

  return {
    title: `${pageTitle} | ${APP_NAME}`,
    description: pageDescription,
    robots: {
      index: isSubstitute,
      follow: true,
      googleBot: { index: isSubstitute, follow: true }
    },
    alternates: {
      canonical: `/fr/compare/${competitor}`,
      languages: {
        "x-default": `/compare/${competitor}`,
        en: `/compare/${competitor}`,
        fr: `/fr/compare/${competitor}`
      }
    },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "website",
      alternateLocale: ["en_US"],
      locale: "fr_FR",
      title: `${pageTitle} | ${APP_NAME}`,
      description: pageDescription,
      url: `/fr/compare/${competitor}`
    },
    twitter: {
      card: "summary_large_image",
      title: `${pageTitle} | ${APP_NAME}`,
      description: pageDescription
    }
  };
}

export default async function ComparePageFr({ params }: Props) {
  const { competitor } = await params;
  const comp = COMPETITORS[competitor];
  if (!comp) notFound();
  const seo = getCompareSeo(competitor);
  const deep = COMPARE_DEEP_DIVE[competitor];

  const origin = getSiteOrigin();
  const pageUrl = `${origin}/fr/compare/${competitor}`;
  const faqs = getComparisonFaqs(comp, "fr");

  // Circular rotation within the category: each comparison gets exactly 4 incoming cross-links.
  const siblings = Object.values(COMPETITORS).filter((c) => c.comparisonKind === comp.comparisonKind);
  const self = siblings.findIndex((c) => c.slug === comp.slug);
  const related = Array.from({ length: Math.min(4, siblings.length - 1) }, (_, k) => siblings[(self + 1 + k) % siblings.length])
    .map((c) => ({ slug: c.slug, name: c.name }));
  const comparison = comp.comparison.fr;
  const isSubstitute = isPasswordComparison(comp);
  const copy = VAULTKEEPR_COMPARE_COPY.fr;
  const docsBase = "https://docs.vaultkeepr.xyz/fr/docs";


  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
    {
      "@type": "Product",
      // Page-scoped: a shared #product id collides with /pricing and
      // /premium offers, which carry the paid plans.
      "@id": `${pageUrl}#product`,
      "name": APP_NAME,
      "description": "Gestionnaire de mots de passe décentralisé & Zero-Knowledge",
      "brand": { "@type": "Brand", "name": APP_NAME },
      "image": [`${origin}/logos/vaultkeepr-shield-og.png`],
      "offers": {
        "@type": "Offer",
        "name": "Free",
        "price": "0",
        "priceCurrency": "EUR",
        "availability": "https://schema.org/InStock",
        "url": `${origin}/fr/download`
      }
    },
    {
      "@type": "WebPage",
      "@id": `${pageUrl}/#webpage`,
      "url": pageUrl,
      "name": `Comparatif ${APP_NAME} vs ${comp.name}`,
      "description": `Tableau comparatif détaillé entre ${APP_NAME} et ${comp.name}.`,
      dateModified: COMPARISON_FACTS_CHECKED,
      inLanguage: "fr-FR"
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer }
      }))

    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Accueil",
        item: `${origin}/fr`
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Comparatifs",
        item: `${origin}/fr/compare`
      },
      {
        "@type": "ListItem",
        position: 3,
        name: `${APP_NAME} vs ${comp.name}`,
        item: pageUrl
      }]

    }]

  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <LandingHeader />
      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
        <div className="relative z-10">


          <div className="mx-auto max-w-4xl px-4 sm:px-6 py-16 sm:py-24">
            {}
            <div className="text-center mb-16 relative">
              <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight mt-3 mb-6 hyphens-auto break-words">
                {seo?.h1Fr ?? `${APP_NAME} vs ${comp.name}`}
              </h1>
              <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
                Comparez {comp.name} et VaultKeepR selon le chiffrement, le stockage,
                l'accès et les formats d'export. Les notes ci-dessous distinguent
                les paramètres compatibles et les modèles de compte.
              </p>

              {isSubstitute && seo && (
                <div className="mt-8 max-w-2xl mx-auto rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-left">
                  <p className="text-xs font-mono uppercase tracking-wider text-vk-soft mb-3">
                    La réponse courte
                  </p>
                  <ul className="space-y-2 text-sm text-vk-muted leading-relaxed">
                    {seo.verdict.fr.map((line) => (
                      <li key={line} className="flex gap-2">
                        <span aria-hidden className="text-vk-accent">›</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                  <a
                    href="/fr/download"
                    data-testid="compare-verdict-cta"
                    className="mt-5 inline-flex items-center gap-2 rounded-xl px-6 h-12 text-sm font-bold transition-all hover:opacity-[0.96] active:scale-[0.99]"
                    style={{
                      background: "linear-gradient(145deg, #c13f3f 0%, #96302b 100%)",
                      color: "#fff"
                    }}
                  >
                    Essayer gratuitement
                    <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                  </a>
                  <p className="mt-3 text-xs text-vk-soft">
                    {seo.migrationFr}{" "}
                    <a className="text-vk-accent hover:underline" href={migrationGuideHref(competitor, "fr")}>
                      Étapes de migration
                    </a>
                  </p>
                </div>
              )}

              {isSubstitute && (
                <div className="mt-10 flex items-end justify-center gap-4 sm:gap-6">
                  <Image
                    src="/screenshots/ext-sc1.webp"
                    alt="Extension VaultKeepR affichant la liste des identifiants"
                    width={804}
                    height={1174}
                    loading="lazy"
                    sizes="(max-width: 640px) 120px, 180px"
                    className="w-[120px] sm:w-[180px] h-auto rounded-xl border border-white/10"
                  />
                  <Image
                    src="/screenshots/ios-sc2.webp"
                    alt="Application iOS VaultKeepR déverrouillée sur un téléphone"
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
                {`${comp.name} n’est pas un gestionnaire de mots de passe. Ces outils ont des usages distincts et ne sont pas des substituts. Cette page reste accessible pour expliquer leurs différences et les éventuels exports d’un ancien produit distinct.`}
              </aside>
            )}

            {}
            <p id="comparison-scroll-hint" className="text-sm text-vk-muted mb-3">
              Faites défiler horizontalement pour voir toutes les colonnes. Au clavier, placez le focus sur le tableau puis utilisez les flèches gauche et droite.
            </p>
            <div
              role="region"
              aria-label="Tableau comparatif"
              aria-describedby="comparison-scroll-hint"
              tabIndex={0}
              className="w-full max-w-full overflow-x-auto overscroll-x-contain border border-white/10 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md mb-16 shadow-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-vk-accent focus-visible:outline-offset-4">
              <table className="w-full min-w-[720px] table-fixed text-left border-collapse">
                <caption className="sr-only">{`${APP_NAME} et ${comp.name} : comparatif des capacités et des offres`}</caption>
                <colgroup>
                  <col style={{ width: "28%" }} />
                  <col style={{ width: "36%" }} />
                  <col style={{ width: "36%" }} />
                </colgroup>
                <thead>
                  <tr className="border-b border-white/10 bg-white/[0.02]">
                    <th scope="col" className="p-5 font-semibold text-sm text-vk-muted">Comparaison</th>
                    <th scope="col" className="p-5 font-bold text-sm text-white">{APP_NAME}</th>
                    <th scope="col" className="p-5 font-semibold text-sm text-vk-muted">{comp.name}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">Chiffrement</td>
                    <td className="p-5 text-sm font-bold text-vk-accent">XChaCha20-Poly1305 + Argon2id</td>
                    <td className="p-5 text-sm text-vk-muted">{comp.encryptionFr}</td>
                  </tr>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">Emplacement du stockage</td>
                    <td className="p-5 text-sm font-bold text-vk-accent">Coffre local chiffré / synchronisation IPFS</td>
                    <td className="p-5 text-sm text-vk-muted">{comp.storageTypeFr}</td>
                  </tr>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">Authentification</td>
                    <td className="p-5 text-sm font-bold text-vk-accent">Mot de passe + Secret Key / passkey compatible</td>
                    <td className="p-5 text-sm text-vk-muted">{comp.authMethodFr}</td>
                  </tr>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">Licence open source</td>
                    <td className="p-5 text-sm"><Check className="w-5 h-5 text-green-500" /> <span className="sr-only">Oui</span></td>
                    <td className="p-5 text-sm">{comp.openSource ? <><Check className="w-5 h-5 text-green-500" /> <span className="sr-only">Oui</span></> : <><X className="w-5 h-5 text-vk-accent" /> <span className="sr-only">Non</span></>}</td>
                  </tr>
                  <tr className="border-b border-white/5">
                    <td className="p-5 text-sm font-medium text-vk-muted">Implémentation publique à examiner</td>
                    <td className="p-5 text-sm text-vk-muted">SDK public ; pas un audit de sécurité externe</td>
                    <td className="p-5 text-sm">{comp.auditable ? <><Check className="w-5 h-5 text-green-500" /> <span className="sr-only">Oui</span></> : <><X className="w-5 h-5 text-vk-accent" /> <span className="sr-only">Non</span></>}</td>
                  </tr>
                  <tr>
                    <td className="p-5 text-sm font-medium text-vk-muted">Tarifs</td>
                    <td className="p-5 text-sm font-bold text-vk-accent">Coffre local et sync IPFS gratuits ; options Premium</td>
                    <td className="p-5 text-sm text-vk-muted">{comp.priceFr}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {deep && (
              <section className="mb-16 max-w-3xl">
                <h2 className="text-2xl font-bold mb-4">
                  Ce qui change vraiment en quittant {comp.name}
                </h2>
                {deep.fr.map((paragraph) => (
                  <p key={paragraph.slice(0, 40)} className="text-sm text-vk-muted leading-relaxed mb-4">
                    {paragraph}
                  </p>
                ))}
              </section>
            )}

            {}
            <div className="grid md:grid-cols-2 gap-8 mb-16">
              <div className="border border-white/5 bg-[#120a0a]/60 rounded-3xl p-8">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Check className="w-5 h-5 text-green-500" /> Pourquoi utiliser {comp.name}
                </h3>
                <ul className="space-y-3">
                  {comp.prosFr.map((pro, index) =>
                  <li key={index} className="text-sm text-vk-muted flex items-start gap-2">
                      <span className="text-green-500 font-bold">•</span> {pro}
                    </li>
                  )}
                </ul>
              </div>

              <div className="border border-vk-accent/10 bg-red-950/5 rounded-3xl p-8">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <X className="w-5 h-5 text-vk-accent" /> Points à vérifier avec {comp.name}
                </h3>
                <ul className="space-y-3">
                  {comp.consFr.map((con, index) =>
                  <li key={index} className="text-sm text-vk-muted flex items-start gap-2">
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
                  <Lock className="w-6 h-6 text-vk-accent" /> Chiffrement et dérivation des clés
                </h2>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>{comparison.security}</p>
                  <p>{copy.encryption}</p>
                </div>
              </section>

              <section id="competitor-storage" className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2.5">
                  <Database className="w-6 h-6 text-vk-accent" /> Copies du coffre et disponibilité distante
                </h2>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>{comparison.storage}</p>
                  <p>{copy.storage}</p>
                </div>
              </section>

              <section id="competitor-access" className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2.5">
                  <UserCheck className="w-6 h-6 text-vk-accent" /> Compte et méthodes de déverrouillage
                </h2>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>{comparison.access}</p>
                  <p>{copy.access}</p>
                </div>
              </section>

              {comp.extraCompareSectionFr &&
              <section className="border-t border-white/10 pt-10">
                  <h2 className="text-2xl font-bold mb-4 flex items-center gap-2.5">
                    <Shield className="w-6 h-6 text-vk-accent" />{" "}
                    {comp.extraCompareSectionFr.title}
                  </h2>
                  <p className="text-sm text-vk-muted space-y-4 leading-relaxed">
                    {comp.extraCompareSectionFr.body}
                  </p>
                </section>
              }

              {}
              <section className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2.5">
                  <Shield className="w-6 h-6 text-vk-accent" /> Récupération et sauvegardes indépendantes
                </h2>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>{copy.pricing}</p>
                  <p>{copy.recovery}</p>
                  <p>
                    <Link
                      href="https://blog.vaultkeepr.xyz/zero-knowledge-password-manager"
                      className="text-vk-accent hover:text-vk-accent underline underline-offset-4">
                      Lire le guide complet : le chiffrement zero-knowledge expliqué
                    </Link>
                  </p>
                </div>
              </section>

              <section id="comparison-sources" className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-4">Sources et périmètre</h2>
                <p className="text-sm text-vk-muted mb-4 leading-relaxed">
                  Faits vérifiés le <time dateTime={comp.factsCheckedAt}>{comp.factsCheckedAt}</time>.
                  {" "}Les fonctions dépendent du client, du format, des paramètres de la KDF et du modèle de compte. Les tarifs peuvent changer selon la région, la période de facturation et les promotions. Les prix en USD ne sont pas convertis en EUR ici.
                </p>
                <ul className="space-y-2 text-sm">
                  {comp.sources.map((source) => (
                    <li key={source.url}>
                      <a href={source.url} className="text-vk-accent underline underline-offset-4 break-words">
                        {source.labelFr}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-vk-muted mt-6">
                  Références VaultKeepR :{" "}
                  <a href={`${docsBase}/architecture`} className="text-vk-accent underline">Architecture</a>{", "}
                  <a href={`${docsBase}/threat-model`} className="text-vk-accent underline">modèle de menaces</a>{", "}
                  <a href={`${docsBase}/recovery`} className="text-vk-accent underline">récupération</a>{", "}
                  <Link href="/fr/pricing" className="text-vk-accent underline">tarifs</Link>.
                </p>
              </section>

              {}
              <section className="border-t border-white/10 pt-10">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2.5">
                  <HelpCircle className="w-6 h-6 text-vk-accent" /> Questions fréquentes
                </h2>
                                <Faq items={faqs} linkLabel="Lien direct vers cette question" />
              </section>

              <RelatedComparisons heading="Autres comparatifs" basePath="/fr/compare" items={related} />
            </div>

            <div className="border border-white/5 bg-white/[0.02] rounded-2xl p-6 text-center">
              <p className="text-sm text-vk-muted">
                Changer de gestionnaire est aussi le bon moment pour fermer les
                comptes que vous n&apos;utilisez plus.{" "}
                <Link href="/fr/supprimer-compte" className="text-vk-accent hover:underline">
                  Nos guides couvrent la suppression sur 15 grands services.
                </Link>
              </p>
            </div>

            {}
            <div className="border border-red-950/40 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
              <Shield className="w-12 h-12 text-vk-accent mx-auto mb-6" />
              <h2 className="text-2xl sm:text-3xl font-black mb-4">
                Essayer un coffre local en priorité
              </h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-xl mx-auto mb-8">
                {isSubstitute
                  ? `Utilisez la méthode de transfert indiquée pour ${comp.name}, puis vérifiez les entrées importées. Conservez une sauvegarde et vos secrets de déverrouillage.`
                  : `Utilisez ces outils pour leurs rôles distincts. Pour transférer une ancienne base de mots de passe, suivez son propre guide d'export et vérifiez son contenu.`}
              </p>
              <div className="flex flex-col sm:flex-row justify-center gap-4">
                <a href={migrationGuideHref(comp.slug, "fr")} className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold border border-white/20 hover:bg-white/5 transition-all">
                  {isSubstitute ? "Guide de migration" : "Guide associé"} <ArrowRight className="w-4 h-4" />
                </a>
                <Link href="/fr/download" className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all shadow-lg shadow-vk-accent/25">
                  Essayer gratuitement
                </Link>
              </div>
            </div>

          </div>

          <LandingFooter />
        </div>
      </main>
    </>);

}
