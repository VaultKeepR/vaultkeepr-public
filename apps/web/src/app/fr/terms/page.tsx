import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Conditions d'utilisation",
  description:
    "Conditions d'utilisation de VaultKeepR : application mobile, extension, synchronisation et offre premium.",
  alternates: { canonical: "/fr/terms", languages: { "x-default": "/terms", en: "/terms", fr: "/fr/terms" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Conditions d'utilisation | ${APP_NAME}`,
    description:
      "Conditions d'utilisation de VaultKeepR : application mobile, extension, synchronisation et offre premium.",
    url: "/fr/terms"
  },
  twitter: {
    card: "summary_large_image",
    title: `Conditions d'utilisation | ${APP_NAME}`,
    description:
      "Conditions d'utilisation de VaultKeepR : application mobile, extension, synchronisation et offre premium."
  }
};

export default function TermsFrPage() {
  return (
    <LegalPageShell
      label="Légal"
      title="Conditions d'utilisation"
      lang="fr"
      updated="Dernière mise à jour : octobre 2026"
      tocLabel="Sur cette page"
      pageFooter={
        <p className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted">
          <Link href="/fr/privacy" className="text-vk-accent hover:underline mr-4">
            Politique de confidentialité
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
            <h2 id="acceptation" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">1. Acceptation</h2>
            <p>
              En accédant ou en utilisant {APP_NAME} (le « Service »), y compris le site web, l&apos;extension de navigateur, les applications mobiles lorsqu&apos;elles sont disponibles, les API que nous exploitons et les fonctionnalités associées, vous acceptez les présentes Conditions d&apos;utilisation. Si vous ne les acceptez pas, n&apos;utilisez pas le Service.
            </p>
          </section>

          <section>
            <h2 id="description-du-service" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">2. Description du Service</h2>
            <p>
              {APP_NAME} est un gestionnaire de mots de passe et de secrets reposant sur un chiffrement côté client. Selon la surface de produit que vous utilisez, le Service peut comprendre :
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li><strong>Coffre :</strong> stockage d&apos;identifiants, de notes, d&apos;identités et de données, chiffrés sur votre appareil avant tout envoi facultatif.</li>
              <li><strong>Authentification multimodale :</strong> déverrouillage de votre coffre avec votre identifiant de compte et votre mot de passe, des étiquettes NFC ou des passkeys.</li>
              <li><strong>Accès multiplateforme :</strong> accès synchronisé depuis iOS, Android et l&apos;extension de navigateur.</li>
              <li><strong>Documents sécurisés :</strong> stockage chiffré et fragmenté de documents personnels sur IPFS.</li>
              <li><strong>Outils d&apos;analyse :</strong> outils locaux intégrés, comme le suivi des DApps, le scanner de fuites de données et le badge de sécurité.</li>
              <li><strong>Compte intelligent (abstraction de compte) :</strong> un compte à contrat intelligent intégré, dérivé automatiquement de votre mot de passe maître ou de votre clé matérielle, pour gérer les accès et les opérations de façon sécurisée, sans application tierce.</li>
              <li><strong>Héritage numérique :</strong> fonctionnalité facultative permettant de configurer un interrupteur d&apos;inactivité (Dead Man&apos;s Switch) pour transférer automatiquement votre coffre chiffré de bout en bout à des bénéficiaires désignés par un e-mail ou un identifiant de compte. Une enveloppe chiffrée est préparée pour chaque bénéficiaire ; le contrat garde une référence et les délais, et l&apos;enveloppe chiffrée est stockée hors de la blockchain.</li>
              <li><strong>Mot de passe maître :</strong> choisi par vous pour chiffrer ou déverrouiller le coffre localement ; nous ne pouvons ni le récupérer ni lire le contenu de votre coffre.</li>
              <li><strong>Synchronisation facultative :</strong> les données chiffrées du coffre peuvent être envoyées vers un stockage décentralisé (par exemple IPFS). Un registre léger peut associer votre adresse de compte publique à l&apos;identifiant de contenu (CID) le plus récent que vous publiez, afin que vos appareils retrouvent votre sauvegarde, sans que nous ayons accès aux données en clair.</li>
              <li><strong>Extension de navigateur :</strong> peut s&apos;exécuter sur les sites que vous visitez pour proposer le remplissage automatique, les demandes d&apos;enregistrement ou des aides associées, lorsque vous choisissez de les utiliser.</li>
              <li><strong>Alias e-mail (facultatif) :</strong> création d&apos;adresses de redirection liées à votre compte, avec une configuration de routage stockée sur notre infrastructure, comme décrit dans la Politique de confidentialité.</li>
              <li><strong>Récupération fragmentée (par exemple Premium) :</strong> workflows facultatifs qui répartissent le matériel de récupération ; des manifestes ou des pointeurs peuvent être stockés pour que vous puissiez récupérer à l&apos;aide des informations que vous détenez, et non pour que nous puissions lire vos secrets.</li>
              <li><strong>Premium :</strong> formules payantes (par exemple via Stripe) qui débloquent des fonctionnalités supplémentaires, décrites au moment du paiement.</li>
            </ul>
          </section>

          <section>
            <h2 id="eligibilite" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">3. Éligibilité</h2>
            <p>
              Vous devez avoir l&apos;âge légal pour former un contrat contraignant dans votre pays. Si vous utilisez le Service au nom d&apos;une organisation, vous déclarez être autorisé à le faire.
            </p>
          </section>

          <section>
            <h2 id="vos-responsabilites" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">4. Vos responsabilités</h2>
            <p>
              Vous êtes responsable de :
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>protéger votre identifiant de compte, votre mot de passe maître, vos étiquettes ou puces NFC, vos phrases de récupération, vos parts de récupération fragmentée et tout autre secret. Une perte ou une compromission peut entraîner une perte permanente d&apos;accès ou de données. Nous ne pouvons pas restaurer le contenu chiffré sans eux. Vous êtes seul responsable de la sécurité physique de votre matériel NFC.</li>
              <li>vous assurer que votre utilisation respecte les lois applicables, les conditions des services tiers avec lesquels vous interagissez, et les présentes Conditions.</li>
              <li>ne pas utiliser le Service à des fins illicites, abusives ou frauduleuses, ni pour porter atteinte aux droits d&apos;autrui.</li>
              <li>examiner les transactions et les signatures demandées par le Service ou par votre compte intelligent intégré avant de les approuver.</li>
              <li>désigner correctement et mettre à jour les adresses e-mail ou identifiants de compte de vos bénéficiaires dans la fonctionnalité Héritage numérique, et envoyer régulièrement les signaux de présence pour éviter l&apos;exécution prématurée du processus de transmission.</li>
            </ul>
          </section>

          <section>
            <h2 id="abonnements-et-paiements" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">5. Abonnements et paiements</h2>
            <p>
              Certaines fonctionnalités nécessitent un abonnement payant, traité par Stripe, Apple In-App Purchase ou Google Play selon la plateforme. Les prix, les cycles de facturation et les taxes applicables sont affichés lors du paiement.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.1 Formules et tarifs</h3>
            <p>
              {APP_NAME} propose les formules suivantes :
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li><strong>Gratuit :</strong> fonctionnalités de base du coffre sans frais (identifiants illimités, 10 Mo de stockage cloud, 1 document sécurisé, 5 Mo par fichier).</li>
              <li><strong>Premium :</strong> 2,49 €/mois ou 17,99 €/an : débloque le TOTP, les alias e-mail, la récupération de Shamir, 1 Go de stockage cloud, 2 documents sécurisés, 25 Mo par fichier.</li>
              <li><strong>Cloud Pro :</strong> 3,99 €/mois ou 39,99 €/an : 50 Go de stockage cloud, 5 documents sécurisés, 25 Mo par fichier.</li>
              <li><strong>Ultimate (offre groupée) :</strong> 6,99 €/mois ou 69,99 €/an : inclut toutes les fonctionnalités Premium, un stockage cloud et des documents illimités (politique d&apos;usage équitable), 50 Mo par fichier.</li>
              <li><strong>Lifetime (crypto) :</strong> paiement unique de 299 € : équivalent à Ultimate, payé anonymement en cryptomonnaie. Valable pendant toute la durée du Service.</li>
            </ul>
            <p>
              Les prix peuvent être modifiés ; toute modification s&apos;applique au cycle de facturation suivant la notification.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.2 Politique d&apos;usage équitable (stockage cloud)</h3>
            <p>
              Le stockage cloud illimité des formules Ultimate et Lifetime est soumis à une politique d&apos;usage équitable en cas d&apos;usage excessif. {APP_NAME} se réserve le droit de contacter les utilisateurs dont le stockage, la bande passante ou la consommation de l&apos;API dépasse nettement un usage personnel normal. Utiliser le Service comme un CDN, pour du scraping automatisé, ou partager un même compte entre plusieurs utilisateurs est strictement interdit et peut entraîner des mesures correctives, comme des restrictions d&apos;envoi ou la suspension du compte. En cas d&apos;usage non approprié, le quota de stockage cloud des formules Ultimate et Lifetime peut être réduit à 500 Go.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.3 Renouvellement automatique</h3>
            <p>
              Les abonnements se renouvellent automatiquement à la fin de chaque période de facturation, sauf si vous les résiliez avant la date de renouvellement. Vous pouvez résilier à tout moment depuis votre compte sur le Service (web et extension), ou depuis les réglages d&apos;abonnement de votre identifiant Apple (iOS) ou les abonnements Google Play (Android). La résiliation prend effet à la fin de la période payée en cours ; aucun remboursement partiel n&apos;est accordé pour le temps non utilisé dans un cycle de facturation.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.4 Droit de rétractation (consommateurs de l&apos;UE)</h3>
            <p>
              En vertu du droit européen de la consommation, vous disposez normalement d&apos;un droit de rétractation de 14 jours pour les achats en ligne. Toutefois, en souscrivant et en accédant immédiatement au contenu numérique Premium, vous consentez expressément à l&apos;exécution du contrat avant la fin du délai de rétractation et reconnaissez perdre ainsi votre droit de rétractation, conformément à l&apos;article L221-28, 13°, du Code de la consommation français et à l&apos;article 16, point m), de la directive 2011/83/UE.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.5 Remboursements</h3>
            <p>
              Compte tenu de la nature du service numérique (accès immédiat dès la souscription), les remboursements ne sont en général pas accordés. Des exceptions peuvent s&apos;appliquer lorsque le droit impératif l&apos;exige, ou en cas de défaillance avérée du service.
            </p>
            <p>
              <strong>Paiements en cryptomonnaie (offre Lifetime) :</strong> en raison de la nature anonyme, irréversible et volatile des transactions sur la blockchain, les paiements en cryptomonnaie ne sont strictement pas remboursables, en aucune circonstance. De plus, comme aucune adresse e-mail n&apos;est demandée ni collectée lors d&apos;un paiement en crypto, <strong>vous êtes seul responsable de la conservation sécurisée de la clé de licence Lifetime générée</strong>. Si vous perdez votre clé, nous n&apos;avons aucun moyen technique de la récupérer ni de vérifier votre identité.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.6 Clés de licence</h3>
            <p>
              L&apos;accès Premium est délivré au moyen de clés de licence (format : VK-XXXX-XXXX-XXXX). Une clé de licence est personnelle, liée à l&apos;adresse de portefeuille utilisée lors de l&apos;achat, et ne peut être ni revendue ni transférée. Chaque clé peut être activée sur 3 appareils (Premium), 5 (Cloud Pro) ou 10 (Ultimate) simultanément. Au-delà de cette limite, l&apos;appareil utilisé le moins récemment est retiré de la liste de la clé.
            </p>
          </section>

          <section>
            <h2 id="services-tiers" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">6. Services tiers</h2>
            <p>
              Le Service repose sur des tiers : réseaux blockchain, nodes et passerelles IPFS, fournisseurs d&apos;infrastructure d&apos;abstraction de compte (par exemple bundlers et paymasters), prestataires de paiement, hébergement, envoi d&apos;e-mails pour les alias, outils d&apos;analyse ou de signalement d&apos;erreurs lorsqu&apos;ils sont utilisés. Leurs conditions et politiques de confidentialité s&apos;appliquent à votre utilisation de ces services. Nous ne sommes pas responsables des interruptions, des changements de politique ni du comportement des tiers.
            </p>
          </section>

          <section>
            <h2 id="propriete-intellectuelle" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">7. Propriété intellectuelle</h2>
            <p>
              Le Service, la marque et les logiciels sont protégés par le droit de la propriété intellectuelle. Nous vous accordons une licence limitée, révocable et non exclusive d&apos;utilisation du Service à des fins personnelles ou professionnelles internes, conformément aux présentes Conditions. Vous ne pouvez pas faire de rétro-ingénierie, de scraping ni utiliser le Service d&apos;une manière qui nuise à nous ou à d&apos;autres utilisateurs.
            </p>
          </section>

          <section>
            <h2 id="modifications-suspension-resiliation" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">8. Modifications, suspension, résiliation</h2>
            <p>
              Nous pouvons modifier, suspendre ou arrêter certaines parties du Service (y compris les fonctionnalités gratuites), moyennant un préavis raisonnable lorsque c&apos;est possible. Nous pouvons suspendre ou résilier l&apos;accès en cas de manquement aux présentes Conditions ou de risque pour le Service. Les dispositions qui doivent par nature survivre (par exemple les exclusions et limitations de responsabilité) survivent à la résiliation.
            </p>
          </section>

          <section>
            <h2 id="absence-de-garantie" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">9. Absence de garantie</h2>
            <p>
              Le Service est fourni « en l&apos;état » et « selon disponibilité ». Dans la mesure maximale permise par la loi, nous excluons les garanties de qualité marchande, d&apos;adéquation à un usage particulier et de non-contrefaçon. Nous ne garantissons pas un fonctionnement ininterrompu, sans erreur ou entièrement sécurisé. Les réseaux décentralisés et l&apos;infrastructure de tiers peuvent défaillir ou se comporter de manière imprévisible.
            </p>
          </section>

          <section>
            <h2 id="limitation-de-responsabilite" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">10. Limitation de responsabilité</h2>
            <p>
              Dans la mesure maximale permise par la loi, {APP_NAME}, ses exploitants, ses affiliés et ses fournisseurs ne sont pas responsables des dommages indirects, accessoires, spéciaux, consécutifs ou punitifs, ni de la perte de données, de bénéfices, de clientèle ou d&apos;activité, résultant de votre utilisation du Service ou de l&apos;impossibilité de l&apos;utiliser, même s&apos;ils ont été avertis de cette possibilité. Notre responsabilité totale pour les réclamations relatives au Service ne peut excéder le plus élevé des montants suivants : (a) les sommes que vous nous avez versées pour le Service au cours des douze mois précédant la réclamation, ou (b) cent euros (100 €), sauf si le droit impératif en dispose autrement (par exemple les droits des consommateurs qui ne peuvent pas être écartés).
            </p>
          </section>

          <section>
            <h2 id="droit-applicable-et-litiges" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">11. Droit applicable et litiges</h2>
            <p>
              Les présentes Conditions sont régies par le droit applicable, sans égard aux règles de conflit de lois qui imposeraient le droit d&apos;une autre juridiction. Si vous êtes consommateur, vous pouvez bénéficier des protections impératives du pays dans lequel vous résidez ; rien dans les présentes Conditions ne limite ces droits.
            </p>
          </section>

          <section>
            <h2 id="modifications-des-presentes-conditions" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">12. Modifications des présentes Conditions</h2>
            <p>
              Nous pouvons mettre à jour les présentes Conditions ; la date de « Dernière mise à jour » sera alors modifiée. Lorsque les changements sont substantiels, nous utiliserons des moyens raisonnables pour vous en informer (par exemple dans l&apos;application ou sur le site web). La poursuite de l&apos;utilisation après la date d&apos;effet vaut acceptation, sauf si le droit impératif exige une autre procédure.
            </p>
          </section>

          <section>
            <h2 id="editeur" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">13. Éditeur</h2>
            <p>
              {APP_NAME} est édité par Lacroix Justin, entrepreneur individuel immatriculé au RCS de Rouen, SIREN 792 021 917, 106 rue Frédéric Mistral, 76410 Cléon, France. Hébergement : la même personne, à la même adresse, sur un serveur dédié situé en France.
            </p>
          </section>

          <section>
            <h2 id="contact" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">14. Contact</h2>
            <p>
              Pour toute question sur les présentes Conditions, contactez-nous à l&apos;adresse <a href="mailto:contact@vaultkeepr.xyz" className="text-vk-accent hover:underline">contact@vaultkeepr.xyz</a> ou par les canaux indiqués sur le site principal.
            </p>
          </section>
    </LegalPageShell>
  );
}
