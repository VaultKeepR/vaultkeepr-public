import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import { Database, RefreshCcw, EyeOff, CheckCircle2, XCircle } from "lucide-react";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { Faq } from "@/components/landing/Faq";

export const metadata: Metadata = {
  title: `Gestionnaire de mots de passe : guide complet | ${APP_NAME}`,
  description:
    "Qu'est-ce qu'un gestionnaire de mots de passe, comment fonctionne le chiffrement, architectures cloud vs auto-hébergé vs décentralisé, et comment choisir. Un guide complet basé sur les standards.",
  alternates: {
    canonical: "/fr/gestionnaire-mots-de-passe",
    languages: {
      "x-default": "/password-manager",
      en: "/password-manager",
      fr: "/fr/gestionnaire-mots-de-passe"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Gestionnaire de mots de passe : guide complet | ${APP_NAME}`,
    description:
      "Qu'est-ce qu'un gestionnaire de mots de passe, comment fonctionne le chiffrement, architectures cloud vs auto-hébergé vs décentralisé, et comment choisir.",
    url: "/fr/gestionnaire-mots-de-passe"
  },
  twitter: {
    card: "summary_large_image",
    title: `Gestionnaire de mots de passe : guide complet | ${APP_NAME}`,
    description:
      "Qu'est-ce qu'un gestionnaire de mots de passe, comment fonctionne le chiffrement, architectures cloud vs auto-hébergé vs décentralisé, et comment choisir."
  }
};

const faqItems = [
  {
    q: "Qu'est-ce qu'un gestionnaire de mots de passe, en termes simples ?",
    a: "Un gestionnaire de mots de passe est un coffre-fort chiffré qui génère, stocke et remplit vos identifiants pour que vous n'ayez qu'un seul secret maître à mémoriser. Le coffre est chiffré sur votre appareil avec une clé dérivée de votre mot de passe maître, et seul du texte chiffré quitte votre appareil."
  },
  {
    q: "Peut-on avoir un gestionnaire de mots de passe sans créer de compte ?",
    a: "Oui. VaultKeepR ne demande ni email ni compte : le coffre est dérivé sur votre appareil à partir de votre mot de passe maître et de votre Secret Key. La contrepartie : sans récupération configurée à l'avance, la perte de ces deux éléments entraîne la perte du coffre."
  },
  {
    q: "Un gestionnaire auto-hébergé est-il plus sûr ?",
    a: "Pas automatiquement. Vous gardez la main sur vos données, mais vous devenez responsable des mises à jour, des sauvegardes et de la disponibilité du serveur. Un serveur mal entretenu peut être plus exposé qu'un service géré."
  },
  {
    q: "Les gestionnaires de mots de passe sont-ils sûrs ?",
    a: "Les gestionnaires réputés sont dramatiquement plus sûrs que la réutilisation de mots de passe. La question critique est l'architecture : un gestionnaire zero-knowledge chiffre tout côté client avant stockage, si bien que même l'éditeur ne peut pas lire votre coffre. Vérifiez le standard de chiffrement (AES-256 ou XChaCha20-Poly1305), la fonction de dérivation de clé (Argon2id de préférence), et si le modèle de sécurité est documenté et auditable."
  },
  {
    q: "Que se passe-t-il si l'entreprise du gestionnaire se fait pirater ?",
    a: "Avec une conception zero-knowledge, un attaquant ne volerait que des blobs chiffrés inutiles sans votre clé maîtresse: à condition que la dérivation soit à mémoire dure (Argon2id) et que votre mot de passe maître soit fort. Avec des architectures détenant une capacité de déchiffrement ou des chemins de réinitialisation par email, la zone d'impact est plus grande. C'est LA distinction la plus importante entre les gestionnaires."
  },
  {
    q: "Qu'est-ce qu'un gestionnaire de mots de passe zero-knowledge ?",
    a: "Un gestionnaire zero-knowledge est architecturé pour que le fournisseur du service n'ait techniquement aucune capacité à lire vos données : les clés sont dérivées sur votre appareil, le chiffrement a lieu avant tout stockage, et les mécanismes de récupération sont conçus pour qu'aucune partie unique ne puisse reconstituer votre coffre. L'entreprise ne détient que du texte chiffré, jamais du texte en clair."
  },
  {
    q: "Faut-il utiliser un gestionnaire gratuit ou payant ?",
    a: "Les formules gratuites des gestionnaires réputés couvrent l'essentiel pour un seul type d'appareil. Les formules payantes ajoutent la synchronisation multi-appareils, le stockage chiffré de documents et de codes TOTP, et une récupération avancée. Décidez selon le nombre d'appareils que vous utilisez et votre besoin de sauvegarde chiffrée de documents: pas selon le prix seul."
  },
  {
    q: "Les gestionnaires de mots de passe fonctionnent-ils avec les passkeys ?",
    a: "Oui. Les gestionnaires modernes stockent et remplissent de plus en plus les passkeys WebAuthn en plus des mots de passe. Les passkeys liées au matériel de votre appareil sont résistantes au phishing par conception (recommandation W3C WebAuthn), et les deux approches sont complémentaires : le gestionnaire couvre les connexions historiques, les passkeys couvrent les services compatibles FIDO2."
  },
  {
    q: "Comment migrer depuis le stockage de mots de passe du navigateur ?",
    a: "Exportez vos mots de passe en fichier CSV depuis les paramètres de Chrome, Safari ou Edge, puis importez ce fichier dans votre nouveau gestionnaire: l'import se fait localement et le fichier doit être supprimé immédiatement après. Des guides de migration dédiés existent pour chaque gestionnaire majeur, avec des instructions pas à pas pour partir de Bitwarden, LastPass ou 1Password."
  },
  {
    q: "Quelle est la fonctionnalité la plus importante à chercher ?",
    a: "La conception du chiffrement et de la dérivation de clé, car tout le reste repose dessus. Recherchez un chiffrement côté client avec un chiffre moderne (XChaCha20-Poly1305 ou AES-256), une dérivation Argon2id selon la RFC 9106, et un modèle de récupération qui ne peut pas contourner votre secret maître: comme le partage de secret fragmenté plutôt que les réinitialisations par email."
  },
  {
    q: "Les gestionnaires de mots de passe fonctionnent-ils hors ligne ?",
    a: "Les meilleurs, oui. Un gestionnaire local-first ou décentralisé garde une copie chiffrée sur votre appareil : vous pouvez lire et remplir vos identifiants sans connexion, et les changements se synchronisent ensuite. Les gestionnaires purement cloud cessent de fonctionner quand leurs serveurs tombent: un point de défaillance unique à vérifier avant de vous engager."
  },
  {
    q: "Est-il sûr de stocker ses codes TOTP 2FA dans un gestionnaire de mots de passe ?",
    a: "Stocker des codes TOTP dans un coffre chiffré est considérablement plus sûr que les codes SMS, vulnérables au SIM swapping. Le principal arbitrage est la concentration du risque : votre coffre détient alors les deux facteurs. Atténuez-le avec un mot de passe maître fort, une authentification par passkey liée au matériel, et une conception de récupération comme le Shamir Secret Sharing qui exige plusieurs fragments."
  }
];

export default async function PasswordManagerFrPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();

  const faqJsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a }
    }))
  });

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background text-vk-text">
      <LandingHeader />

      <BreadcrumbScript
        nonce={nonce}
        items={[
          { name: "Accueil", item: "/fr" },
          { name: "Guide Gestionnaire de Mots de Passe", item: "/fr/gestionnaire-mots-de-passe" }
        ]}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: faqJsonLd }}
      />

      <article className="mx-auto max-w-3xl px-4 sm:px-6 py-12 sm:py-20">
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
          Gestionnaires de Mots de Passe : Tout Ce qu'il Faut Savoir en 2026
        </h1>
        <p className="mt-6 text-lg text-vk-muted leading-relaxed">
          Vous avez des dizaines de comptes en ligne. Réutiliser vos mots de passe transforme une seule brèche
          n'importe où en compromission partout: le credential stuffing fonctionne précisément parce que les
          humains réutilisent leurs secrets. Un gestionnaire de mots de passe corrige la cause racine en
          générant, stockant et remplissant des identifiants uniques pour chaque service. Ce guide explique
          comment ils fonctionnent sous le capot, quelles architectures existent, ce qui compte vraiment pour
          choisir, et comment migrer en un après-midi.
        </p>

        <div className="prose prose-invert max-w-none text-vk-muted space-y-4 mt-10">
          <h2 className="text-2xl font-bold text-vk-text pt-6">Qu'est-ce qu'un Gestionnaire de Mots de Passe ?</h2>
          <p>
            Un gestionnaire de mots de passe est un coffre-fort chiffré pour vos identifiants numériques. Il
            accomplit trois tâches : il <strong>génère</strong> des mots de passe à haute entropie que vous ne
            pourriez jamais mémoriser, il <strong>stocke</strong> ces identifiants dans une base chiffrée, et il{" "}
            <strong>remplit</strong> les formulaires de connexion pour que vous ne les saisissiez jamais
            manuellement. Vous vous authentifiez au coffre avec un secret maître: un mot de passe fort, une
            passkey liée au matériel, ou les deux.
          </p>
          <p>
            L'argument de sécurité est l'asymétrie. Avec la réutilisation, une seule brèche fuite un identifiant
            qui déverrouille votre email, votre banque et votre stockage cloud. Avec un gestionnaire, la même
            brèche fuite un mot de passe qui ne fonctionne nulle part ailleurs. Les Digital Identity Guidelines du
            NIST (<a className="text-vk-accent hover:underline" href="https://pages.nist.gov/800-63-3/sp800-63b.html" target="_blank" rel="noopener noreferrer">SP 800-63B</a>)
            poussent l'industrie vers exactement ce modèle : des secrets uniques, à haute entropie, générés par
            machine et vérifiés côté serveur sans règles de composition arbitraires.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Comment Fonctionnent Réellement les Gestionnaires</h2>
          <p>
            Tous les gestionnaires crédibles suivent le même squelette cryptographique, et le comprendre répond à
            90 % de ce qu'il faut pour en évaluer un :
          </p>
          <ul className="list-disc pl-6 space-y-2">
            <li>
              <strong>Dérivation de clé.</strong> Votre mot de passe maître n'est jamais stocké: il passe par une
              fonction de dérivation à mémoire dure comme <strong>Argon2id</strong> (
              <a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc9106.html" target="_blank" rel="noopener noreferrer">RFC 9106</a>)
              pour produire la clé de chiffrement. La dureté mémoire est ce qui rend les attaques par force brute
              hors ligne économiquement pénibles, et c'est le paramètre que la{" "}
              <a className="text-vk-accent hover:underline" href="https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html" target="_blank" rel="noopener noreferrer">fiche OWASP sur le stockage des mots de passe</a>{" "}
              vous dit d'ajuster.
            </li>
            <li>
              <strong>Chiffrement côté client.</strong> Le coffre est chiffré sur votre appareil: avec AES-256 ou
              la construction à nonce étendu <strong>XChaCha20-Poly1305</strong> (
              <a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc8439.html" target="_blank" rel="noopener noreferrer">RFC 8439</a> et son{" "}
              <a className="text-vk-accent hover:underline" href="https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-xchacha" target="_blank" rel="noopener noreferrer">extension XChaCha20</a>)
              avant qu'aucun octet ne soit écrit sur disque ou envoyé sur le réseau.
            </li>
            <li>
              <strong>Stockage de texte chiffré uniquement.</strong> Ce que le backend détient: buckets cloud,
              serveurs auto-hébergés ou réseau pair-à-pair: est du texte chiffré opaque. Si la conception est
              vraiment zero-knowledge, il n'existe aucune capacité de déchiffrement côté serveur à saisir, à
              pirater ou à abuser.
            </li>
            <li>
              <strong>Récupération.</strong> Le maillon faible de toutes les conceptions. Les réinitialisations
              par email, les questions de sécurité et les codes SMS sont tous des chemins de contournement qui
              contredisent la promesse zero-knowledge ; les schémas à seuil comme le Shamir Secret Sharing
              (3 fragments sur 5) gardent la récupération humainement possible sans créer de porte dérobée
              maîtresse.
            </li>
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Les Trois Architectures : Cloud, Auto-Hébergé, Décentralisé</h2>
          <div className="grid sm:grid-cols-3 gap-4 not-prose py-2">
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <Database className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Coffre cloud</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                Votre coffre chiffré est répliqué sur les serveurs de l'éditeur. Synchronisation pratique, mais
                disponibilité et confiance concentrées dans une seule entreprise: et dans ses fournisseurs de
                data centers.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <RefreshCcw className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Auto-hébergé</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                Vous gérez le serveur de synchronisation vous-même. Contrôle maximal, responsabilité totale :
                sauvegardes, disponibilité et mises à jour deviennent votre problème: et un serveur domestique
                en panne, c'est une perte de données.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <EyeOff className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Décentralisé</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                Le texte chiffré est adressé par contenu sur un réseau pair-à-pair comme IPFS. Aucun honeypot
                central n'existe, et votre coffre reste accessible même si l'éditeur disparaît.
              </p>
            </div>
          </div>
          <p>
            Les architectures cloud dominent parce que la synchronisation est facile, mais elles regroupent deux
            promesses distinctes : « nous ne pouvons pas lire votre coffre » et « nos serveurs seront toujours
            disponibles ». La première est une question de cryptographie que vous pouvez vérifier ; la seconde est
            une question commerciale que vous ne contrôlez pas. Les conceptions décentralisées les séparent: la
            persistance vient du réseau, pas de la survie d'une seule entreprise.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Le Zero-Knowledge, Expliqué Sans Maths</h2>
          <p>
            « Zero-knowledge » n'est pas du marketing quand l'architecture l'impose. Le test est simple :
            <strong> le fournisseur pourrait-il lire votre coffre s'il le voulait: ou s'il y était légalement
            contraint ?</strong> Si les clés sont dérivées uniquement sur votre appareil, si le chiffrement a lieu
            avant le stockage, et si aucun chemin de récupération ne peut reconstituer votre clé, la réponse est
            non, et les serveurs du fournisseur ne détiennent que du bruit.
          </p>
          <p>
            Les implications vont dans les deux sens. Vous obtenez une résilience aux brèches par construction.
            Mais vous obtenez aussi une vraie responsabilité : il n'existe pas de formulaire « mot de passe maître
            oublié » qui régénère secrètement votre clé, car un tel formulaire casserait toute la propriété. C'est
            pourquoi les produits zero-knowledge sérieux investissent dans des conceptions de récupération
            partage de secret fragmenté, passkeys matérielles, gardes de smart accounts on-chain: au lieu de
            boucles email.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Comment Choisir : la Checklist en 10 Points</h2>
          <ul className="list-none pl-0 space-y-2">
            {[
              "Chiffrement côté client avec un chiffre moderne (XChaCha20-Poly1305 ou AES-256-GCM).",
              "Dérivation Argon2id, avec des paramètres publiés (le coût mémoire compte autant que les itérations).",
              "Un modèle de récupération documenté qui ne peut pas contourner votre secret maître.",
              "Clients open source, ou au minimum un cœur cryptographique auditable.",
              "Support passkey/WebAuthn pour une connexion résistante au phishing.",
              "Accès hors ligne à votre coffre: vérifiez ce qui se passe quand l'éditeur est en panne.",
              "Support TOTP 2FA et surveillance des fuites, si vous voulez un seul outil pour les deux.",
              "Couverture multiplateforme : extension navigateur, applications mobiles, qualité de l'autofill.",
              "Export dans un format ouvert: vous devez pouvoir partir à tout moment.",
              "Une politique publique de divulgation de sécurité et un bug bounty."
            ].map((item) => (
              <li key={item} className="flex gap-2 items-start">
                <CheckCircle2 className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p>
            Le prix n'est volontairement pas sur la liste. Un gestionnaire gratuit qui satisfait les points de
            cryptographie et de récupération bat un gestionnaire payant qui les rate. Ce que vous payez, c'est
            typiquement la synchronisation multi-appareils, le stockage chiffré de documents et des capacités de
            coffre plus grandes.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Nos comparatifs</h2>
          <p className="text-vk-muted leading-relaxed">
            Quatre critères pèsent plus que les autres : le chiffrement se fait-il sur votre appareil, faut-il créer
            un compte, peut-on héberger soi-même, et que coûte l'ensemble. Ces pages passent les comparateurs en revue
            produit par produit, sur des points vérifiables : chiffrement, stockage, compte, licence.
          </p>
          <ul className="list-disc pl-6 space-y-1 text-vk-muted">
            <li><Link className="text-vk-accent hover:underline" href="/fr/compare/bitwarden">VaultKeepR et Bitwarden</Link></li>
            <li><Link className="text-vk-accent hover:underline" href="/fr/compare/1password">VaultKeepR et 1Password</Link></li>
            <li><Link className="text-vk-accent hover:underline" href="/fr/compare/vaultwarden">VaultKeepR et Vaultwarden</Link></li>
            <li><Link className="text-vk-accent hover:underline" href="/fr/compare">Tous les comparatifs</Link></li>
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Guides</h2>
          <ul className="list-disc pl-6 space-y-1 text-vk-muted">
            <li><Link className="text-vk-accent hover:underline" href="/blog/meilleur-gestionnaire-sans-email">Gestionnaire de mots de passe sans email ni compte</Link> : pourquoi une adresse email est un point faible, et comment migrer sans en créer.</li>
            <li><Link className="text-vk-accent hover:underline" href="/blog/gestionnaire-mots-de-passe-open-source">Gestionnaire de mots de passe open source : le vrai tableau</Link> : ce que l'open source garantit, et ce que VaultKeepR publie réellement (clients, SDK et contrats).</li>
            <li><Link className="text-vk-accent hover:underline" href="/blog/gestionnaire-auto-heberge-raspberry-pi">Gestionnaire auto-hébergé sur Raspberry Pi</Link> : installation pas à pas.</li>
            <li><Link className="text-vk-accent hover:underline" href="/blog/meilleur-gestionnaire-auto-heberge">Gestionnaires auto-hébergés comparés</Link> : ce que l'auto-hébergement demande, et ce que le stockage décentralisé change.</li>
            <li><Link className="text-vk-accent hover:underline" href="/fr/auto-heberge">Auto-hébergement</Link> : la page de référence.</li>
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Les Fonctionnalités Qui Comptent en 2026</h2>
          <p>
            <strong>Les passkeys sont le grand changement.</strong> Le standard W3C WebAuthn (
            <a className="text-vk-accent hover:underline" href="https://www.w3.org/TR/webauthn-2/" target="_blank" rel="noopener noreferrer">Level 2</a>)
            remplace les secrets partagés par des credentials à clé publique liés à l'appareil, qui ne peuvent pas
            être phishés. L'Account Abstraction (<a className="text-vk-accent hover:underline" href="https://eips.ethereum.org/EIPS/eip-4337" target="_blank" rel="noopener noreferrer">ERC-4337</a>)
            étend la même idée à l'identité on-chain : pas d'inscription email, pas de cérémonie de phrase de
            récupération, frais de gas sponsorisés par le service. Un gestionnaire qui stocke et remplit nativement
            les passkeys couvre à la fois le web historique et le web émergent.
          </p>
          <p>
            Au-delà : la détection de fuites contre les bases d'identifiants connues, la génération TOTP par
            entrée, l'accès d'urgence avec délai, et de plus en plus: la <strong>disponibilité
            décentralisée</strong>, pour que votre coffre survive même à la faillite de l'éditeur auquel vous avez
            confié le texte chiffré.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Les Mythes à Retirer</h2>
          <ul className="list-none pl-0 space-y-3">
            <li className="flex gap-2 items-start">
              <XCircle className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>« Un gestionnaire de mots de passe est un point de défaillance unique. »</strong> Votre email en est un: et réutiliser vos mots de passe fait de chaque site la même défaillance. Un coffre zero-knowledge avec KDF à mémoire dure et récupération fragmentée concentre la praticité, pas le risque catastrophique.</span>
            </li>
            <li className="flex gap-2 items-start">
              <XCircle className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>« Les navigateurs le font déjà. »</strong> Le stockage des navigateurs se synchronise via un compte lié à votre email, a historiquement eu des KDF peu robustes, et ne gère ni identités, ni TOTP, ni notes sécurisées. C'est mieux que la réutilisation ; ce n'est pas un coffre.</span>
            </li>
            <li className="flex gap-2 items-start">
              <XCircle className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>« Open source signifie automatiquement sécurisé. »</strong> L'ouverture permet la vérification ; elle ne la remplace pas. Ce qui compte : un code examinable, des protocoles publiés comme standards, et un programme de divulgation actif.</span>
            </li>
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Migrer, C'est un Après-Midi, Pas un Projet</h2>
          <p>
            Tous les gestionnaires et navigateurs grand public exportent en CSV, et tous les gestionnaires sérieux
            importent ces formats. Exportez, importez localement, vérifiez quelques entrées, supprimez le CSV. Des
            instructions pas à pas existent pour les chemins courants: voir nos{" "}
            <a className="text-vk-accent hover:underline" href="https://docs.vaultkeepr.xyz/fr/migrate">guides de migration</a> pour les
            gestionnaires comme Bitwarden, LastPass, 1Password et plus, et nos{" "}
            <Link className="text-vk-accent hover:underline" href="/fr/compare">comparatifs</Link> si vous hésitez
            encore.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Pourquoi {APP_NAME} Existe</h2>
          <p>
            {APP_NAME} repose sur un pari simple : les garanties qui comptent: le chiffrement côté client{" "}
            <strong>XChaCha20-Poly1305</strong>, la dérivation <strong>Argon2id</strong>, le stockage décentralisé{" "}
            <strong>IPFS</strong>, la récupération <strong>Shamir 3-sur-5</strong>, et l'authentification par
            passkey sans email nulle part dans le flux: devraient être la norme gratuite et open source, pas une
            option enterprise. Si cette architecture correspond à ce que vous cherchez, vous pouvez{" "}
            <Link className="text-vk-accent hover:underline" href="/fr/download">télécharger VaultKeepR</Link> et
            importer votre coffre existant en quelques minutes, ou lire comment il se compare en détail sur notre{" "}
            <Link className="text-vk-accent hover:underline" href="/fr/compare">page comparatifs</Link>.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Questions Fréquentes</h2>
        </div>

                <Faq items={faqItems.map((item) => ({ question: item.q, answer: item.a }))} linkLabel="Lien direct vers cette question" />

        <div className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted flex flex-wrap gap-4">
          <Link href="/fr/auto-heberge" className="text-vk-accent hover:underline">Auto-héberger avec votre propre node</Link>
          <Link href="/fr/compare" className="text-vk-accent hover:underline">Comparer les gestionnaires</Link>
          <a href="https://docs.vaultkeepr.xyz/fr/migrate" className="text-vk-accent hover:underline">Guides de migration</a>
          <Link href="/fr/pricing" className="text-vk-accent hover:underline">Tarifs</Link>
          <Link href="/fr/mot-de-passe-oublie" className="text-vk-accent hover:underline">Guides de récupération de compte</Link>
          <Link href="https://blog.vaultkeepr.xyz" className="text-vk-accent hover:underline">Blog</Link>
        </div>
      </article>

      <LandingFooter />
    </main>
  );
}
