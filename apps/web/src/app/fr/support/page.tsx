import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import {
  HelpCircle,
  Shield,
  Smartphone,
  Chrome,
  Globe,
  Key,
  RefreshCw,
  CreditCard
} from "lucide-react";

import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { Faq } from "@/components/landing/Faq";
import { buildFaqPageJsonLd } from "@/lib/seoFaq";
import { getSiteOrigin } from "@/lib/siteUrl";

export const metadata: Metadata = {
  title: `Centre d'Aide & Support | ${APP_NAME}`,
  description:
    "Obtenez de l'aide sur VaultKeepR : applications, extension Chrome, synchronisation IPFS et récupération de compte.",
  alternates: {
    canonical: "/fr/support",
    languages: {
      "x-default": "/support",
      en: "/support",
      fr: "/fr/support"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Centre d'Aide & Support | ${APP_NAME}`,
    description:
      "Obtenez de l'aide sur VaultKeepR : applications, extension Chrome, synchronisation IPFS et récupération de compte.",
    url: "/fr/support"
  },
  twitter: {
    card: "summary_large_image",
    title: `Centre d'Aide & Support | ${APP_NAME}`,
    description:
      "Obtenez de l'aide sur VaultKeepR : applications, extension Chrome, synchronisation IPFS et récupération de compte."
  }
};

const faqsFr = [
  {
    icon: Key,
    question: "J'ai perdu l'accès à mon compte. Puis-je récupérer mon coffre ?",
    answer:
      "Oui — si vous avez activé la Récupération Fragmentée Shamir avant l'incident. VaultKeepR divise votre clé principale en 5 fragments chiffrés distribués. Réunir 3 fragments sur 5 permet de restaurer votre coffre. Si aucun mécanisme n'a été configuré, personne ne peut récupérer votre coffre car nous ne détenons jamais vos clés."
  },
  {
    icon: RefreshCw,
    question: "Mon coffre-fort ne se synchronise pas entre mes appareils.",
    answer:
      "La synchronisation repose sur IPFS. Après avoir enregistré une modification, le CID de votre coffre est mis à jour. Sur votre second appareil, faites glisser l'écran vers le bas pour actualiser. Vérifiez que vous êtes connecté avec la même adresse de compte sur les deux appareils."
  },
  {
    icon: CreditCard,
    question: "Comment restaurer mon abonnement Premium sur un nouvel appareil ?",
    answer:
      "Sur iOS : Paramètres > Premium > Restaurer les achats. Sur le web ou l'extension : saisissez simplement votre clé de licence dans Paramètres > Premium > Activer une licence. Votre clé vous a été envoyée par email lors de votre commande."
  },
  {
    icon: Smartphone,
    question: "Le remplissage automatique ne fonctionne pas sur iOS.",
    answer:
      "Accédez aux Réglages de votre iPhone > Mots de passe > Remplissage automatique et vérifiez que VaultKeepR est bien coché. Ouvrez Safari : Face ID déverrouillera automatiquement vos identifiants."
  },
  {
    icon: Chrome,
    question: "L'extension Chrome ne remplit pas les champs d'un site.",
    answer:
      "Certains formulaires complexes (iframes) masquent leurs champs. Cliquez sur l'icône VaultKeepR dans la barre d'outils de votre navigateur et utilisez l'option de remplissage manuel ou copiez le mot de passe en un clic."
  },
  {
    icon: Shield,
    question: "J'ai découvert une vulnérabilité de sécurité.",
    answer:
      "Signalez-la via notre processus de divulgation coordonnée à security@vaultkeepr.xyz, sans publication publique avant que nous ayons pu corriger. Il n'y a pas de prime permanente pour les signalements par e-mail : les récompenses de sécurité passent par le Vault Challenge public, dont la prochaine édition est en préparation. La page Sécurité détaille le périmètre et les règles."
  }
];

export default async function SupportFrPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Source unique : la même liste que les <details> rendus, aucune traduction
  // intermédiaire, donc aucun écart possible entre le DOM et le JSON-LD.
  const faqJsonLd = buildFaqPageJsonLd(
    faqsFr.map(({ question, answer }) => ({ question, answer })),
    { url: `${getSiteOrigin()}/fr/support`, inLanguage: "fr-FR" }
  );

  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
    <LegalPageShell
      label="Support"
      title="Support & Assistance"
      lang="fr"
      withToc={false}
      pageFooter={
        <p className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted">
          <Link href="/fr/privacy" className="text-vk-accent hover:underline mr-4">
            Politique de confidentialité
          </Link>
          <Link href="/fr/terms" className="text-vk-accent hover:underline mr-4">
            Conditions d&apos;utilisation
          </Link>
          <Link href="/fr/security" className="text-vk-accent hover:underline mr-4">
            Sécurité &amp; Vault Challenge
          </Link>
          <Link href="/fr" className="text-vk-accent hover:underline">
            ← Accueil
          </Link>
        </p>
      }
    >
        <p className="lead" style={{ marginTop: 0 }}>
          Trouvez des réponses à vos questions ou contactez directement nos équipes.
        </p>

        <div className="vk-cards" data-stagger style={{ marginTop: 28 }}>
          <a className="vk-card vk-reveal" href="mailto:support@vaultkeepr.xyz">
            <span className="k">Support par Email</span>
            <h3>support@vaultkeepr.xyz</h3>
            <p>Réponse sous 48 heures ouvrées.</p>
          </a>

          <a
            className="vk-card vk-reveal"
            href="https://github.com/VaultKeepR/vaultkeepr-public/issues"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="k">Tickets GitHub</span>
            <h3>vaultkeepr-public</h3>
            <p>Rapports de bugs et demandes d&apos;évolutions.</p>
          </a>
        </div>

        <div className="mt-14">
          <div className="flex items-center gap-2 mb-6">
            <HelpCircle className="h-5 w-5 text-vk-accent" />
            <h2 className="text-lg font-semibold text-vk-text">
              Questions Fréquentes
            </h2>
          </div>

          <Faq items={faqsFr.map(({ question, answer }) => ({ question, answer }))}
            linkLabel="Lien direct vers cette question" />
        </div>

        <div className="mt-14">
          <h2 className="text-lg font-semibold text-vk-text mb-4">
            Documentation par plateforme
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { icon: Smartphone, label: "Application iOS", href: "https://docs.vaultkeepr.xyz/fr/docs" },
              { icon: Chrome, label: "Extension Chrome", href: "https://docs.vaultkeepr.xyz/fr/docs" },
              { icon: Globe, label: "Application Web", href: "https://docs.vaultkeepr.xyz/fr/docs" }
            ].map(({ icon: Icon, label, href }) => (
              <Link
                key={label}
                href={href}
                className="flex items-center gap-3 p-4 rounded-xl border border-vk-border bg-vk-bg-subtle hover:border-vk-accent/50 hover:bg-vk-bg-subtle/80 transition-colors group"
              >
                <Icon className="h-4 w-4 text-vk-muted group-hover:text-vk-accent transition-colors" />
                <span className="text-sm font-medium text-vk-text group-hover:text-vk-accent transition-colors">
                  {label}
                </span>
              </Link>
            ))}
          </div>
        <p className="mt-6 text-sm text-vk-muted">
          Bloqué hors du compte d&apos;un autre service ?{" "}
          <Link href="/fr/mot-de-passe-oublie" className="text-vk-accent hover:underline">Consultez nos guides de récupération de compte</Link>.
        </p>
        </div>
    </LegalPageShell>
    </>
  );
}
