import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { BreadcrumbScript } from "@/lib/schema";
import { Database, Server, FileDown, CheckCircle2, XCircle } from "lucide-react";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { Faq } from "@/components/landing/Faq";
import { NodeInstallBlock } from "@/components/selfhost/NodeInstallBlock";

// Cible SEO : gestionnaire de mots de passe auto hébergé — volume FR, KD faible (DataForSEO 11/11/2026)

export const metadata: Metadata = {
  title: `Gestionnaire de mots de passe auto-hébergé | ${APP_NAME}`,
  description:
    "Gestionnaire de mots de passe auto hébergé : sync managée chiffrée, votre propre node IPFS, ou export .vkvault chiffré. Sans serveur à opérer.",
  alternates: {
    canonical: "/fr/auto-heberge",
    languages: {
      "x-default": "/self-hosted",
      en: "/self-hosted",
      fr: "/fr/auto-heberge"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Gestionnaire de mots de passe auto-hébergé | ${APP_NAME}`,
    description:
      "Gestionnaire de mots de passe auto hébergé : sync managée chiffrée, votre propre node IPFS, ou export .vkvault chiffré. Sans serveur à opérer.",
    url: "/fr/auto-heberge"
  },
  twitter: {
    card: "summary_large_image",
    title: `Gestionnaire de mots de passe auto-hébergé | ${APP_NAME}`,
    description:
      "Gestionnaire de mots de passe auto hébergé : sync managée chiffrée, votre propre node IPFS, ou export .vkvault chiffré. Sans serveur à opérer."
  }
};

const faqItems = [
  {
    q: "Quel gestionnaire de mots de passe auto hébergé est le plus sécurisé ?",
    a: "Le plus sécurisé est celui dont le chiffrement ne dépend pas de l'emplacement du stockage. VaultKeepR chiffre le coffre côté client avec XChaCha20-Poly1305 et dérive les clés avec Argon2id (coût temps 3, mémoire 64 Mio, parallélisme 4). Auto-héberger change qui stocke le texte chiffré, jamais qui peut le lire : la couche de stockage ne voit que des blobs chiffrés."
  },
  {
    q: "Comment savoir où sont stockés tous mes mots de passe ?",
    a: "Vérifiez trois endroits : la synchronisation de votre navigateur (Chrome, Edge et Safari gardent chacun un stockage de mots de passe), tout gestionnaire autonome que vous avez utilisé, et le trousseau de votre système d'exploitation. Exportez chacun en CSV, importez-les dans votre nouveau coffre, puis supprimez les fichiers CSV."
  },
  {
    q: "Peut-on utiliser un gestionnaire autonome sans aucun serveur ?",
    a: "Oui, de deux façons. Un node personnel fait tourner le stockage sur votre propre machine et sert le coffre via IPFS, et un export .vkvault chiffré se déplace entièrement à la main, sans aucune infrastructure. La sync managée existe aussi, mais elle passe par un stockage cloud chiffré que le service ne peut pas lire."
  },
  {
    q: "Quelle est la différence avec Vaultwarden ?",
    a: "Vaultwarden réimplémente le serveur Bitwarden pour l'auto-héberger, mais vous opérez toujours un serveur : conteneur Docker, certificats TLS, sauvegardes et mises à jour. VaultKeepR n'a pas de serveur équivalent à opérer. La sync passe par un stockage chiffré managé ou par votre propre node IPFS, et le fichier de coffre reste portable."
  },
  {
    q: "Perds-je mes mots de passe si mon node tombe ?",
    a: "Non. Chaque appareil garde une copie locale chiffrée du coffre : lire et remplir les identifiants continue sans connexion, et les changements se synchronisent au retour du node. Vous pouvez aussi publier le coffre sur votre node et le résoudre depuis un autre appareil via une gateway IPFS publique en cas de besoin."
  },
  {
    q: "L'option auto-hébergée est-elle gratuite ?",
    a: "Oui. Le logiciel du node est open source (github.com/VaultKeepR/vaultkeepr-node) et gratuit à faire tourner sur votre matériel. L'export et l'import de fichiers .vkvault sont gratuits aussi. Les formules payantes ne concernent que le service de sync managé, et le chiffrement est identique dans tous les modes."
  }
];

export default async function AutoHebergeFrPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;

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
          { name: "Gestionnaire de mots de passe auto-hébergé", item: "/fr/auto-heberge" }
        ]}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: faqJsonLd }}
      />

      <article className="mx-auto max-w-3xl px-4 sm:px-6 py-12 sm:py-20">
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
          Gestionnaire de Mots de Passe Auto-Hébergé : Faites Tourner Votre Propre Node
        </h1>
        <p className="mt-6 text-lg text-vk-muted leading-relaxed">
          Auto-héberger un gestionnaire de mots de passe, traditionnellement, veut dire faire
          tourner un serveur de synchronisation chez soi et hériter de toute sa charge de travail.
          {APP_NAME} aborde le problème autrement. Le coffre est chiffré sur votre appareil, donc
          la seule question que l'auto-hébergement tranche est : où vit le texte chiffré. Cette
          page détaille les trois modes, ce que chacun coûte en exploitation, et comment ils se
          comparent à la voie Vaultwarden.
        </p>

        <div className="prose prose-invert max-w-none text-vk-muted space-y-4 mt-10">
          <h2 className="text-2xl font-bold text-vk-text pt-6">Ce que l'auto-hébergement signifie ici</h2>
          <p>
            Le chiffrement a lieu avant tout stockage. Votre secret maître passe par{" "}
            <strong>Argon2id</strong> (coût temps 3, mémoire 64 Mio, parallélisme 4) sur votre
            appareil, et le coffre est scellé avec <strong>XChaCha20-Poly1305</strong>. Aucun mode,
            managé ou auto-hébergé, ne donne à une couche de stockage la capacité de lire vos
            entrées. Auto-héberger change seulement qui détient le blob chiffré et qui le maintient
            disponible.
          </p>
          <p>
            Ce recadrage compte : l'argument classique de l'auto-hébergement échange la vie privée
            contre une charge opérationnelle. Ici la vie privée ne dépend pas de cet échange. Vous
            choisissez le mode selon vos préférences de praticité et de disponibilité, pas selon la
            confiance.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Mode 1 : sync managée, stockage chiffré</h2>
          <p>
            Le mode par défaut garde une copie chiffrée managée de votre coffre dans le cloud, et un
            pointeur managé sur <code>/api/vault-cid</code> indique à vos appareils où trouver la
            dernière version. Soyons précis sur ce que ça veut dire : le service existe, et il ne
            peut pas lire le coffre. Il stocke du texte chiffré et une adresse de contenu, rien
            d'autre.
          </p>
          <p>
            Zéro configuration, une synchronisation multi-appareils dès le premier lancement, et le
            même chiffrement que dans tous les modes. La contrepartie est la disponibilité : si le
            stockage managé est injoignable, les appareils se rabattent sur leur copie locale chiffrée
            en attendant son retour.
          </p>
          <ul className="list-none pl-0 space-y-2">
            {[
              "Aucun réglage : la sync fonctionne au premier lancement.",
              "Le stockage et le pointeur sont managés, les clés de chiffrement ne le sont pas.",
              "Chaque appareil garde une copie locale chiffrée pour la lecture hors ligne."
            ].map((item) => (
              <li key={item} className="flex gap-2 items-start">
                <CheckCircle2 className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Mode 2 : votre propre node</h2>
          <div className="not-prose py-2">
            <NodeInstallBlock lang="fr" />
          </div>
          <p>
            Pour une maîtrise totale, vous faites tourner{" "}
            <a className="text-vk-accent hover:underline" href="https://github.com/VaultKeepR/vaultkeepr-node" target="_blank" rel="noopener noreferrer">vaultkeepr-node</a>{" "}
            (v0.1.0), un node IPFS open source publié sur les releases GitHub avec des checksums
            sha512 pour chaque build. Vous auto-hébergez à la fois le stockage et le pointeur : le
            node épingle votre coffre chiffré et annonce son nom IPNS.
          </p>
          <p>
            La configuration tient dans un seul fichier <code>vaultkeepr-node.json</code> :
          </p>
          <ul className="list-disc pl-6 space-y-2">
            <li><code>rpcUrl</code> : l'endpoint RPC exposé par le node. Liez-le à votre réseau local et synchronisez depuis n'importe quel appareil chez vous.</li>
            <li><code>token</code> : le jeton RPC. Il est obligatoire, le node refuse tout appel RPC non authentifié.</li>
            <li><code>gatewayUrl</code> : une gateway IPFS publique utilisée en repli quand les pairs directs sont injoignables.</li>
          </ul>
          <p>
            La synchronisation multi-appareils fonctionne en pair-à-pair : publiez le coffre depuis
            un appareil vers votre node, résolvez-le depuis un autre par son nom IPNS, et utilisez la
            gateway publique comme chemin de repli. Vous gérez les bases d'un processus qui tourne
            longtemps, mais il n'y a pas de serveur de base de données, pas de certificat TLS, pas de
            surface multi-utilisateurs à corriger : le node parle IPFS et stocke des blobs chiffrés.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Mode 3 : export chiffré, sans infrastructure</h2>
          <p>
            L'option la plus autonome saute l'infrastructure. Exportez votre coffre en fichier{" "}
            <code>.vkvault</code>, une archive chiffrée scellée avec les mêmes paramètres
            XChaCha20-Poly1305, et déplacez-la vous-même : clé USB, cloud personnel, disque de
            sauvegarde. Importez-la sur n'importe quel appareil avec votre secret maître et le coffre
            est intact.
          </p>
          <p>
            C'est aussi votre chemin de sortie. Le format est documenté, donc aucun mode ne retient
            vos données en otage, et les exports servent de sauvegardes hors ligne que vous contrôlez
            de bout en bout.
          </p>

          <div className="grid sm:grid-cols-3 gap-4 not-prose py-2">
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <Database className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Sync managée</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                Stockage cloud chiffré plus un pointeur managé. Rien à opérer, rien à sauvegarder.
                Le service ne peut pas lire le coffre.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <Server className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Votre node</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                vaultkeepr-node épingle le texte chiffré et l'annonce en IPNS. Sync en réseau local,
                jeton RPC obligatoire, gateway publique en repli.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <FileDown className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Export chiffré</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                Un fichier .vkvault déplacé à la main. Pas d'infrastructure, pas de compte, juste
                une archive chiffrée et votre secret maître.
              </p>
            </div>
          </div>

          <h2 className="text-2xl font-bold text-vk-text pt-6">La comparaison Vaultwarden, honnêtement</h2>
          <p>
            Vaultwarden est une réimplémentation légère et compétente du serveur Bitwarden, et le
            faire tourner est une vraie option. Mais regardez la fiche de poste. Vous vous engagez
            sur un conteneur Docker, une base de données sur stockage persistant, des certificats
            TLS devant, des sauvegardes de cette base, et des montées de version quand elles
            arrivent. C'est un serveur au sens complet, parce que l'architecture Bitwarden en
            exige un.
          </p>
          <ul className="list-none pl-0 space-y-3">
            <li className="flex gap-2 items-start">
              <XCircle className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>Vaultwarden :</strong> le serveur de sync est le produit. Disponibilité, sauvegardes et mises à jour sont à votre charge.</span>
            </li>
            <li className="flex gap-2 items-start">
              <CheckCircle2 className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>{APP_NAME} :</strong> le coffre est un fichier chiffré. La sync managée ne demande aucun réglage, le node est un binaire unique avec un jeton, et l'export ne demande rien du tout.</span>
            </li>
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Quel mode choisir</h2>
          <p>
            Commencez par la sync managée : c'est le défaut parce qu'elle convient à la plupart des
            gens et que le service ne peut pas lire le coffre. Passez à votre propre node quand vous
            voulez le texte chiffré sur du matériel que vous contrôlez, ou une sync qui fonctionne
            sans dépendre d'un fournisseur. Gardez les exports <code>.vkvault</code> comme habitude
            de sauvegarde quel que soit le mode : un fichier restaurable partout est l'assurance la
            moins chère qui soit.
          </p>
          <p>
            Les instructions pas à pas du node sont dans le{" "}
            <a className="text-vk-accent hover:underline" href="https://docs.vaultkeepr.xyz/fr/guides/self-hosting" target="_blank" rel="noopener noreferrer">guide d'auto-hébergement</a>{" "}
            du site de documentation, et le code est sur{" "}
            <a className="text-vk-accent hover:underline" href="https://github.com/VaultKeepR/vaultkeepr-node" target="_blank" rel="noopener noreferrer">github.com/VaultKeepR/vaultkeepr-node</a>.
            Vous pouvez{" "}
            <Link className="text-vk-accent hover:underline" href="/fr/download">télécharger VaultKeepR</Link> et
            essayer n'importe quel mode sans engagement, ou lire d'abord les{" "}
            <Link className="text-vk-accent hover:underline" href="/fr/compare">comparatifs</Link>.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Questions Fréquentes</h2>
        </div>

                <Faq items={faqItems.map((item) => ({ question: item.q, answer: item.a }))} linkLabel="Lien direct vers cette question" />

        <div className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted flex flex-wrap gap-4">
          <Link href="/fr/gestionnaire-mots-de-passe" className="text-vk-accent hover:underline">Guide gestionnaire de mots de passe</Link>
          <a href="https://docs.vaultkeepr.xyz/fr/guides/self-hosting" className="text-vk-accent hover:underline">Guide d&apos;auto-hébergement</a>
          <Link href="/fr/compare" className="text-vk-accent hover:underline">Comparatifs</Link>
          <Link href="/fr/pricing" className="text-vk-accent hover:underline">Tarifs</Link>
          <Link href="https://blog.vaultkeepr.xyz" className="text-vk-accent hover:underline">Blog</Link>
        </div>
      </article>

      <LandingFooter />
    </main>
  );
}