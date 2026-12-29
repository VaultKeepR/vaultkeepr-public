import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import { Lock, Eye, Key, Github, Twitter, Mail, Globe } from "lucide-react";

import { LegalPageShell } from "@/components/legal/LegalPageShell";

const aboutTitle = `${APP_NAME} : à propos et philosophie de sécurité`;
const aboutDescription =
  "VaultKeepR est un gestionnaire de mots de passe décentralisé et zero-knowledge, sans email ni compte. Découvrez l'équipe et la philosophie de sécurité.";

export const metadata: Metadata = {
  title: aboutTitle,
  description: aboutDescription,
  alternates: {
    canonical: "/fr/about",
    languages: {
      "x-default": "/about",
      en: "/about",
      fr: "/fr/about"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: aboutTitle,
    description: aboutDescription,
    url: "/fr/about"
  },
  twitter: {
    card: "summary_large_image",
    title: aboutTitle,
    description: aboutDescription
  }
};

export default async function AboutFrPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${origin}/fr/about#about`,
    name: "À Propos de VaultKeepR",
    description:
      "Informations sur VaultKeepR, sa mission cryptographique, son équipe de recherche en sécurité et son architecture open-core.",
    url: `${origin}/fr/about`,
    // Reference the single Organization declared in the root layout (see
    // app/about/page.tsx: duplicate full definitions conflicted on @id).
    mainEntity: { "@type": "Organization", "@id": `${origin}/#organization` }
  };

  return (
    <LegalPageShell
      label="À propos"
      title="VaultKeepR : Sécurité Décentralisée. Zéro Compromis."
      lang="fr"
      tocLabel="Sur cette page"
      pageFooter={
        <div className="pt-8 border-t border-vk-border flex flex-wrap gap-4 text-sm text-vk-muted">
          <a href="https://docs.vaultkeepr.xyz/fr/docs" className="text-vk-accent hover:underline">
            Documentation
          </a>
          <Link href="/fr/security" className="text-vk-accent hover:underline">
            Sécurité &amp; Vault Challenge
          </Link>
          <Link href="/fr/privacy" className="text-vk-accent hover:underline">
            Politique de confidentialité
          </Link>
          <Link href="/fr/terms" className="text-vk-accent hover:underline">
            Conditions d&apos;utilisation
          </Link>
          <Link href="/fr" className="text-vk-accent hover:underline ml-auto">
            ← Accueil
          </Link>
        </div>
      }
    >
      <BreadcrumbScript
        nonce={nonce}
        items={[
          { name: "Accueil", item: "/fr" },
          { name: "À Propos", item: "/fr/about" }
        ]}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: "Pourquoi VaultKeepR ne demande-t-il pas d'adresse e-mail ?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "VaultKeepR vous authentifie avec des passkeys WebAuthn et de la cryptographie locale au lieu d'un compte. Votre identité est une clé cryptographique qui ne quitte jamais votre appareil : il n'existe aucune adresse e-mail à fuiter, revendre ou réinitialiser via un support."
                }
              },
              {
                "@type": "Question",
                name: "Comment récupérer mon coffre sans mot de passe maître ?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "La récupération utilise un partage de secret de Shamir en 3-sur-5 : le secret maître est découpé en cinq fragments chiffrés stockés à des endroits différents — votre appareil, IPFS, un gardien de confiance, un timelock on-chain et un relais chiffré. Trois fragments quelconques reconstituent le coffre ; aucun acteur, VaultKeepR inclus, n'en détient assez pour l'ouvrir seul."
                }
              },
              {
                "@type": "Question",
                name: "Quel chiffrement utilise VaultKeepR ?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "XChaCha20-Poly1305 avec dérivation de clés Argon2id (64 MiB de mémoire, 3 itérations, 4 lanes). Les clés sont dérivées et utilisées entièrement sur votre appareil ; seul du texte chiffré est jamais stocké ou synchronisé."
                }
              },
              {
                "@type": "Question",
                name: "VaultKeepR est-il open source ?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "En grande partie. Le SDK cryptographique, les contrats Solidity, les clients CLI et agents, ainsi que le code source de l'extension navigateur et des apps iOS et Android sont open source sous licence MIT. L'application web hébergée, le backend et l'API gérés, et le serveur entreprise ne sont pas publics. Les paquets npm du SDK portent une provenance de build SLSA ; les étapes de vérification sont dans SECURITY.md public, et l'attestation ne couvre pas les apps."
                }
              }
            ]
          })
        }}
      />

      <p className="lead" style={{ marginTop: 0 }}>
          Nous développons {APP_NAME} pour supprimer les points uniques de défaillance de la sécurité moderne. Concrètement : aucun coffre central à pirater, aucun mot de passe maître stocké sur un serveur, aucune inscription par e-mail imposée.
        </p>
        <p>
          En clair : vos mots de passe restent verrouillés sur votre appareil. Nous n&apos;exploitons aucune base de mots de passe utilisateurs, donc il n&apos;y a rien à nous voler.
        </p>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Pourquoi VaultKeepR ?</h2>
          <div className="prose prose-invert max-w-none text-vk-muted space-y-4">
            <p>
              Les gestionnaires de mots de passe traditionnels obligent à faire confiance à des serveurs cloud centralisés. Lorsque ces bases sont compromises, des millions de coffres chiffrés sont exposés à des attaques par force brute hors ligne.
            </p>
            <p>
              VaultKeepR remplace la confiance envers les serveurs par des garanties mathématiques : chiffrement client XChaCha20-Poly1305, dérivation de clé Argon2id durcie en mémoire, synchronisation peer-to-peer sur IPFS et récupération fragmentée Shamir Secret Sharing.
            </p>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Piliers &amp; Cryptographie</h2>
          <div className="grid sm:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl border border-vk-border bg-vk-bg-subtle">
              <div className="w-10 h-10 rounded-xl bg-vk-accent/10 text-vk-accent flex items-center justify-center mb-4">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-vk-text mb-2">100% Zero-Knowledge</h3>
              <p className="text-sm text-vk-muted leading-relaxed">
                Toutes les clés sont dérivées en mémoire locale sur l&apos;appareil. Les mots de passe en clair ne transitent jamais sur le réseau.
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-vk-border bg-vk-bg-subtle">
              <div className="w-10 h-10 rounded-xl bg-vk-accent/10 text-vk-accent flex items-center justify-center mb-4">
                <Globe className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-vk-text mb-2">Stockage Décentralisé (IPFS)</h3>
              <p className="text-sm text-vk-muted leading-relaxed">
                Les blobs chiffrés sont adressés par leur contenu sur IPFS et synchronisés avec Automerge CRDTs, sans serveur central vulnérable.
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-vk-border bg-vk-bg-subtle">
              <div className="w-10 h-10 rounded-xl bg-vk-accent/10 text-vk-accent flex items-center justify-center mb-4">
                <Eye className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-vk-text mb-2">Sans Email ni Pistage</h3>
              <p className="text-sm text-vk-muted leading-relaxed">
                Authentification par passkeys biométriques WebAuthn et Account Abstraction (ERC-4337). Zéro profilage, zéro cookie publicitaire.
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-vk-border bg-vk-bg-subtle">
              <div className="w-10 h-10 rounded-xl bg-vk-accent/10 text-vk-accent flex items-center justify-center mb-4">
                <Key className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-vk-text mb-2">Récupération Shamir</h3>
              <p className="text-sm text-vk-muted leading-relaxed">
                Vos clés de récupération sont divisées en 5 fragments chiffrés : un seuil de 3 sur 5 permet de restaurer votre accès sans porte dérobée.
              </p>
            </div>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Notre Mission</h2>
          <div className="prose prose-invert max-w-none text-vk-muted space-y-4">
            <p>
              Chaque personne gère aujourd'hui des dizaines de comptes en ligne, et la réponse de l'industrie a été de centraliser tous ces secrets derrière une connexion de plus. Nous pensons que ce modèle est cassé. Chaque coffre-fort centralisé est une cible dont la valeur grandit avec chaque utilisateur attiré, et une décennie de brèches dans le secteur confirme la même leçon : les données que nous détenons peuvent être volées ; celles que vous seul détenez ne le peuvent pas.
            </p>
            <p>
              Notre mission : faire de l'architecture zero-knowledge la norme, pas l'option premium. VaultKeepR est gratuit, publie ses clients et son SDK en open source, et ne demande ni email, ni numéro de téléphone, ni donnée personnelle d'aucune sorte. Votre identité sur le réseau est une paire de clés cryptographiques, pas un profil marketing.
            </p>
            <p>
              Nous pensons aussi qu'un outil de confidentialité doit être vérifiable, pas seulement promis. C'est pourquoi chaque primitive cryptographique vit dans des dépôts publics sous licence MIT, et pourquoi notre programme de divulgation coordonnée récompense l'examen indépendant au lieu de le décourager.
            </p>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Les Standards que Nous Suivons</h2>
          <div className="prose prose-invert max-w-none text-vk-muted space-y-4">
            <p>
              VaultKeepR n'invente pas la cryptographie. Chaque couche du produit correspond à une spécification publiée et évaluée par les pairs :
            </p>
            <ul className="space-y-2 text-sm">
              <li>
                <a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc9106.html" target="_blank" rel="noopener noreferrer">Argon2id (RFC 9106)</a>: dérivation de clé à mémoire dure, recommandation de hachage de mot de passe également citée par la <a className="text-vk-accent hover:underline" href="https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html" target="_blank" rel="noopener noreferrer">fiche OWASP sur le stockage des mots de passe</a>.
              </li>
              <li>
                <a className="text-vk-accent hover:underline" href="https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-xchacha" target="_blank" rel="noopener noreferrer">XChaCha20-Poly1305</a>: ChaCha20-Poly1305 (<a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc8439.html" target="_blank" rel="noopener noreferrer">RFC 8439</a>) avec la construction à nonce étendu adoptée par libsodium, WireGuard et Signal.
              </li>
              <li>
                <a className="text-vk-accent hover:underline" href="https://www.w3.org/TR/webauthn-2/" target="_blank" rel="noopener noreferrer">WebAuthn Level 2 (Recommandation W3C)</a>: authentification biométrique résistante au phishing, credentials liés au matériel.
              </li>
              <li>
                <a className="text-vk-accent hover:underline" href="https://eips.ethereum.org/EIPS/eip-4337" target="_blank" rel="noopener noreferrer">Account Abstraction (ERC-4337)</a>: smart accounts pour une onboarding sans clé et sans gas sur L2 Ethereum.
              </li>
              <li>
                <a className="text-vk-accent hover:underline" href="https://pages.nist.gov/800-63-3/sp800-63b.html" target="_blank" rel="noopener noreferrer">NIST SP 800-63B</a>: là où les Digital Identity Guidelines déconseillent la récupération par SMS et les questions de sécurité, VaultKeepR va plus loin : aucun chemin de récupération ne contourne vos fragments Shamir.
              </li>
            </ul>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Transparence &amp; Open Source</h2>
          <div className="prose prose-invert max-w-none text-vk-muted space-y-4">
            <p>
              Les packages de cryptographie du SDK, le protocole de synchronisation basé sur les CRDT Automerge, les contrats Solidity et le code source des clients (extension navigateur, iOS, Android, clients CLI et agents) sont publics sous licence MIT. Vous pouvez lire comment les clés sont dérivées, comment les coffres sont sérialisés et chiffrés, et ce qui, le cas échéant, quitte votre appareil. L'application web hébergée, le backend et l'API gérés, et le serveur entreprise ne le sont pas : ils vivent dans un dépôt privé et se lient au cœur public.
            </p>
            <p>
              Nous publions un changelog pour chaque version, coordonnons la divulgation de vulnérabilités via <a className="text-vk-accent hover:underline" href="/fr/security">notre page sécurité</a>, et distribuons les récompenses de sécurité via le Vault Challenge public, dont la prochaine édition est en préparation plutôt qu'active. Aucun audit de code externe indépendant n'a encore été réalisé ; les rapports de scan publiés sont générés par des outils ou en interne. La revue indépendante est bienvenue ; c'est même le seul chemin vers une confiance méritée.
            </p>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Équipe &amp; Recherche</h2>
          <div className="p-6 rounded-2xl border border-vk-border bg-vk-bg-subtle">
            <p className="text-sm text-vk-muted leading-relaxed mb-4">
              VaultKeepR est fondé et dirigé par Justin Lacroix (Fondateur &amp; CEO), construit au grand jour avec une communauté internationale de chercheurs en sécurité, d'ingénieurs systèmes distribués et de contributeurs open-source spécialisés en cryptographie appliquée, standards WebAuthn et protocoles pair-à-pair. La feuille de route est publique, les discussions sont publiques, et les clients comme le cœur cryptographique sont publics.
            </p>
            <div className="flex flex-wrap gap-4 pt-4 border-t border-vk-border">
              <a
                href="https://github.com/VaultKeepR"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-vk-text hover:text-vk-accent transition-colors"
              >
                <Github className="w-4 h-4" />
                Dépôts GitHub
              </a>
              <a
                href="https://twitter.com/vaultkeepr_xyz"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-vk-text hover:text-vk-accent transition-colors"
              >
                <Twitter className="w-4 h-4" />
                @vaultkeepr_xyz
              </a>
              <a
                href="mailto:security@vaultkeepr.xyz"
                className="inline-flex items-center gap-2 text-sm text-vk-text hover:text-vk-accent transition-colors"
              >
                <Mail className="w-4 h-4" />
                security@vaultkeepr.xyz
              </a>
            </div>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Questions Fréquentes</h2>
          <div className="space-y-6">
            <div className="border border-vk-border rounded-2xl p-6">
              <h3 className="font-bold text-vk-text mb-2">Pourquoi VaultKeepR ne demande-t-il pas d&apos;adresse e-mail ?</h3>
              <p className="text-sm text-vk-muted leading-relaxed">
                VaultKeepR vous authentifie avec des passkeys WebAuthn et de la cryptographie locale au lieu d&apos;un compte. Votre identité est une clé cryptographique qui ne quitte jamais votre appareil : il n&apos;existe aucune adresse e-mail à fuiter, revendre ou réinitialiser via un support.
              </p>
            </div>
            <div className="border border-vk-border rounded-2xl p-6">
              <h3 className="font-bold text-vk-text mb-2">Comment récupérer mon coffre sans mot de passe maître ?</h3>
              <p className="text-sm text-vk-muted leading-relaxed">
                La récupération utilise un partage de secret de Shamir en 3-sur-5 : le secret maître est découpé en cinq fragments chiffrés stockés à des endroits différents — votre appareil, IPFS, un gardien de confiance, un timelock on-chain et un relais chiffré. Trois fragments quelconques reconstituent le coffre ; aucun acteur, VaultKeepR inclus, n&apos;en détient assez pour l&apos;ouvrir seul.
              </p>
            </div>
            <div className="border border-vk-border rounded-2xl p-6">
              <h3 className="font-bold text-vk-text mb-2">Quel chiffrement utilise VaultKeepR ?</h3>
              <p className="text-sm text-vk-muted leading-relaxed">
                XChaCha20-Poly1305 avec dérivation de clés Argon2id (64 MiB de mémoire, 3 itérations, 4 lanes). Les clés sont dérivées et utilisées entièrement sur votre appareil ; seul du texte chiffré est jamais stocké ou synchronisé.
              </p>
            </div>
            <div className="border border-vk-border rounded-2xl p-6">
              <h3 className="font-bold text-vk-text mb-2">VaultKeepR est-il open source ?</h3>
              <p className="text-sm text-vk-muted leading-relaxed">
                En grande partie. Le SDK cryptographique, les contrats Solidity, les clients CLI et agents, ainsi que le code source de l'extension navigateur et des apps iOS et Android sont open source sous licence MIT. L'application web hébergée, le backend et l'API gérés, et le serveur entreprise ne sont pas publics. Les paquets npm du SDK portent une provenance de build SLSA ; les étapes de vérification sont dans SECURITY.md public, et l'attestation ne couvre pas les apps.
              </p>
            </div>
          </div>
        </section>

        </LegalPageShell>
  );
}
