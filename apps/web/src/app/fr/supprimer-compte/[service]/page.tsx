import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ShieldAlert, Key, HelpCircle, Lock } from "lucide-react";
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
  const title = `Comment supprimer votre compte ${s.name} définitivement`;
  const description = `Suivez ce guide étape par étape pour fermer et supprimer définitivement votre compte ${s.name}. Protégez votre vie privée et sécurisez vos autres profils avec VaultKeepR.`;

  return {
    title,
    description,
    robots: { index: false, follow: true },
    alternates: {
      canonical: `/fr/supprimer-compte/${service}`,
      languages: {
        "x-default": `/delete-account/${service}`,
        en: `/delete-account/${service}`,
        fr: `/fr/supprimer-compte/${service}`
      }
    },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "website",
      alternateLocale: ["en_US"],
      locale: "fr_FR",
      title,
      description,
      url: `/fr/supprimer-compte/${service}`
    },
    twitter: {
      title,
      description
    }
  };
}

export default async function DeleteAccountPageFr({ params }: Props) {
  const { service } = await params;
  const s = DELETE_SERVICES[service];
  if (!s) notFound();

  const origin = getSiteOrigin();
  const pageUrl = `${origin}/fr/supprimer-compte/${service}`;


  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
    {
      "@type": "HowTo",
      "name": `Comment supprimer définitivement votre compte ${s.name}`,
      "description": `Procédure étape par étape de fermeture de compte pour le service ${s.name}.`,
      "step": s.stepsFr.map((step, index) => ({
        "@type": "HowToStep",
        "position": index + 1,
        "text": step
      }))
    },
    {
      "@type": "FAQPage",
      "mainEntity": [
      {
        "@type": "Question",
        "name": `La suppression de mon compte ${s.name} effacera-t-elle mes données ?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": `Oui, la plupart des plateformes suppriment définitivement vos données personnelles, fichiers et historiques de facturation après une période de latence (généralement 30 jours). Assurez-vous de télécharger une copie de vos données avant de fermer le compte.`
        }
      },
      {
        "@type": "Question",
        "name": `Comment sécuriser mes autres comptes après avoir supprimé ${s.name} ?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "En utilisant un gestionnaire de mots de passe zero-knowledge local comme VaultKeepR. Il génère et stocke des clés de connexion uniques et complexes directement sur votre appareil, limitant les risques de piratage croisé."
        }
      }]

    }]

  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30">
        <ParticleBackground />
        <div className="relative z-10">
          <LandingHeader />

          <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 sm:py-24">
            {}
            <div className="mb-14 relative">
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight mt-3 mb-5">
                Comment Supprimer Définitivement Votre Compte {s.name}
              </h1>
              <p className="text-lg text-vk-muted leading-relaxed">
                Reprenez le contrôle de votre empreinte numérique. Suivez ce guide simple étape par étape pour fermer votre compte {s.name} et effacer vos données personnelles.
              </p>
            </div>

            {}
            <div className="border border-white/10 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-8 sm:p-10 shadow-2xl mb-12">
              <h2 className="text-xl font-bold mb-8 flex items-center gap-2.5">
                <ShieldAlert className="w-5.5 h-5.5 text-vk-accent" /> Procédure de suppression pour {s.name} :
              </h2>
              <div className="space-y-6 relative before:absolute before:left-[17px] before:top-2 before:bottom-2 before:w-[2px] before:bg-white/5">
                {s.stepsFr.map((step, index) =>
                <div key={index} className="flex gap-6 relative">
                    <div className="w-9 h-9 rounded-full bg-red-950 text-vk-accent border border-vk-accent/30 flex items-center justify-center font-bold text-sm shrink-0 z-10">
                      {index + 1}
                    </div>
                    <p className="text-vk-muted text-base leading-relaxed pt-1">{step}</p>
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

                  Paramètres Officiels de {s.name} <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            {}
            <div className="space-y-12 mb-12">
              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Lock className="w-5.5 h-5.5 text-vk-accent" /> Pourquoi vous devriez supprimer vos comptes inutilisés
                </h3>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>
                    Chaque profil en ligne contient des données sensibles : e-mails, numéros de téléphone, historique de navigation, informations de facturation et mots de passe. Lorsqu'un site subit une fuite de données, vos identifiants sont revendus, vous exposant à des cyberattaques sur d'autres services par rebond.
                  </p>
                  <p>
                    <strong>Réduire la surface d'attaque :</strong> Fermer vos comptes inactifs est la méthode la plus directe pour protéger vos données. Si une plateforme n'a plus d'informations sur vous, elle ne peut plus les divulguer.
                  </p>
                  <p>
                    <strong>Surveillance publicitaire :</strong> Beaucoup d'entreprises continuent de collecter vos métadonnées d'utilisation et de connexion même après que vous ayez arrêté d'utiliser le service. Une demande de suppression met fin à ce profilage.
                  </p>
                </div>
              </section>

              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <ShieldAlert className="w-5.5 h-5.5 text-vk-accent" /> Sécuriser votre identité numérique après la fermeture
                </h3>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>
                    Après la suppression de votre compte {s.name}, auditez vos autres comptes. Si vous utilisiez le même mot de passe pour d'autres sites, modifiez-les immédiatement.
                  </p>
                  <p>
                    Nous vous suggérons de remplacer vos clés d'accès par des codes uniques et aléatoires générés localement.
                  </p>
                </div>
              </section>

              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Key className="w-5.5 h-5.5 text-vk-accent" /> Confidentialité totale avec le stockage décentralisé
                </h3>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>
                    Les gestionnaires de mots de passe classiques hébergent vos données sur leurs serveurs centraux, qui restent des cibles idéales pour les hackers.
                  </p>
                  <p>
                    <strong>{APP_NAME}</strong> résout ce problème en enregistrant vos coffres uniquement en local ou de façon décentralisée via le réseau pair-à-pair **IPFS**. Vos informations sont chiffrées de bout en bout avec l'algorithme **XChaCha20-Poly1305** directement sur votre machine. Aucune inscription, aucun e-mail requis.
                  </p>
                </div>
              </section>

              {}
              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <HelpCircle className="w-5.5 h-5.5 text-vk-accent" /> Questions Fréquentes (FAQ)
                </h3>
                <div className="space-y-6 text-sm text-vk-muted">
                  <div className="bg-[#120a0a]/40 border border-white/5 rounded-2xl p-6">
                    <h4 className="font-bold text-white mb-2">Est-il possible de restaurer un compte supprimé ?</h4>
                    <p className="leading-relaxed">
                      La plupart des services laissent un délai de grâce (généralement 14 à 30 jours) pendant lequel une simple connexion annule la procédure. Une fois cette période écoulée, vos profils et bases de données associés sont purgés définitivement de leurs serveurs.
                    </p>
                  </div>
                  <div className="bg-[#120a0a]/40 border border-white/5 rounded-2xl p-6">
                    <h4 className="font-bold text-white mb-2">Comment VaultKeepR me protège-t-il sans compte centralisé ?</h4>
                    <p className="leading-relaxed">
                      Plutôt que d'utiliser un mot de passe maître centralisé en ligne, VaultKeepR s'appuie sur des Passkeys biométriques ou des comptes intelligents cryptographiques (ERC-4337). Vos clés restent dans la puce de sécurité de votre appareil, garantissant que vous êtes le seul détenteur des droits d'accès.
                    </p>
                  </div>
                </div>
              </section>
            </div>

            {}
            <div className="border border-vk-accent/10 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-10 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
              <Key className="w-12 h-12 text-vk-accent mx-auto mb-6" />
              <h2 className="text-2xl font-bold mb-4">Reprenez le contrôle de votre sécurité.</h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-lg mx-auto mb-8">
                Fermez vos vieux comptes et blindez ceux que vous conservez. Utilisez VaultKeepR pour générer des mots de passe uniques pour chaque site, 100% hors ligne et sans inscription.
              </p>
              <Link href="/fr/download" className="inline-flex items-center justify-center gap-2 px-8 h-12 rounded-xl text-sm font-semibold bg-vk-accent-solid text-white hover:bg-vk-accent-hover transition-all shadow-lg shadow-vk-accent/25">
                Essayer VaultKeepR Gratuitement
              </Link>
            </div>

          </div>

          <LandingFooter />
        </div>
      </main>
    </>);

}
