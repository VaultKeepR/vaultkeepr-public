import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ShieldAlert, Key, HelpCircle, Lock } from "lucide-react";
import { FORGOT_SERVICES } from "@/data/pSeoData";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { ParticleBackground } from "@/components/landing/ParticleBackground";

interface Props {
  params: Promise<{service: string;}>;
}

export async function generateStaticParams() {
  return Object.keys(FORGOT_SERVICES).map((service) => ({ service }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { service } = await params;
  const s = FORGOT_SERVICES[service];
  if (!s) return {};

  const origin = getSiteOrigin();
  const title = `Mot de passe ${s.name} oublié ? Comment récupérer votre compte`;
  const description = `Suivez ce guide de récupération pour réinitialiser votre mot de passe ${s.name}. Conseils de sécurité sur la double authentification et la protection de vos comptes.`;

  return {
    title,
    description,
    robots: { index: false, follow: true },
    alternates: {
      canonical: `/fr/mot-de-passe-oublie/${service}`,
      languages: {
        "x-default": `/forgot-password/${service}`,
        en: `/forgot-password/${service}`,
        fr: `/fr/mot-de-passe-oublie/${service}`
      }
    },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "website",
      alternateLocale: ["en_US"],
      locale: "fr_FR",
      title,
      description,
      url: `/fr/mot-de-passe-oublie/${service}`
    },
    twitter: {
      title,
      description
    }
  };
}

export default async function ForgotPasswordPageFr({ params }: Props) {
  const { service } = await params;
  const s = FORGOT_SERVICES[service];
  if (!s) notFound();

  const origin = getSiteOrigin();
  const pageUrl = `${origin}/fr/mot-de-passe-oublie/${service}`;


  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
    {
      "@type": "HowTo",
      "name": `Comment réinitialiser votre mot de passe ${s.name} oublié`,
      "description": `Procédure de récupération étape par étape pour le service ${s.name}.`,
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
        "name": `Puis-je récupérer mon compte ${s.name} sans accès à mon e-mail ?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": `Oui. Si vous perdez l'accès à votre e-mail principal, vous pouvez utiliser un numéro de téléphone de secours lié ou les codes de secours générés lors de la configuration de votre compte ${s.name}.`
        }
      },
      {
        "@type": "Question",
        "name": `Comment éviter d'oublier mes mots de passe à l'avenir ?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "En utilisant un gestionnaire de mots de passe zero-knowledge local comme VaultKeepR. Toutes vos clés sont chiffrées sur votre appareil et déverrouillées via biométrie sans aucun mot de passe maître central."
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
                Mot de passe {s.name} oublié ? Voici comment le récupérer
              </h1>
              <p className="text-lg text-vk-muted leading-relaxed">
                Perdre l'accès à ses comptes peut être stressant. Suivez ce guide officiel pour réinitialiser votre mot de passe et récupérer votre profil {s.name} en toute sécurité.
              </p>
            </div>

            {}
            <div className="border border-white/10 rounded-3xl bg-[#120a0a]/90 backdrop-blur-md p-8 sm:p-10 shadow-2xl mb-12">
              <h2 className="text-xl font-bold mb-8 flex items-center gap-2.5">
                <ShieldAlert className="w-5.5 h-5.5 text-vk-accent" /> Procédure de secours pour {s.name} :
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
                  href={s.officialRecoveryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-xl text-sm font-semibold bg-white/5 border border-white/10 hover:bg-white/10 transition-all">

                  Page officielle de réinitialisation {s.name} <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            {}
            <div className="space-y-12 mb-12">
              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Lock className="w-5.5 h-5.5 text-vk-accent" /> Les failles de sécurité des méthodes de récupération classiques
                </h3>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>
                    La réinitialisation de vos identifiants pour des services comme {s.name} s'appuie généralement sur un canal secondaire, tel qu'un code reçu par SMS ou un lien envoyé sur un e-mail de récupération. Bien que simples d'utilisation, ces méthodes historiques souffrent de vulnérabilités critiques face aux attaques modernes.
                  </p>
                  <p>
                    <strong>Récupération par SMS (SIM Swapping) :</strong> Les attaques par détournement de carte SIM sont en pleine expansion. En usurpant votre identité auprès du support de votre opérateur téléphonique, un pirate peut faire transférer votre numéro vers une carte SIM en sa possession. Il intercepte alors instantanément tous les codes d'authentification double-facteur (2FA) et de réinitialisation envoyés par SMS.
                  </p>
                  <p>
                    <strong>Vulnérabilité de l'e-mail de secours :</strong> Si votre messagerie principale ou de secours est compromise, c'est l'ensemble de votre vie numérique qui est exposée. Un attaquant ayant accès à votre boîte de réception peut déclencher des demandes de réinitialisation de mot de passe sur tous vos comptes connectés et les intercepter sans éveiller vos soupçons.
                  </p>
                </div>
              </section>

              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <ShieldAlert className="w-5.5 h-5.5 text-vk-accent" /> L'ingénierie sociale et les fausses questions de sécurité
                </h3>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>
                    De nombreux services proposent encore des questions de sécurité (« Quel était le nom de votre premier animal de compagnie ? », « Dans quelle ville êtes-vous né ? ») pour récupérer l'accès à un compte. À l'ère des réseaux sociaux, les réponses à ces questions sont souvent publiques ou faciles à deviner pour un attaquant méthodique via l'ingénierie sociale.
                  </p>
                  <p>
                    De plus, les formulaires de récupération d'urgence exigent parfois des informations d'identité (comme une pièce d'identité ou des détails de facturation). Non seulement la transmission de ces documents pose des risques de confidentialité majeurs si la plateforme est compromise, mais le processus de vérification manuelle par le support client peut prendre des jours, vous laissant bloqué hors de vos comptes critiques.
                  </p>
                </div>
              </section>

              <section className="border-t border-white/10 pt-10">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Key className="w-5.5 h-5.5 text-vk-accent" /> Comment éliminer définitivement le risque de perte de mot de passe
                </h3>
                <div className="text-sm text-vk-muted space-y-4 leading-relaxed">
                  <p>
                    La seule méthode infaillible consiste à supprimer totalement le besoin de retenir des mots de passe. Un gestionnaire de mots de passe décentralisé et "local-first" retire le facteur humain de l'équation de sécurité.
                  </p>
                  <p>
                    Avec <strong>{APP_NAME}</strong>, vos clés cryptographiques sont générées directement sur votre machine et chiffrées à l'aide de l'algorithme de pointe **XChaCha20-Poly1305**. L'authentification repose sur des standards modernes tels que l'**Account Abstraction biométrique (ERC-4337)** ou les **passkeys de votre système d'exploitation** (FaceID/TouchID). Vous n'avez aucun mot de passe maître central à mémoriser ou à perdre, et vos données ne transitent jamais par un serveur cloud d'entreprise.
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
                    <h4 className="font-bold text-white mb-2">Que se passe-t-il si je perds mon appareil physique ?</h4>
                    <p className="leading-relaxed">
                      VaultKeepR intègre un protocole de récupération de secours basé sur le partage de secret de Shamir (Shamir Secret Sharing). Ce protocole mathématique vous permet de diviser votre clé de chiffrement en plusieurs fragments sécurisés (par exemple, 5 fragments). Vous pouvez ensuite distribuer ces fragments à des contacts de confiance ou sur d'autres supports physiques. Un seuil prédéfini (par exemple, 3 fragments sur 5) suffit pour restaurer l'intégralité de vos accès sans dépendre d'un serveur d'assistance centralisé.
                    </p>
                  </div>
                  <div className="bg-[#120a0a]/40 border border-white/5 rounded-2xl p-6">
                    <h4 className="font-bold text-white mb-2">Pourquoi privilégier les Passkeys par rapport aux mots de passe ?</h4>
                    <p className="leading-relaxed">
                      Les passkeys reposent sur la cryptographie asymétrique et remplacent le mot de passe par une signature cryptographique générée localement. Contrairement aux mots de passe classiques, ils sont intrinsèquement résistants au phishing (hameçonnage), car la signature générée est liée de manière unique au domaine du site web sur lequel vous vous connectez.
                    </p>
                  </div>
                </div>
              </section>
            </div>

            {}
            <div className="border border-vk-accent/10 bg-gradient-to-br from-[#1c0d0d] to-[#120707] rounded-3xl p-8 sm:p-10 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-48 h-48 bg-vk-accent/5 rounded-full blur-[60px]" />
              <Key className="w-12 h-12 text-vk-accent mx-auto mb-6" />
              <h2 className="text-2xl font-bold mb-4">Ne perdez plus jamais un seul mot de passe.</h2>
              <p className="text-vk-muted text-sm sm:text-base max-w-lg mx-auto mb-8">
                Réinitialiser ses mots de passe est fatiguant. Avec VaultKeepR, vos clés sont chiffrées localement et accessibles par simple passkey. Sécurité absolue, sans création de compte.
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
