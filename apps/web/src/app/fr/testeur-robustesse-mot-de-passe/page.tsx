import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { BreadcrumbScript } from "@/lib/schema";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { StrengthChecker } from "@/app/password-strength-checker/StrengthChecker";

export const metadata: Metadata = {
  title: `Testeur de robustesse de mot de passe (2026) | ${APP_NAME}`,
  description:
    "Testeur gratuit d'entropie de mot de passe : bits réels avec pénalités dictionnaire et motifs, estimation de temps de cassage hors ligne. 100 % côté client, rien n'est envoyé.",
  alternates: {
    canonical: "/fr/testeur-robustesse-mot-de-passe",
    languages: {
      "x-default": "/password-strength-checker",
      en: "/password-strength-checker",
      fr: "/fr/testeur-robustesse-mot-de-passe"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Testeur de robustesse de mot de passe (2026) | ${APP_NAME}`,
    description:
      "Entropie réelle en bits, pénalités dictionnaire et motifs, temps de cassage hors ligne. 100 % côté client.",
    url: "/fr/testeur-robustesse-mot-de-passe"
  },
  twitter: {
    card: "summary_large_image",
    title: `Testeur de robustesse de mot de passe (2026) | ${APP_NAME}`,
    description:
      "Entropie réelle, pénalités dictionnaire et motifs, temps de cassage. Rien ne quitte votre navigateur."
  }
};

export default async function PasswordStrengthCheckerFrPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
          { name: "Accueil", item: "/fr" },
          { name: "Testeur de robustesse", item: "/fr/testeur-robustesse-mot-de-passe" }
        ]}
      />
      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-emerald-500/30">
        <div className="relative z-10">
          <LandingHeader />
          <section className="mx-auto max-w-3xl px-4 pb-20 pt-14 sm:pt-20">
            <h1 className="text-3xl font-bold sm:text-4xl">
              Testeur de robustesse de mot de passe
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-white/60">
              La plupart des testeurs comptent des classes de caractères : une majuscule, un
              chiffre, voila. Ce modèle est dépassé et facile à contourner. Cet outil calcule
              l'entropie qui compte vraiment : entropie d'alphabet moins pénalités dictionnaire
              et motifs, puis un temps de cassage hors ligne contre un attaquant à 100 milliards
              d'essais par seconde.
            </p>
            <p className="mt-3 text-lg leading-relaxed text-white/60">
              L'estimateur suppose un attaquant hors ligne conservateur. VaultKeepR va plus
              loin : les clés sont dérivées avec Argon2id, ce qui multiplie le coût de chaque
              essai ; casser un vrai coffre est bien plus lent que les chiffres affichés ici.
            </p>

            <div className="mt-10">
              <StrengthChecker locale="fr" />
            </div>

            <div className="mt-12 space-y-6 text-white/70">
              <h2 className="text-xl font-semibold text-white">
                Comment l'entropie est calculée
              </h2>
              <p>
                Un mot de passe aléatoire sur un alphabet de N caractères et de longueur L porte
                L x log2(N) bits d'entropie : 8 caractères sur un clavier de 95 symboles donnent
                environ 52,7 bits. Ce chiffre surestime la sécurité réelle, il est donc réduit :
              </p>
              <ul className="list-disc space-y-2 pl-6">
                <li>
                  <strong>Pénalité dictionnaire :</strong> les mots de la grande liste EFF (7 776
                  mots) et les mots de passe courants sont détectés après substitutions
                  courantes (a pour @, s pour $, o pour 0). Chaque correspondance retire des
                  bits proportionnels à sa longueur.
                </li>
                <li>
                  <strong>Pénalités de motifs :</strong> séquences de clavier (azerty, qwerty,
                  123456), suites alphabétiques ou numériques, caractères répétés et blocs
                  répétés retirent des bits.
                </li>
                <li>
                  <strong>Temps de cassage :</strong> les bits effectifs sont convertis en temps
                  à 10^11 essais par seconde, l'ordre de grandeur d'une attaque GPU hors ligne
                  contre un hachage rapide. VaultKeepR dérive ses clés avec Argon2id, qui ralentit
                  chaque essai bien davantage ; l'estimation affichée reste volontairement
                  prudente.
                </li>
              </ul>
              <p>
                La conclusion pratique rejoint les recommandations NIST SP 800-63B : la longueur
                bat les règles de composition. Une phrase de passe de cinq mots aléatoires
                dépasse un code de 10 caractères bourré de symboles.
              </p>
            </div>

            <div className="mt-12 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-6">
              <h2 className="text-lg font-semibold text-white">
                Tester ses mots de passe est la première étape. Les stocker, c'est le but.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                VaultKeepR est un gestionnaire de mots de passe zero-knowledge : votre mot de
                passe maître ne quitte jamais votre appareil, la synchronisation des coffres est
                adressée par contenu, et la récupération est fragmentée. Aucun compte, aucun
                email requis.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href="/fr/download"
                  className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 transition-colors"
                >
                  Obtenir VaultKeepR
                </a>
                <a
                  href="/fr/gestionnaire-mots-de-passe"
                  className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/5 transition-colors"
                >
                  Comment fonctionne un gestionnaire
                </a>
                <Link
                  href="https://blog.vaultkeepr.xyz/zero-knowledge-password-manager"
                  className="rounded-xl border border-white/10 px-5 py-2.5 text-sm font-semibold text-white/70 hover:bg-white/5 transition-colors"
                >
                  Gestionnaire zero-knowledge expliqué
                </Link>
              </div>
            </div>

            <div className="mt-12 space-y-4 text-sm text-white/60">
              <h2 className="text-xl font-semibold text-white">FAQ</h2>
              <div>
                <h3 className="font-semibold text-white">Mon mot de passe est-il envoyé quelque part ?</h3>
                <p className="mt-1">
                  Non. Le calcul s'exécute en JavaScript dans votre onglet. Vous pouvez charger
                  la page, vous déconnecter, et continuer à tester.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-white">
                  Pourquoi mon mot de passe de 16 caractères est-il mal noté ?
                </h3>
                <p className="mt-1">
                  Il contient probablement un mot du dictionnaire, un motif de clavier ou une
                  année. Ce sont les premières combinaisons essayées par les outils de craquage,
                  donc l'estimation retire les bits qu'ils invalident.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-white">Quelle entropie viser ?</h3>
                <p className="mt-1">
                  80 bits et plus pour un mot de passe maître, 60 bits minimum pour tout ce qui
                  compte. Une phrase de passe de 5 mots aléatoires atteint 64 bits tout en
                  restant mémorisable.
                </p>
              </div>
            </div>
          </section>
          <LandingFooter />
        </div>
      </main>
    </>
  );
}
