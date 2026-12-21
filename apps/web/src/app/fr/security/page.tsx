import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { BreadcrumbScript } from "@/lib/schema";
import { LegalLanguageSwitch } from "@/components/legal/LegalLanguageSwitch";
import { getPublicSecurityEmail } from "@/lib/securityContact";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Sécurité & Signalement de Vulnérabilités",
  description:
    "Programme de divulgation responsable, récompenses du Vault Challenge et architecture cryptographique de VaultKeepR.",
  alternates: { canonical: "/fr/security", languages: { "x-default": "/security", en: "/security", fr: "/fr/security" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Sécurité & Signalement de Vulnérabilités | ${APP_NAME}`,
    description:
      "Programme de divulgation responsable, récompenses du Vault Challenge et architecture cryptographique de VaultKeepR.",
    url: "/fr/security"
  },
  twitter: {
    card: "summary_large_image",
    title: `Sécurité & Signalement de Vulnérabilités | ${APP_NAME}`,
    description:
      "Programme de divulgation responsable, récompenses du Vault Challenge et architecture cryptographique de VaultKeepR."
  }
};

export default async function SecurityFrPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const securityEmail = getPublicSecurityEmail();

  return (
    <LegalPageShell
      label="Sécurité"
      title="Sécurité"
      lang="fr"
      updated="Dernière mise à jour : août 2026"
      tocLabel="Sur cette page"
      headExtra={
        <div className="flex items-center gap-4">
          <LegalLanguageSwitch enPath="/security" frPath="/fr/security" current="fr" />
          <Link href="/fr" className="text-sm" style={{ color: "var(--vk-text-muted)" }}>
            Accueil
          </Link>
        </div>
      }
      pageFooter={
        <p className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted">
          <Link href="/fr/privacy" className="text-vk-accent hover:underline mr-4">
            Politique de confidentialité
          </Link>
          <Link href="/fr/terms" className="text-vk-accent hover:underline mr-4">
            Conditions d&apos;utilisation
          </Link>
          <a href="https://docs.vaultkeepr.xyz/fr/docs" className="text-vk-accent hover:underline mr-4">
            Documentation
          </a>
          <Link href="/fr" className="text-vk-accent hover:underline">
            ← Accueil
          </Link>
        </p>
      }
    >
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Accueil", item: "/fr" },
        { name: "Sécurité", item: "/fr/security" }]
        } />
          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Signaler une vulnérabilité</h2>
            <p>
              Merci de <strong>ne pas</strong> ouvrir un ticket public pour une vulnérabilité non divulguée. Les signalements
              de bonne foi sont pris au sérieux.
            </p>
            {securityEmail ? (
              <p>
                Contact :{" "}
                <a href={`mailto:${securityEmail}?subject=${encodeURIComponent(`Rapport sécurité | ${APP_NAME}`)}`}>
                  {securityEmail}
                </a>
                .
              </p>
            ) : (
              <p>
                Utilisez les canaux indiqués dans notre{" "}
                <Link href="/fr/privacy" className="text-vk-accent hover:underline">
                  politique de confidentialité
                </Link>{" "}
                (section Contact) ou l&apos;exploitant du site pour cette instance.
              </p>
            )}
            <p>
              Pour chiffrer votre rapport, utilisez notre clé PGP publique pour{" "}
              <code>{securityEmail ?? "security@vaultkeepr.xyz"}</code>{" "}
              (empreinte <code className="break-all">C3B9 0A94 7B7E F1BF BEF5 6BD9 E4A2 D06E 0A66 29B7</code>) :{" "}
              <a href="/security.asc" className="text-vk-accent hover:underline" download>télécharger la clé</a>{" "}
              ou <code>https://vaultkeepr.xyz/security.asc</code>.
            </p>
            <p>
              Indiquez la surface concernée (web, extension, API, cryptographie), une description courte et des étapes de
              reproduction si possible. Pour le dépôt open source, voir aussi <code>SECURITY.md</code> à la racine du
              projet.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Périmètre</h2>
            <p>Exemples de sujets pertinents :</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Chiffrement du coffre, dérivation de clé ou sérialisation dans le code client et les bibliothèques partagées.</li>
              <li>Signature de compte, délégations ou abus des API de sync / vault-CID.</li>
              <li>Isolation de l&apos;extension, scripts de contenu ou frontières de messagerie.</li>
              <li>Traitement serveur du chiffré, des signatures ou des métadonnées pouvant affaiblir la sécurité.</li>
              <li>Contrats intelligents régissant les accès et la récupération fragmentée.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Délais &amp; récompenses</h2>
            <p>
              Nous accusons réception des signalements valides sous 48 heures. Il n'existe pas de
              prime permanente pour les signalements envoyés par e-mail : les récompenses de
              sécurité sont distribuées via le Vault Challenge public. La première édition est
              terminée ; la suivante est en préparation, avec une cagnotte qui grossit pendant
              toute la durée du challenge. Suivez nos canaux publics pour l'annonce du
              lancement. Les signalements confirmés sont crédités dans le changelog public, par
              nom ou pseudo, avec votre accord.
            </p>
            <p className="mt-2">
              État des audits, dit clairement : aucun audit de code externe indépendant n'a encore
              été réalisé. Les rapports de scan publiés dans le dépôt public sont générés par des
              outils ou produits en interne ; un audit externe, s'il est commandé, y sera publié
              avec l'accord de l'auditeur.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Architecture de sécurité en bref</h2>
            <p>
              VaultKeepR applique un modèle strictement zero-knowledge : le chiffrement du coffre est réalisé côté client avec <strong>XChaCha20-Poly1305</strong> (construction à nonce étendu de 192 bits, dérivée de <a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc8439.html" target="_blank" rel="noopener noreferrer">ChaCha20-Poly1305, RFC 8439</a>) et la clé maîtresse est dérivée localement via <strong>Argon2id</strong> (<a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc9106.html" target="_blank" rel="noopener noreferrer">RFC 9106</a>), une fonction de dérivation à mémoire dure qui rend les attaques par force brute sur GPU et ASIC beaucoup plus coûteuses.
            </p>
            <p>
              Le coffre chiffré est stocké de manière décentralisée sur IPFS (adressage par contenu, aucun serveur central à compromettre) et synchronisé via des CRDT Automerge. L'authentification repose sur les <strong>passkeys WebAuthn</strong> (recommandation W3C, credentials liés au matériel et résistants au phishing) et l'Account Abstraction <a className="text-vk-accent hover:underline" href="https://eips.ethereum.org/EIPS/eip-4337" target="_blank" rel="noopener noreferrer">ERC-4337</a>. La récupération utilise un partage de secret de <strong>Shamir 3-sur-5</strong> : aucun opérateur — ni nous, ni un tiers — ne peut reconstituer votre coffre seul.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Protection des données : RGPD &amp; minimisation</h2>
            <p>
              Le <a className="text-vk-accent hover:underline" href="https://www.cnil.fr/fr/reglement-europeen-protection-donnees" target="_blank" rel="noopener noreferrer">RGPD</a> cite le chiffrement parmi les mesures techniques appropriées pour garantir la confidentialité des données (article 32). VaultKeepR va au-delà : par conception, nous ne collectons ni email, ni numéro de téléphone, ni donnée personnelle exploitable. Le principe de <strong>minimisation des données</strong> (article 5.1.c) est respecté à la source — les données personnelles n'existent pas côté serveur, seules des données chiffrées que nous ne pouvons pas déchiffrer transitent.
            </p>
            <p>
              Conséquence pratique : en cas de compromission de nos infrastructures, un attaquant n'obtiendrait que des blobs chiffrés indéchiffrables sans votre clé maîtresse — et aucune base d'identités à réutiliser.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Bonnes pratiques ANSSI &amp; authentification forte</h2>
            <p>
              Nos choix s'alignent avec les <a className="text-vk-accent hover:underline" href="https://www.cybermalveillance.gouv.fr/" target="_blank" rel="noopener noreferrer">recommandations de l'ANSSI et de Cybermalveillance</a> en matière d'authentification : authentification forte sans SMS (canal réputé interceptable et vulnérable au SIM swapping), secrets à haute entropie protégés par un KDF à mémoire dure, et absence de questions de sécurité ou de canaux de réinitialisation contournables.
            </p>
            <p>
              L'authentification par identifiant de compte cryptographique s'inscrit dans la dynamique européenne d'identité numérique (cadre <a className="text-vk-accent hover:underline" href="https://digital-strategy.ec.europa.eu/fr/policies/eidas" target="_blank" rel="noopener noreferrer">eIDAS</a>) : vos clés restent sous votre contrôle exclusif, conformément au principe de souveraineté de l'utilisateur. VaultKeepR ne revendique aucune certification : nous misons sur la transparence — code open-source auditable, protocoles publiés et programme de divulgation coordonnée.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Récupération sans faille humaine</h2>
            <p>
              Les recovery questions, les codes SMS et les liens de réinitialisation par email sont les vecteurs de compromission les plus exploités en pratique. VaultKeepR les élimine par construction : la récupération repose exclusivement sur vos fragments Shamir chiffrés (appareils de confiance, contacts de confiance, smart contract). Perdre un fragment n'est pas un incident de sécurité ; en réunir trois reconstitue votre accès — et rien d'autre ne peut le faire.
            </p>
          </section>
    </LegalPageShell>
  );
}
