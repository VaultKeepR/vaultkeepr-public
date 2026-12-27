import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  description:
    "Découvrez comment VaultKeepR protège vos données : chiffrement côté client, stockage IPFS décentralisé, sans traceurs publicitaires.",
  alternates: { canonical: "/fr/privacy", languages: { "x-default": "/privacy", en: "/privacy", fr: "/fr/privacy" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Politique de confidentialité | ${APP_NAME}`,
    description:
      "Découvrez comment VaultKeepR protège vos données : chiffrement côté client, stockage IPFS décentralisé, sans traceurs publicitaires.",
    url: "/fr/privacy"
  },
  twitter: {
    card: "summary_large_image",
    title: `Politique de confidentialité | ${APP_NAME}`,
    description:
      "Découvrez comment VaultKeepR protège vos données : chiffrement côté client, stockage IPFS décentralisé, sans traceurs publicitaires."
  }
};

export default function PrivacyFrPage() {
  return (
    <LegalPageShell
      label="Légal"
      title="Politique de confidentialité"
      lang="fr"
      updated="Dernière mise à jour : décembre 2026"
      tocLabel="Sur cette page"
      pageFooter={
        <p className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted">
          <Link href="/fr/terms" className="text-vk-accent hover:underline mr-4">
            Conditions d&apos;utilisation
          </Link>
          <a href="https://docs.vaultkeepr.xyz/fr/docs" className="text-vk-accent hover:underline mr-4">
            Documentation
          </a>
          <Link href="/fr/security" className="text-vk-accent hover:underline mr-4">
            Sécurité
          </Link>
          <Link href="/fr" className="text-vk-accent hover:underline">
            ← Accueil
          </Link>
        </p>
      }
    >
          <section>
            <h2 id="vue-densemble" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">1. Vue d&apos;ensemble</h2>
            <p>
              {APP_NAME} est un gestionnaire de mots de passe zero-knowledge. Tout le chiffrement et le déchiffrement
              s&apos;effectuent sur votre appareil. Le Service est conçu pour collecter le moins de données possible.
              Cette politique décrit les données traitées lorsque vous utilisez certaines fonctionnalités.
            </p>
          </section>

          <section>
            <h2 id="donnees-auxquelles-nous-navons-jamais-acces" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">2. Données auxquelles nous n&apos;avons jamais accès</h2>
            <p>Par conception, les données suivantes ne quittent jamais votre appareil et nous ne pouvons ni y accéder ni les récupérer :</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Votre mot de passe maître.</li>
              <li>Les clés privées de votre compte ou la graine stockée sur une puce NFC. Aucun signataire externe n&apos;est connecté : l&apos;adresse utilisée par votre coffre est dérivée sur votre appareil, comme décrit à la section 3.</li>
              <li>Les données de passkey gérées localement.</li>
              <li>Le contenu en clair de votre coffre (mots de passe, identifiants, documents sécurisés, notes, secrets TOTP, identités, cartes).</li>
              <li>Les sites que vous visitez et les identifiants que vous remplissez automatiquement (l&apos;extension traite tout à 100 % en local).</li>
              <li>Votre historique de navigation ou le contenu des pages.</li>
            </ul>
          </section>

          <section>
            <h2 id="donnees-traitees-uniquement-si-vous-utilisez-certaines-fonctionnalites" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">3. Données traitées (uniquement si vous utilisez certaines fonctionnalités)</h2>
            <p>
              Nous n&apos;utilisons ni cookie publicitaire ni traceur tiers. Les pages vues sont comptées de façon
              anonyme et agrégée avec Umami, auto-hébergé sur nos propres serveurs ; aucun cookie identifiant n&apos;est
              posé et aucun profilage inter-sites n&apos;est réalisé. Les seules données personnelles traitées sont
              celles envoyées à notre serveur lorsque vous utilisez l&apos;une des fonctionnalités suivantes. Deux
              d&apos;entre elles fonctionnent aussi sans clic : la synchronisation du coffre, à l&apos;enregistrement, et
              la vérification en arrière-plan de l&apos;extension, toutes les 5 minutes par défaut lorsque le coffre est
              déverrouillé :
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-2">
              <li>
                <strong>Identité du compte (adresse de compte) :</strong> VaultKeepR ne se connecte à aucun
                signataire externe et n&apos;utilise aucune session de connexion tierce ni fenêtre d&apos;extension de navigateur. L&apos;adresse
                de votre compte est calculée sur votre appareil à partir de votre secret de déverrouillage (votre mot de
                passe maître seul, ou votre mot de passe maître combiné à une clé de compte de 32 octets, étiré avec
                Argon2id). Le même secret donne toujours la même adresse, et personne ne peut la calculer sans ce secret.
                Elle sert d&apos;identifiant de compte et de clé de recherche de votre pointeur de coffre chiffré ; elle
                n&apos;est jamais reliée à votre nom ni à votre adresse e-mail.
              </li>
              <li>
                <strong>Synchronisation du coffre (IPFS) :</strong> si vous activez la synchronisation, nous stockons
                l&apos;association entre votre adresse publique de compte et le dernier identifiant de contenu
                IPFS (CID), avec un horodatage. Le coffre lui-même est chiffré et stocké sur IPFS : nous ne conservons
                que le pointeur, jamais les données.
              </li>
              <li>
                <strong>Signatures du compte :</strong> lorsque vous lisez ou mettez à jour le pointeur de votre coffre,
                ou effectuez une autre action authentifiée, votre appareil signe un court message avec cette adresse et
                nous vérifions la signature pour confirmer qu&apos;elle vous appartient. Les signatures sont contrôlées
                puis écartées : elles ne sont pas conservées sur notre serveur. Dans l&apos;extension de navigateur, une
                de ces signatures est conservée sur votre propre appareil pendant une durée limitée (24 heures par
                défaut, choisissable jusqu&apos;à 30 jours) pour que la synchronisation en arrière-plan lise votre pointeur
                sans vous redemander de déverrouiller ; elle expire automatiquement.
              </li>
              <li>
                <strong>Smart Account (ERC-4337) :</strong> les opérations on-chain que vous lancez depuis votre
                Smart Account ERC-4337 (activation, renouvellement ou révocation de l&apos;héritage numérique) sont
                diffusées via des relais bundler tiers, avec notre proxy en amont, sur le réseau Base. Les adresses
                publiques et les données d&apos;appel des transactions sont visibles publiquement sur la blockchain
                Base, par nature décentralisée. Aucune donnée personnelle en clair n&apos;est stockée on-chain.
              </li>
              <li>
                <strong>Héritage numérique :</strong> si vous configurez le transfert, nous conservons l&apos;état du
                minuteur d&apos;inactivité, le délai de grâce et les désignations de bénéficiaires (une adresse e-mail ou
                un identifiant de compte) que vous fournissez. Une enveloppe chiffrée est préparée pour chaque
                bénéficiaire et stockée hors de la blockchain ; le contrat garde une référence et les délais.
                L&apos;enveloppe est chiffrée localement (ECDH / ECIES avec la clé publique du bénéficiaire) avant
                d&apos;être stockée : aucun secret en clair n&apos;est stocké.
              </li>
              <li>
                <strong>Alias e-mail :</strong> si vous créez des alias de redirection, nous stockons l&apos;adresse de
                l&apos;alias, votre adresse de destination réelle, les libellés éventuels et le lien avec votre
                compte, afin d&apos;acheminer les messages. Ce sont des données personnelles.
              </li>
              <li>
                <strong>Récupération fragmentée :</strong> si vous utilisez la sauvegarde fragmentée, nous stockons un
                manifeste de récupération indexé par un hachage que vous fournissez, avec les références (CID) des
                fragments chiffrés. Nous ne pouvons pas reconstituer votre coffre sans vos informations de récupération.
              </li>
              <li>
                <strong>Paiements Premium :</strong> les paiements sont traités entièrement par Stripe, Apple ou Google Play. Nous ne
                recevons qu&apos;un identifiant client et le statut de l&apos;abonnement de la part du prestataire :
                nous ne voyons jamais vos données de carte ni votre adresse de facturation.
              </li>
              <li>
                <strong>Documents sécurisés :</strong> les documents sont fragmentés et chiffrés localement avant
                l&apos;envoi sur IPFS. Nous n&apos;avons pas accès à leur contenu en clair.
              </li>
              <li>
                <strong>Outils d&apos;analyse et scanner de fuites :</strong> toutes les analyses s&apos;exécutent en
                local ou utilisent la k-anonymité pour interroger des bases de fuites publiques sans révéler vos mots
                de passe.
              </li>
              <li>
                <strong>Formulaire de contact :</strong> si vous nous écrivez, nous recevons les informations que vous
                choisissez d&apos;envoyer.
              </li>
              <li>
                <strong>Stockage cloud (S3) :</strong> si vous utilisez le stockage cloud chiffré, les fichiers sont
                chiffrés sur votre appareil avant l&apos;envoi. Nous conservons des blobs chiffrés indexés par des
                identifiants adressables par contenu. Nous ne pouvons ni lire, ni déchiffrer, ni accéder à vos fichiers.
                Les quotas dépendent de votre offre.
              </li>
              <li>
                <strong>Quick Share :</strong> lorsque vous partagez un identifiant via Quick Share, une charge chiffrée
                est envoyée avec un identifiant aléatoire. Elle est chiffrée de bout en bout et expire automatiquement.
                Nous ne pouvons pas lire les données partagées.
              </li>
              <li>
                <strong>Analyse des conditions d&apos;utilisation :</strong> lorsque l&apos;extension détecte une page de
                conditions ou de politique de confidentialité, elle récupère le texte public et l&apos;analyse sur votre
                appareil avec un petit modèle de classification, téléchargé une seule fois depuis nos serveurs. Seul le
                texte légal est traité, et il n&apos;est jamais envoyé à nous ni à un tiers. Aucun identifiant, aucune
                donnée de coffre et aucun historique de navigation ne quittent votre navigateur. Les résultats restent
                locaux et ne sont pas stockés.
              </li>
              <li>
                <strong>Paiements en cryptomonnaies :</strong> si vous payez en crypto (BTC, ETH, SOL, USDC), nous
                générons une adresse de dépôt unique à partir d&apos;un portefeuille HD et vérifions la transaction
                on-chain. Aucune information personnelle n&apos;est collectée au-delà de la transaction elle-même.
              </li>
            </ul>
          </section>

          <section>
            <h2 id="extension-de-navigateur" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">4. Extension de navigateur</h2>
            <p>
              L&apos;extension accède aux pages web pour détecter les champs de connexion et remplir les identifiants.{" "}
              <strong>Tout le traitement se fait à 100 % en local.</strong> Aucun contenu de page, identifiant, donnée de
              navigation ou activité de remplissage n&apos;est envoyé à nos serveurs. Les requêtes réseau n&apos;ont lieu que pour les fonctions que vous utilisez : synchronisation et sauvegarde
              du coffre (y compris la vérification en arrière-plan de l&apos;extension, toutes les 5 minutes par défaut
              lorsque le coffre est déverrouillé), alias e-mail, Premium et héritage numérique. L&apos;analyse des conditions télécharge son modèle de
              classification depuis nos serveurs une seule fois, et vérifie l&apos;existence d&apos;une version plus récente
              au démarrage de l&apos;analyse. L&apos;application et l&apos;extension ne collectent aucune télémétrie.
            </p>
          </section>

          <section>
            <h2 id="stockage-decentralise-ipfs-et-reseaux-publics" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">5. Stockage décentralisé (IPFS) et réseaux publics</h2>
            <p>
              Les contenus envoyés sur IPFS ou des systèmes comparables peuvent être répliqués sur plusieurs nodes et
              référencés par des CID. Même chiffrées, certaines métadonnées (moment de l&apos;envoi, taille, relations
              entre CID) peuvent être observables. Vous choisissez d&apos;utiliser ou non ces fonctionnalités et devez
              évaluer les risques résiduels (cryptanalyse future, mauvaise configuration exposant des clés).
            </p>
          </section>

          <section>
            <h2 id="finalites-et-bases-legales-eee-royaume-uni" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">6. Finalités et bases légales (EEE / Royaume-Uni)</h2>
            <p>
              Lorsque le RGPD s&apos;applique, nous nous appuyons sur des bases appropriées : exécution du contrat
              (fourniture du Service demandé) ; intérêts légitimes (sécurité, prévention des abus, amélioration du
              produit, mesure d&apos;audience non intrusive) ; et consentement lorsque la loi l&apos;exige (certains
              cookies ou actions marketing, le cas échéant). Le traitement des paiements est nécessaire à l&apos;exécution
              des abonnements premium.
            </p>
          </section>

          <section>
            <h2 id="durees-de-conservation" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">7. Durées de conservation</h2>
            <p>
              Nous conservons les informations seulement le temps nécessaire aux finalités ci-dessus, au respect de nos
              obligations légales, à la résolution des litiges et à l&apos;application des contrats. Les journaux
              techniques peuvent être purgés rapidement. Les données du registre liées au compte persistent
              jusqu&apos;à leur suppression ou leur remplacement via les fonctionnalités du produit. Les enregistrements
              d&apos;alias et de facturation peuvent être conservés plus longtemps pour des raisons légales ou comptables.
            </p>
          </section>

          <section>
            <h2 id="partage-et-sous-traitants" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">8. Partage et sous-traitants</h2>
            <p>
              Nous utilisons des sous-traitants (hébergement, base de données, envoi d&apos;e-mails, paiement, RPC
              blockchain, infrastructure IPFS, supervision des erreurs) qui traitent les données sur nos instructions.
              Nous ne vendons pas vos données personnelles. Nous pouvons divulguer des informations si la loi
              l&apos;exige ou pour protéger les droits, la sécurité et l&apos;intégrité du Service.
            </p>
          </section>

          <section>
            <h2 id="transferts-internationaux" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">9. Transferts internationaux</h2>
            <p>
              Nos prestataires peuvent traiter des données en dehors de votre pays, y compris hors de l&apos;EEE. Lorsque
              cela est requis, nous encadrons ces transferts par des garanties appropriées (par exemple les clauses
              contractuelles types).
            </p>
          </section>

          <section>
            <h2 id="vos-droits-et-suppression-du-compte" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">10. Vos droits et suppression du compte</h2>
            <p>
              Selon votre lieu de résidence, vous disposez de droits d&apos;accès, de rectification, d&apos;effacement,
              de limitation et de portabilité sur certaines données personnelles, ainsi que d&apos;un droit
              d&apos;opposition à certains traitements. Vous pouvez retirer votre consentement lorsque le traitement
              repose sur celui-ci.
            </p>
            <p className="mt-2 font-medium">
              <strong>Suppression du compte :</strong> la suppression est immédiate et sans friction. Vous pouvez
              effacer votre compte et toutes les données associées en un clic depuis le menu Réglages de
              l&apos;application. Aucun e-mail ni demande au support n&apos;est nécessaire.
            </p>
            <p className="mt-2">
              Pour exercer les autres droits, contactez-nous via les canaux indiqués sur le site ou dans
              l&apos;application. Vous pouvez également déposer une réclamation auprès d&apos;une autorité de contrôle.
            </p>
          </section>

          <section>
            <h2 id="mineurs" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">11. Mineurs</h2>
            <p>
              Le Service ne s&apos;adresse pas aux enfants n&apos;ayant pas atteint l&apos;âge à partir duquel le
              consentement parental est requis pour le traitement de données dans votre région. Nous ne collectons pas
              sciemment de données personnelles auprès de ces enfants.
            </p>
          </section>

          <section>
            <h2 id="modifications" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">12. Modifications</h2>
            <p>
              Cette politique peut être mise à jour. La date de « dernière mise à jour » sera modifiée. En cas de
              changement important, nous publierons un avis approprié. La poursuite de l&apos;utilisation après la date
              d&apos;entrée en vigueur vaut acceptation, sauf disposition légale contraire.
            </p>
          </section>

          <section>
            <h2 id="exploitant" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">13. Exploitant</h2>
            <p>
              {APP_NAME} est exploité par Lacroix Justin, entrepreneur individuel immatriculé au RCS de Rouen, SIREN 792 021 917, 106 rue Frédéric Mistral, 76410 Cléon, France. Hébergement : la même personne, à la même adresse, sur un serveur dédié situé en France.
            </p>
          </section>

          <section>
            <h2 id="contact" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">14. Contact</h2>
            <p>
              Pour toute demande ou question relative à la confidentialité :{" "}
              <a href="mailto:privacy@vaultkeepr.xyz" className="text-vk-accent hover:underline">privacy@vaultkeepr.xyz</a>{" "}
              ou via les canaux indiqués sur le site principal.
            </p>
          </section>
    </LegalPageShell>
  );
}
