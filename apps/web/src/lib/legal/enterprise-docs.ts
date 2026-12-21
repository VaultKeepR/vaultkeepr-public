export type LegalLocale = "en" | "fr";

export const DPA_VERSION = "2026-08";

export interface LegalSection {
  title: string;
  body: string[];
}

const EN: LegalSection[] = [
  {
    title: "1. Roles of the parties",
    body: [
      "When you use VaultKeepR Enterprise, the customer is the data controller for the personal data it stores (member identifiers, e-mail addresses used for invitations) and VaultKeepR acts as data processor. Your end-to-end encrypted secrets are never accessible to us in clear text.",
      "The console administrator designated by the customer represents the controller for acceptance of this DPA via the admin console."
    ]
  },
  {
    title: "2. Data processed",
    body: [
      "Provisioning metadata: member e-mail addresses (domain only for federation), AA addresses derived deterministically from your account identity.",
      "Technical audit logs: administrative actions (invitations, revocations, role changes), retained 12 months.",
      "Never processed: passwords, TOTP seeds, attachments and all encrypted content (XChaCha20-Poly1305, keys held solely by customers)."
    ]
  },
  {
    title: "3. Security measures",
    body: [
      "Zero-knowledge architecture: vault decryption keys are derived client-side (Argon2id) and never transmitted or stored on our servers.",
      "Transport: TLS 1.3 everywhere. At rest: AES-256 disk encryption and content-level XChaCha20-Poly1305 redundancy.",
      "Distributed storage on IPFS (self-run node, Pinata pinning, S3 backup) — no centralized copy of your secrets exists under our sole control."
    ]
  },
  {
    title: "4. Sub-processors",
    body: [
      "IPFS pinning/gateway operators (self-run node, Pinata, S3 backup provider) — storage of ciphertext blobs.",
      "Stripe Payments Europe — subscription billing (business customers).",
      "The up-to-date list is available on request at legal@vaultkeepr.xyz. Any addition will be notified 30 days in advance, right of objection provided for."
    ]
  },
  {
    title: "5. Breach notification",
    body: [
      "In the event of a personal data breach affecting our processing systems, we notify affected controllers within 48 hours, providing the information required by Article 33(3) GDPR."
    ]
  },
  {
    title: "6. Assistance & deletion",
    body: [
      "Upon termination of a business account: immediate server-side revocation of access, cryptographic re-keying tasks automatically queued to invalidate departed members, and permanent purge of organisation metadata within 30 days upon written request.",
      "Contact for DPO / rights requests: legal@vaultkeepr.xyz"
    ]
  }
];

const FR: LegalSection[] = [
  {
    title: "1. Rôles des parties",
    body: [
      "Dans le cadre de VaultKeepR Entreprise, le client est responsable de traitement des données personnelles qu'il stocke (identifiants des membres, adresses e-mail d'invitation) et VaultKeepR agit comme sous-traitant. Vos secrets chiffrés de bout en bout ne nous sont jamais accessibles en clair.",
      "L'administrateur console désigné par le client représente le responsable de traitement pour l'acceptation de la présente DPA via la console d'administration."
    ]
  },
  {
    title: "2. Données traitées",
    body: [
      "Métadonnées de provisioning : adresses e-mail des membres (domaine uniquement pour la fédération), adresses AA dérivées de façon déterministe de votre identité de compte.",
      "Journaux d'audit techniques : actions administratives (invitations, révocations, changements de rôle), conservés 12 mois.",
      "Jamais traités : mots de passe, seeds TOTP, pièces jointes et tout contenu chiffré (XChaCha20-Poly1305, clés détenues exclusivement par les clients)."
    ]
  },
  {
    title: "3. Mesures de sécurité",
    body: [
      "Architecture zero-knowledge : les clés de déchiffrement sont dérivées côté client (Argon2id), jamais transmises ni stockées sur nos serveurs.",
      "Transports : TLS 1.3 partout. Au repos : chiffrement disque AES-256 et redondance contenu XChaCha20-Poly1305.",
      "Stockage distribué via IPFS (node auto-hébergé, pinning Pinata, backup S3) — aucune copie centralisée de vos secrets n'existe sous notre contrôle exclusif."
    ]
  },
  {
    title: "4. Sous-traitants",
    body: [
      "Opérateurs de pinning/passerelles IPFS (node auto-hébergé, Pinata, backup S3) — stockage des blobs chiffrés.",
      "Stripe Payments Europe — facturation des abonnements (clients Business).",
      "La liste à jour est fournie sur demande à legal@vaultkeepr.xyz. Tout ajout fera l'objet d'un préavis de 30 jours avec droit d'opposition."
    ]
  },
  {
    title: "5. Notification de violation",
    body: [
      "En cas de violation de données personnelles affectant nos systèmes de traitement, nous notifions les responsables de traitement concernés sous 48 heures, avec les informations exigées par l'article 33-3 du RGPD."
    ]
  },
  {
    title: "6. Assistance & suppression",
    body: [
      "À la résiliation d'un compte Business : révocation immédiate des accès serveurs, tâches de re-cryptographie automatiquement mises en file pour invalider les membres sortants, et purge définitive des métadonnées de l'organisation sous 30 jours sur demande écrite.",
      "Contact DPO / exercice des droits : legal@vaultkeepr.xyz"
    ]
  }
];

export function dpaSections(locale: LegalLocale): LegalSection[] {
  return locale === "fr" ? FR : EN;
}

const SLA_EN: LegalSection[] = [
  {
    title: "1. Uptime commitment",
    body: [
      "Business plan: 99.9% monthly availability of console and sync APIs, measured excluding scheduled maintenance announced 72 h in advance.",
      "Enterprise plan: 99.95%, with a maintenance window contractually agreed at onboarding."
    ]
  },
  {
    title: "2. Support response times",
    body: [
      "Business: critical incident acknowledged within 4 business hours; others next business day.",
      "Enterprise: 24/7 paging on critical incidents (acknowledged within 1 hour), dedicated escalation channel.",
      "Critical incident = console/sync unavailable or credential revocation path inoperative."
    ]
  },
  {
    title: "3. Service credits",
    body: [
      "Below the monthly commitment, a credit of 10% of monthly fees per full point of shortfall applies, capped at 50%, claimed within 60 days from the customer console invoice screen."
    ]
  },
  {
    title: "4. Exclusions",
    body: [
      "Unavailability caused by third-party IdP/network outages beyond our control, force majeure, or misuse contrary to documentation."
    ]
  }
];

const SLA_FR: LegalSection[] = [
  {
    title: "1. Engagement de disponibilité",
    body: [
      "Plan Business : 99,9 % de disponibilité mensuelle de la console et des API de synchronisation, hors maintenances programmées annoncées 72 h à l'avance.",
      "Plan Entreprise : 99,95 %, avec une fenêtre de maintenance contractualisée au onboarding."
    ]
  },
  {
    title: "2. Délais de support",
    body: [
      "Business : incident critique pris en charge sous 4 heures ouvrées ; autres demandes le jour ouvré suivant.",
      "Entreprise : astreinte 24/7 sur incidents critiques (prise en charge sous 1 heure), canal d'escalade dédié.",
      "Incident critique = console/synchronisation indisponible ou chemin de révocation de credentials inopérant."
    ]
  },
  {
    title: "3. Crédits de service",
    body: [
      "Sous l'engagement mensuel, un crédit de 10 % des frais mensuels par point manquant s'applique, plafonné à 50 %, réclamable sous 60 jours depuis l'écran facturation de la console."
    ]
  },
  {
    title: "4. Exclusions",
    body: [
      "Indisponibilités causées par des pannes IdP tiers/réseau hors de notre contrôle, cas de force majeure, ou usage non conforme à la documentation."
    ]
  }
];

export function slaSections(locale: LegalLocale): LegalSection[] {
  return locale === "fr" ? SLA_FR : SLA_EN;
}
