import type { Metadata } from "next";
import Link from "next/link";
import { Shield, ArrowRight, UserX, Download, CreditCard, Unplug, Clock } from "lucide-react";
import { DELETE_SERVICES } from "@/data/pSeoData";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { ParticleBackground } from "@/components/landing/ParticleBackground";
import { BreadcrumbScript } from "@/lib/schema";
import { headers } from "next/headers";
import { Faq } from "@/components/landing/Faq";

export const metadata: Metadata = {
  title: `Comment Supprimer Définitivement vos Comptes | ${APP_NAME}`,
  description:
    "Guides pas à pas pour clôturer ou supprimer vos comptes sur Google, Apple, Facebook, Amazon, Netflix et bien d'autres services.",
  alternates: {
    canonical: "/fr/supprimer-compte",
    languages: {
      "x-default": "/delete-account",
      en: "/delete-account",
      fr: "/fr/supprimer-compte"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Comment Supprimer Définitivement vos Comptes | ${APP_NAME}`,
    description:
      "Guides détaillés étape par étape pour clôturer ou supprimer définitivement vos comptes sur les plateformes populaires.",
    url: "/fr/supprimer-compte"
  },
  twitter: {
    card: "summary_large_image",
    title: `Comment Supprimer Définitivement vos Comptes | ${APP_NAME}`,
    description:
      "Guides détaillés étape par étape pour clôturer ou supprimer définitivement vos comptes sur les plateformes populaires."
  }
};

const FEATURED = ["google", "facebook", "amazon", "instagram", "netflix"];

const FAQ_ITEMS = [
  {
    question: "Quelle est la différence entre désactiver et supprimer un compte ?",
    answer:
      "La désactivation masque votre profil mais conserve vos données, et vous pouvez vous reconnecter quand vous voulez. La suppression efface le compte définitivement. Facebook, Instagram et Steam vous font choisir entre les deux, lisez l'écran de confirmation avant de cliquer."
  },
  {
    question: "Peut-on récupérer un compte après l'avoir supprimé ?",
    answer:
      "Souvent, oui. La plupart des services laissent le compte dans un état désactivé pendant deux à quatre semaines avant effacement. Se reconnecter pendant cette fenêtre annule la suppression. Une fois la fenêtre passée, le compte et ses données sont perdus, et le support ne peut pas les restaurer."
  },
  {
    question: "Comment supprimer un compte auquel je ne peux plus me connecter ?",
    answer:
      "Récupérez d'abord le mot de passe, puis supprimez. Un compte auquel vous ne pouvez pas vous authentifier ne peut pas être supprimé : c'est voulu, cela empêche quiconque d'effacer le compte de quelqu'un d'autre. Nos guides mot de passe oublié couvrent la procédure exacte pour les grands services."
  },
  {
    question: "Que deviennent mes données après la suppression du compte ?",
    answer:
      "La copie active est effacée, mais les sauvegardes subsistent un temps. Chaque entreprise indique sa fenêtre de rétention dans sa politique de confidentialité. Si les données comptent pour vous, lisez-la avant de supprimer plutôt qu'après."
  },
  {
    question: "Est-ce vraiment utile de supprimer ses vieux comptes ?",
    answer:
      "Priorisez les comptes qui contiennent des moyens de paiement, des documents d'identité ou des données de santé. Un compte inutilisé que personne ne surveille est la cible la plus facile d'une prise de contrôle. Pour un compte sans données sensibles, dix minutes suffisent, mais l'urgence est moindre."
  }
];

export default async function DeleteAccountIndexPageFr() {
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
        { name: "Accueil", item: "/fr" },
        { name: "Supprimer son compte", item: "/fr/supprimer-compte" }]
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
                Supprimer vos comptes en ligne définitivement
              </h1>
              <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
                Les comptes oubliés gardent vos données sur des serveurs que
                vous ne contrôlez plus. Cette page donne les étapes exactes de
                suppression pour 15 grands services, le ménage à faire avant de
                cliquer, et ce que deviennent vos données ensuite.
              </p>
            </div>

            <section className="mb-16">
              <h2 className="text-2xl sm:text-3xl font-black mb-8">
                Avant de supprimer quoi que ce soit
              </h2>
              <div className="grid sm:grid-cols-2 gap-6">
                <div className="border border-white/10 rounded-2xl bg-[#120a0a]/90 backdrop-blur-md p-6">
                  <Download className="w-5 h-5 text-vk-accent mb-3" />
                  <h3 className="font-bold text-white mb-2">
                    Exportez ce que vous voulez garder
                  </h3>
                  <p className="text-sm text-vk-muted leading-relaxed">
                    Google Takeout, le téléchargement d&apos;informations
                    Facebook et les rapports de commandes Amazon permettent de
                    récupérer vos données au préalable. Une fois le compte
                    effacé, le lien de téléchargement disparaît avec lui.
                  </p>
                </div>
                <div className="border border-white/10 rounded-2xl bg-[#120a0a]/90 backdrop-blur-md p-6">
                  <CreditCard className="w-5 h-5 text-vk-accent mb-3" />
                  <h3 className="font-bold text-white mb-2">
                    Détachez vos moyens de paiement
                  </h3>
                  <p className="text-sm text-vk-muted leading-relaxed">
                    Résiliez les abonnements et retirez les cartes enregistrées
                    avant de fermer le compte. Un compte supprimé peut continuer
                    à vous facturer tant que la carte y reste attachée.
                  </p>
                </div>
                <div className="border border-white/10 rounded-2xl bg-[#120a0a]/90 backdrop-blur-md p-6">
                  <Unplug className="w-5 h-5 text-vk-accent mb-3" />
                  <h3 className="font-bold text-white mb-2">
                    Révoquez les accès tiers
                  </h3>
                  <p className="text-sm text-vk-muted leading-relaxed">
                    Les applications qui se connectent via Google ou Facebook
                    continuent de fonctionner avec leur jeton jusqu'à ce que
                    vous les révoquiez dans les paramètres des applications
                    connectées.
                  </p>
                </div>
                <div className="border border-white/10 rounded-2xl bg-[#120a0a]/90 backdrop-blur-md p-6">
                  <Clock className="w-5 h-5 text-vk-accent mb-3" />
                  <h3 className="font-bold text-white mb-2">
                    Attendez-vous à un délai de grâce
                  </h3>
                  <p className="text-sm text-vk-muted leading-relaxed">
                    La plupart des services désactivent d'abord et effacent des
                    semaines plus tard. Steam verrouille ainsi le compte 30
                    jours après la demande. Tant que la fenêtre est ouverte, le
                    compte n'est pas parti.
                  </p>
                </div>
              </div>
            </section>

            <section className="mb-16">
              <h2 className="text-2xl sm:text-3xl font-black mb-8">
                Pas à pas : les cinq grands
              </h2>
              <div className="grid md:grid-cols-2 gap-6">
                {featured.map((service, index) => (
                <div
                  key={service.slug}
                  className={`border border-white/10 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-6 ${index === 0 ? "md:col-span-2" : ""}`}>
                  <h3 className="font-bold text-lg text-white mb-4">
                    Supprimer votre compte {service.name}
                  </h3>
                  <ol className="text-sm text-vk-muted leading-relaxed space-y-2 mb-6 list-decimal list-inside">
                    {service.stepsFr.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                  <div className="flex flex-wrap gap-3">
                    <a
                      href={service.officialDeleteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl text-sm font-medium bg-white/5 border border-white/10 hover:bg-white/10 text-white transition-all">
                      Page officielle <ArrowRight className="w-4 h-4" />
                    </a>
                    <Link
                      href={`/fr/supprimer-compte/${service.slug}`}
                      className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl text-sm font-medium bg-vk-accent/10 border border-vk-accent/30 hover:bg-vk-accent/20 text-vk-accent transition-all">
                      Guide complet
                    </Link>
                  </div>
                </div>
                ))}
              </div>
            </section>

            <section className="mb-16">
              <h2 className="text-2xl sm:text-3xl font-black mb-8">
                Les 15 services
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {servicesList.map((service) =>
                <div
                  key={service.slug}
                  className="border border-white/10 hover:border-vk-accent/30 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-6 flex flex-col justify-between transition-all duration-300 group hover:shadow-lg hover:shadow-red-950/20">

                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="font-bold text-lg text-white group-hover:text-vk-accent transition-colors">
                        Supprimer {service.name}
                      </span>
                      <UserX className="w-4 h-4 text-vk-soft group-hover:text-vk-accent transition-colors" />
                    </div>
                    <p className="text-sm text-vk-muted mb-6 leading-relaxed">
                      Liens directs de fermeture, instructions et conséquences de la suppression définitive de votre compte {service.name}.
                    </p>
                  </div>
                  <Link
                  href={`/fr/supprimer-compte/${service.slug}`}
                  className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold bg-white/5 border border-white/10 hover:bg-vk-accent-solid hover:border-vk-accent text-white transition-all group-hover:shadow-md">

                    Étapes de suppression <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
                )}
              </div>
              <p className="text-sm text-[var(--vk-text-muted)] mt-8 text-center">
                Vous cherchez un service qui n&apos;est pas dans la liste ?{" "}
                <a
                  href="https://justdelete.me"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-vk-accent hover:underline">
                  justdelete.me
                </a>{" "}
                référence les liens de suppression directs de centaines de
                services plus petits.
              </p>
            </section>

            <section className="mb-16 max-w-3xl mx-auto">
              <h2 className="text-2xl sm:text-3xl font-black mb-8">
                Questions fréquentes avant de supprimer
              </h2>
                            <Faq items={FAQ_ITEMS} linkLabel="Lien direct vers cette question" />
            </section>

            <div className="border border-red-950/40 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
              <Shield className="w-12 h-12 text-vk-accent mx-auto mb-6" />
              <h2 className="text-2xl sm:text-3xl font-black mb-4">
                Sécurisez vos comptes restants
              </h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-xl mx-auto mb-8">
                Protégez les services que vous continuez à utiliser à l'aide de clés cryptographiques longues et uniques. VaultKeepR s'occupe de les générer et de les stocker sans aucun serveur cloud tiers.
              </p>
              <Link href="/fr/download" className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all shadow-lg shadow-vk-accent/25">
                Télécharger VaultKeepR
              </Link>
            </div>
          </div>

          <LandingFooter />
        </div>
      </main>
    </>
  );
}
