export interface CompetitorComparisonCopy {
  security: string;
  storage: string;
  access: string;
}

export interface CompetitorSource {
  label: string;
  labelFr: string;
  url: string;
}

export interface CompetitorData {
  comparisonKind: "password-manager" | "password-generator" | "vpn" | "web3-wallet" | "crypto-wallet";
  factsCheckedAt: string;
  sources: CompetitorSource[];
  comparison: Record<"en" | "fr", CompetitorComparisonCopy>;
  slug: string;
  name: string;
  price: string;
  priceFr: string;
  encryption: string;
  encryptionFr: string;
  storageType: string;
  storageTypeFr: string;
  authMethod: string;
  authMethodFr: string;
  openSource: boolean;
  auditable: boolean;
  pros: string[];
  prosFr: string[];
  cons: string[];
  consFr: string[];
  seoTitle?: string;
  seoTitleFr?: string;
  extraCompareSectionEn?: {title: string;body: string;};
  extraCompareSectionFr?: {title: string;body: string;};
  extraMigrateSectionEn?: {title: string;body: string;};
  extraMigrateSectionFr?: {title: string;body: string;};
  migrationSteps: string[];
  migrationStepsFr: string[];
}

export interface ForgotPasswordService {
  slug: string;
  name: string;
  officialRecoveryUrl: string;
  steps: string[];
  stepsFr: string[];
}

export const COMPETITORS: Record<string, CompetitorData> = {
  "1password": {
    slug: "1password",
    comparisonKind: "password-manager",
    name: "1Password",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256-GCM + PBKDF2 + Secret Key",
    comparison: {
      "en": {
        "security": "1Password encrypts vault data with AES-256-GCM. Its password-based model combines PBKDF2-HMAC-SHA256 with a separate Secret Key. That additional key matters when comparing protection against offline guessing; the KDF name alone does not describe the whole model.",
        "storage": "1Password's hosted service synchronizes encrypted vaults between supported clients. Keeping a local export gives you a separate copy, but an unencrypted export needs its own protection. This page does not assume that cloud hosting gives 1Password access to plaintext.",
        "access": "The account password and Secret Key are used to set up access on a new device. Existing clients can offer other unlock methods. Preserve the Emergency Kit and review the recovery options for your account type before switching."
      },
      "fr": {
        "security": "1Password chiffre les données du coffre en AES-256-GCM. Son modèle avec mot de passe combine PBKDF2-HMAC-SHA256 et une Secret Key distincte. Cette clé supplémentaire compte pour la résistance aux essais hors ligne ; le nom de la KDF ne décrit pas tout le modèle.",
        "storage": "Le service hébergé de 1Password synchronise les coffres chiffrés entre les clients compatibles. Un export local fournit une copie distincte, mais un export non chiffré doit être protégé. Cette page ne suppose pas que l'hébergement cloud donne à 1Password accès aux données en clair.",
        "access": "Le mot de passe du compte et la Secret Key servent à établir l'accès sur un nouvel appareil. Les clients déjà configurés peuvent proposer d'autres méthodes de déverrouillage. Conservez l'Emergency Kit et vérifiez les options de récupération de votre type de compte avant de changer."
      }
    },
    sources: [
      {
        "label": "1Password security model",
        "labelFr": "Modèle de sécurité 1Password",
        "url": "https://support.1password.com/1password-security/"
      },
      {
        "label": "PBKDF2 and the Secret Key",
        "labelFr": "PBKDF2 et Secret Key",
        "url": "https://support.1password.com/pbkdf2/"
      },
      {
        "label": "Export formats",
        "labelFr": "Formats d'export",
        "url": "https://support.1password.com/export/"
      },
      {
        "label": "Personal plans",
        "labelFr": "Offres personnelles",
        "url": "https://1password.com/pricing/personal"
      }
    ],
    price: "Paid subscription (see official personal plans)",
    priceFr: "Abonnement payant (voir les offres personnelles officielles)",
    encryption: "AES-256-GCM + PBKDF2 + Secret Key",
    storageType: "1Password-hosted encrypted vaults",
    storageTypeFr: "Coffres chiffrés hébergés par 1Password",
    authMethod: "Account password + Secret Key (unlock options vary)",
    authMethodFr: "Mot de passe du compte + Secret Key (options variables)",
    openSource: false,
    auditable: false,
    pros: [
      "Travel mode",
      "Browser autofill",
      "Individual and family plans"
    ],
    prosFr: [
      "Mode voyage",
      "Remplissage automatique dans le navigateur",
      "Offres individuelles et familiales"
    ],

    cons: [
      "Subscription for ongoing use",
      "1Password service for hosted sync",
      "Keep the account password and Secret Key available"
    ],

    consFr: [
      "Abonnement pour un usage durable",
      "Service 1Password pour la synchronisation hébergée",
      "Conserver le mot de passe du compte et la Secret Key"
    ],

    migrationSteps: [
      "Open and unlock the 1Password desktop app.",
      "Use the account export action and choose 1PUX (.1pux). CSV exports contain fewer fields.",
      "Import the 1PUX file in VaultKeepR's import settings and check the transferred items."],

    migrationStepsFr: [
      "Ouvrez et déverrouillez l'application de bureau 1Password.",
      "Utilisez l'export du compte et choisissez 1PUX (.1pux). L'export CSV contient moins de champs.",
      "Importez le fichier 1PUX dans les paramètres d'importation de VaultKeepR et vérifiez les éléments transférés."]

  },
  bitwarden: {
    slug: "bitwarden",
    comparisonKind: "password-manager",
    name: "Bitwarden",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256 + PBKDF2 / Argon2id (selon le compte)",
    comparison: {
      "en": {
        "security": "Bitwarden supports both PBKDF2-SHA256 and Argon2id for password-based key derivation. The account's selected KDF and its parameters matter. It is not accurate to describe every Bitwarden vault as PBKDF2-only or to present Argon2id as exclusive to VaultKeepR.",
        "storage": "Bitwarden's hosted service uses Microsoft Azure for encrypted vault storage. Official self-hosting is also available. Choosing self-hosting changes who runs the service and maintains its backups; it does not mean the hosted provider normally reads your passwords.",
        "access": "Bitwarden uses an email-based account with a master password in its password-based model. Other login and unlock options depend on the client and configuration. Check the methods and recovery settings actually enabled on your account."
      },
      "fr": {
        "security": "Bitwarden propose PBKDF2-SHA256 et Argon2id pour la dérivation des clés avec mot de passe. La KDF choisie dans le compte et ses paramètres comptent. Tous les coffres Bitwarden ne reposent donc pas uniquement sur PBKDF2, et Argon2id n'est pas exclusif à VaultKeepR.",
        "storage": "Le service hébergé de Bitwarden utilise Microsoft Azure pour les coffres chiffrés. L'auto-hébergement officiel est aussi possible. Ce choix change qui exploite le service et maintient ses sauvegardes ; il ne signifie pas que le fournisseur hébergé lit normalement vos mots de passe.",
        "access": "Dans son modèle avec mot de passe, Bitwarden utilise un compte e-mail et un mot de passe maître. Les autres options de connexion et de déverrouillage dépendent du client et de la configuration. Vérifiez les méthodes et les paramètres de récupération réellement activés sur votre compte."
      }
    },
    sources: [
      {
        "label": "KDF algorithms",
        "labelFr": "Algorithmes de dérivation",
        "url": "https://bitwarden.com/help/kdf-algorithms"
      },
      {
        "label": "Security and hosting FAQ",
        "labelFr": "FAQ sécurité et hébergement",
        "url": "https://bitwarden.com/help/security-faqs/"
      },
      {
        "label": "Vault export formats",
        "labelFr": "Formats d'export du coffre",
        "url": "https://bitwarden.com/help/export-your-data/"
      },
      {
        "label": "Premium annual billing in USD",
        "labelFr": "Facturation annuelle Premium en USD",
        "url": "https://bitwarden.com/pricing/"
      },
      {
        "label": "Vaultwarden project",
        "labelFr": "Projet Vaultwarden",
        "url": "https://github.com/dani-garcia/vaultwarden"
      }
    ],
    price: "Free (Premium: $19.80 / year, billed annually)",
    priceFr: "Gratuit (Premium : 19,80 USD / an, facturé annuellement)",
    encryption: "AES-256 + PBKDF2 / Argon2id (account setting)",
    storageType: "Encrypted cloud vault (Azure) / self-hosted",
    storageTypeFr: "Coffre cloud chiffré (Azure) / auto-hébergé",
    authMethod: "Email + Master Password",
    authMethodFr: "E-mail + Mot de passe maître",
    openSource: true,
    auditable: true,
    pros: [
      "Open-source clients",
      "Self-hosting available",
      "Free plan with unlimited passwords and devices"
    ],
    prosFr: [
      "Clients open source",
      "Auto-hébergement possible",
      "Offre gratuite avec mots de passe et appareils illimités"
    ],

    cons: [
      "Hosted service used by default",
      "Self-hosting needs server administration",
      "Premium for the integrated authenticator and emergency access"
    ],

    consFr: [
      "Service hébergé utilisé par défaut",
      "Administration serveur nécessaire en auto-hébergement",
      "Premium pour l'authentificateur intégré et l'accès d'urgence"
    ],

    migrationSteps: [
      "Open and unlock your Bitwarden vault.",
      "Export the vault as unencrypted JSON (.json), not an encrypted Bitwarden export.",
      "Do this only on a device you trust. Import the unencrypted JSON file in VaultKeepR and check the transferred items, then delete the JSON file and empty the trash of your file manager and any sync folder. Attachments and some item types may need separate handling."],

    migrationStepsFr: [
      "Ouvrez et déverrouillez votre coffre Bitwarden.",
      "Exportez le coffre au format JSON non chiffré (.json), pas au format d'export Bitwarden chiffré.",
      "Faites-le uniquement sur un appareil de confiance. Importez le fichier JSON non chiffré dans VaultKeepR et vérifiez les éléments transférés, puis supprimez le fichier JSON et videz la corbeille de votre gestionnaire de fichiers et de tout dossier de synchronisation. Les pièces jointes et certains types d'éléments peuvent nécessiter un transfert séparé."],

    extraCompareSectionEn: {
      "title": "Bitwarden hosting and Vaultwarden",
      "body": "Bitwarden's official hosted service and Vaultwarden are different products. Vaultwarden is an independent Rust implementation of the Bitwarden Client API for self-hosting. Its operator manages updates, HTTPS, backups, and availability. VaultKeepR uses local encryption and IPFS sync, but remote access still depends on storage services and gateways."
    },
    extraCompareSectionFr: {
      "title": "Hébergement Bitwarden et Vaultwarden",
      "body": "Le service hébergé officiel de Bitwarden et Vaultwarden sont des produits distincts. Vaultwarden est une implémentation indépendante de l'API des clients Bitwarden, écrite en Rust pour l'auto-hébergement. Son exploitant gère les mises à jour, HTTPS, les sauvegardes et la disponibilité. VaultKeepR utilise le chiffrement local et la synchronisation IPFS, mais l'accès distant dépend encore des services de stockage et des passerelles."
    }

  },
  lastpass: {
    slug: "lastpass",
    comparisonKind: "password-manager",
    name: "LastPass",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256 + PBKDF2-SHA256",
    comparison: {
      "en": {
        "security": "LastPass documents AES-256 vault encryption and PBKDF2-SHA256 for password-based keys. Password strength and KDF parameters affect protection against offline guessing. Its published model encrypts and decrypts vault data on the client, rather than giving the service a plaintext vault.",
        "storage": "LastPass synchronizes an encrypted vault through its hosted service. Service availability and the safety of exported copies are separate questions from whether the provider can decrypt vault contents.",
        "access": "LastPass uses an email-based account and master password in its password-based model. Recovery and emergency-access options depend on prior configuration and plan. A recovery option alone does not prove that LastPass can read every user's vault."
      },
      "fr": {
        "security": "LastPass documente un chiffrement AES-256 du coffre et PBKDF2-SHA256 pour les clés dérivées d'un mot de passe. La force du mot de passe et les paramètres de la KDF influencent la résistance aux essais hors ligne. Son modèle publié chiffre et déchiffre les données dans le client, au lieu de fournir un coffre en clair au service.",
        "storage": "LastPass synchronise un coffre chiffré via son service hébergé. La disponibilité du service et la protection des exports sont des questions distinctes de la capacité du fournisseur à déchiffrer le coffre.",
        "access": "Dans son modèle avec mot de passe, LastPass utilise un compte e-mail et un mot de passe maître. Les options de récupération et d'accès d'urgence dépendent de la configuration préalable et de l'offre. Une option de récupération ne prouve pas à elle seule que LastPass peut lire le coffre de chaque utilisateur."
      }
    },
    sources: [
      {
        "label": "Zero-knowledge security model",
        "labelFr": "Modèle de sécurité zero-knowledge",
        "url": "https://www.lastpass.com/security/zero-knowledge-security"
      },
      {
        "label": "Plans and pricing",
        "labelFr": "Offres et tarifs",
        "url": "https://www.lastpass.com/pricing"
      }
    ],
    price: "Personal plans: see official pricing",
    priceFr: "Offres personnelles : voir les tarifs officiels",
    encryption: "AES-256 + PBKDF2-SHA256",
    storageType: "LastPass-hosted encrypted sync",
    storageTypeFr: "Synchronisation chiffrée hébergée par LastPass",
    authMethod: "Email + Master Password",
    authMethodFr: "E-mail + Mot de passe maître",
    openSource: false,
    auditable: false,
    pros: [
      "Browser autofill",
      "Password sharing",
      "Emergency access on eligible plans"
    ],
    prosFr: [
      "Remplissage automatique dans le navigateur",
      "Partage de mots de passe",
      "Accès d'urgence selon l'offre"
    ],
    cons: [
      "LastPass service for cloud sync",
      "Plan limits vary by device and feature",
      "Keep export and recovery settings under review"
    ],

    consFr: [
      "Service LastPass pour la synchronisation cloud",
      "Limites variables selon les appareils et les fonctions",
      "Vérifier les exports et la configuration de récupération"
    ],

    migrationSteps: [
    "Click the LastPass extension icon.",
    "Go to Account Options > Advanced > Export.",
    "Select LastPass CSV File.",
    "Save the CSV file securely.",
    "Import the CSV file in VaultKeepR."],

    migrationStepsFr: [
    "Cliquez sur l'extension LastPass.",
    "Allez dans Options du compte > Avancé > Exporter.",
    "Sélectionnez Fichier CSV LastPass.",
    "Enregistrez le fichier sur votre appareil.",
    "Importez-le dans l'interface VaultKeepR."]

  },
  protonpass: {
    slug: "protonpass",
    comparisonKind: "password-manager",
    name: "Proton Pass",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256-GCM + clé de compte protégée par bcrypt",
    comparison: {
      "en": {
        "security": "Proton Pass documents AES-256-GCM for vault items. Its published account-key model uses bcrypt-derived protection for the user key, with separate vault and item keys. It should not be described as a PBKDF2-only password manager.",
        "storage": "Proton Pass stores encrypted vault data on Proton's service after client-side encryption. Proton publishes its end-to-end encryption model and open-source apps. Hosted storage does not by itself mean the provider holds plaintext decryption keys.",
        "access": "Access is tied to a Proton Account. Account login, vault unlocking, sharing, and recovery have distinct roles. Compare the settings enabled on your account rather than assuming that an email reset automatically restores encrypted data."
      },
      "fr": {
        "security": "Proton Pass documente AES-256-GCM pour les éléments du coffre. Son modèle publié de clé de compte utilise une protection dérivée par bcrypt pour la clé utilisateur, avec des clés de coffre et d'élément distinctes. Ce n'est pas un gestionnaire reposant uniquement sur PBKDF2.",
        "storage": "Proton Pass conserve les données chiffrées du coffre sur le service Proton après chiffrement dans le client. Proton publie son modèle de chiffrement de bout en bout et le code de ses applications. Un hébergement distant ne signifie pas à lui seul que le fournisseur détient les clés de déchiffrement en clair.",
        "access": "L'accès dépend d'un compte Proton. La connexion au compte, le déverrouillage du coffre, le partage et la récupération ont des rôles distincts. Comparez les paramètres activés sur votre compte plutôt que de supposer qu'une réinitialisation par e-mail restaure automatiquement les données chiffrées."
      }
    },
    sources: [
      {
        "label": "Proton Pass encryption model",
        "labelFr": "Modèle de chiffrement Proton Pass",
        "url": "https://proton.me/blog/proton-pass-security-model"
      },
      {
        "label": "Security and open-source apps",
        "labelFr": "Sécurité et applications open source",
        "url": "https://proton.me/pass/security"
      },
      {
        "label": "Export formats",
        "labelFr": "Formats d'export",
        "url": "https://proton.me/support/pass-export"
      },
      {
        "label": "Plans and pricing",
        "labelFr": "Offres et tarifs",
        "url": "https://proton.me/pass/pricing"
      }
    ],
    price: "Free; paid Plus and Family plans",
    priceFr: "Gratuit ; offres Plus et Family payantes",
    encryption: "AES-256-GCM + bcrypt-protected account key",
    storageType: "Proton-hosted encrypted vaults",
    storageTypeFr: "Coffres chiffrés hébergés par Proton",
    authMethod: "Proton Account (Email/Password)",
    authMethodFr: "Compte Proton (E-mail/MDP)",
    openSource: true,
    auditable: true,
    pros: [
      "Open-source apps",
      "Integrated email aliases",
      "Free plan with unlimited logins and devices"
    ],
    prosFr: [
      "Applications open source",
      "Alias e-mail intégrés",
      "Offre gratuite avec identifiants et appareils illimités"
    ],
    cons: [
      "Proton Account for access and sync",
      "Proton service for remote availability",
      "Feature limits depend on the plan"
    ],

    consFr: [
      "Compte Proton pour l'accès et la synchronisation",
      "Service Proton pour la disponibilité distante",
      "Limites fonctionnelles selon l'offre"
    ],

    migrationSteps: [
      "Export from the Proton Pass extension, web app, or supported desktop app.",
      "Choose an unencrypted ZIP export and extract its JSON file on your device. Do not import the ZIP archive itself as a password-vault file.",
      "Import that JSON file in VaultKeepR and check the transferred entries, then delete the extracted JSON file. CSV is an alternative for the fields it includes."
    ],

    migrationStepsFr: [
      "Exportez depuis l'extension Proton Pass, l'application web ou une application de bureau compatible.",
      "Choisissez un export ZIP non chiffré et extrayez son fichier JSON sur votre appareil. N'importez pas directement l'archive ZIP comme fichier de coffre.",
      "Importez ce fichier JSON dans VaultKeepR et vérifiez les entrées transférées, puis supprimez le fichier JSON extrait. Le CSV est une alternative pour les champs qu'il contient."
    ]

  },
  dashlane: {
    slug: "dashlane",
    comparisonKind: "password-manager",
    name: "Dashlane",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256 + Argon2 (modèle avec mot de passe)",
    comparison: {
      "en": {
        "security": "Dashlane documents AES-256 vault encryption and Argon2 for its password-based model. Passwordless and SSO accounts use different access paths. A comparison must distinguish the login model instead of assigning PBKDF2 to every Dashlane user.",
        "storage": "Dashlane synchronizes encrypted vault data through its hosted service. Its published design separates client-side vault encryption from service authentication. Hosted sync has availability dependencies, but does not establish provider access to plaintext.",
        "access": "Dashlane's master-password, passwordless, and enterprise SSO models are not interchangeable. Check which one your account uses and how a new device is authorized. Dashlane publishes application code for review; source availability is not the same as an unrestricted open-source license or a reproducible build."
      },
      "fr": {
        "security": "Dashlane documente AES-256 pour le chiffrement du coffre et Argon2 pour son modèle avec mot de passe. Les comptes sans mot de passe et SSO suivent d'autres parcours d'accès. Un comparatif doit distinguer le modèle de connexion au lieu d'attribuer PBKDF2 à tous les utilisateurs Dashlane.",
        "storage": "Dashlane synchronise les données chiffrées du coffre via son service hébergé. Son modèle publié distingue le chiffrement local du coffre et l'authentification auprès du service. La synchronisation hébergée dépend de la disponibilité du service, mais ne démontre pas un accès du fournisseur aux données en clair.",
        "access": "Les modèles Dashlane avec mot de passe maître, sans mot de passe et SSO d'entreprise ne sont pas interchangeables. Vérifiez celui de votre compte et l'autorisation d'un nouvel appareil. Dashlane publie du code d'applications pour examen ; cette disponibilité ne vaut pas licence open source sans restriction ni build reproductible."
      }
    },
    sources: [
      {
        "label": "Vault security model",
        "labelFr": "Modèle de sécurité du coffre",
        "url": "https://dashlane.com/blog/how-dashlane-protects-your-data"
      },
      {
        "label": "Application source repositories",
        "labelFr": "Dépôts du code des applications",
        "url": "https://www.dashlane.com/developers"
      },
      {
        "label": "Published code and license limits",
        "labelFr": "Code publié et limites de licence",
        "url": "https://www.dashlane.com/blog/mobile-code-now-publicly-available"
      },
      {
        "label": "Personal plans",
        "labelFr": "Offres personnelles",
        "url": "https://www.dashlane.com/pricing-personal"
      }
    ],
    price: "Paid plans (see official personal pricing)",
    priceFr: "Offres payantes (voir les tarifs personnels officiels)",
    encryption: "AES-256 + Argon2 (password-based model)",
    storageType: "Dashlane-hosted encrypted sync",
    storageTypeFr: "Synchronisation chiffrée hébergée par Dashlane",
    authMethod: "Master password / passwordless / SSO (model-dependent)",
    authMethodFr: "Mot de passe maître / sans mot de passe / SSO (selon le modèle)",
    openSource: false,
    auditable: true,
    pros: [
      "Published application source for review",
      "Password and passkey support",
      "Personal and business plans"
    ],
    prosFr: [
      "Code d'applications publié pour examen",
      "Mots de passe et passkeys",
      "Offres personnelles et professionnelles"
    ],

    cons: [
      "Hosted service for sync",
      "Published application code has license and build limitations",
      "Login and recovery differ between master-password and SSO models"
    ],

    consFr: [
      "Service hébergé pour la synchronisation",
      "Limites de licence et de build du code d'applications publié",
      "Connexion et récupération différentes entre mot de passe maître et SSO"
    ],

    migrationSteps: [
    "Open the Dashlane extension or web app.",
    "Go to Settings > Export Data.",
    "Select CSV format.",
    "Confirm password and download.",
    "Import it in VaultKeepR."],

    migrationStepsFr: [
    "Accédez aux Paramètres de Dashlane.",
    "Sélectionnez Exporter les données.",
    "Choisissez le format CSV.",
    "Validez pour télécharger le fichier.",
    "Importez le document CSV dans VaultKeepR."]

  },
  keepass: {
    slug: "keepass",
    comparisonKind: "password-manager",
    name: "KeePass",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256 / ChaCha20 ; AES-KDF / Argon2 (selon la base)",
    comparison: {
      "en": {
        "security": "KeePass supports AES-KDF and, in KeePass 2.x, Argon2d and Argon2id. AES-256 and ChaCha20 protect supported database formats. Available combinations depend on the database version, client, and settings; KeePass should not be described as a PBKDF2-only service.",
        "storage": "KeePass stores an encrypted database as a local .kdbx file. You choose where the file lives and whether to copy or synchronize it through another service. KeePass does not require a vendor-hosted vault; protect the database copies and any separate key file.",
        "access": "A KeePass database can use a master password, a key file, or a combination supported by the client. An email account is not required to unlock a local database. Losing the required key material without a usable backup can leave the database inaccessible."
      },
      "fr": {
        "security": "KeePass propose AES-KDF et, dans KeePass 2.x, Argon2d et Argon2id. AES-256 et ChaCha20 protègent les formats de base compatibles. Les combinaisons disponibles dépendent de la version de la base, du client et des paramètres ; KeePass n'est pas un service reposant uniquement sur PBKDF2.",
        "storage": "KeePass conserve une base chiffrée dans un fichier local .kdbx. Vous choisissez son emplacement et, si nécessaire, un service pour le copier ou le synchroniser. KeePass n'impose pas de coffre hébergé par l'éditeur ; protégez les copies de la base et tout fichier clé distinct.",
        "access": "Une base KeePass peut utiliser un mot de passe maître, un fichier clé ou une combinaison prise en charge par le client. Un compte e-mail n'est pas nécessaire pour déverrouiller une base locale. La perte des clés requises sans sauvegarde utilisable peut rendre la base inaccessible."
      }
    },
    sources: [
      {
        "label": "Database encryption and KDF support",
        "labelFr": "Chiffrement de la base et KDF compatibles",
        "url": "https://keepass.info/help/base/security.html"
      },
      {
        "label": "Import and export formats",
        "labelFr": "Formats d'import et d'export",
        "url": "https://keepass.info/help/base/importexport.html"
      }
    ],
    price: "Free (Open-source)",
    priceFr: "Gratuit (Open-source)",
    encryption: "AES-256 / ChaCha20; AES-KDF / Argon2 (database-dependent)",
    storageType: "Local file (.kdbx)",
    storageTypeFr: "Fichier local (.kdbx)",
    authMethod: "Master Password / Key File",
    authMethodFr: "Mot de passe / Fichier clé",
    openSource: true,
    auditable: true,
    pros: [
      "Local encrypted database",
      "Configurable database encryption and KDF",
      "Open-source code"
    ],
    prosFr: [
      "Base locale chiffrée",
      "Chiffrement et KDF configurables dans la base",
      "Code open source"
    ],

    cons: [
      "You manage database copies and synchronization",
      "Client compatibility depends on the database format",
      "Keep the password and any key file backed up separately"
    ],

    consFr: [
      "Copies et synchronisation de la base à gérer",
      "Compatibilité des clients selon le format de la base",
      "Conserver le mot de passe et tout fichier clé séparément"
    ],

    migrationSteps: [
      "Open and unlock the database in KeePass 2.x.",
      "Use File > Export and select KeePass XML (2.x). The encrypted .kdbx database is not the import file.",
      "Import the XML file in VaultKeepR and check the transferred entries."],

    migrationStepsFr: [
      "Ouvrez et déverrouillez la base dans KeePass 2.x.",
      "Utilisez Fichier > Exporter et choisissez KeePass XML (2.x). La base chiffrée .kdbx n'est pas le fichier à importer.",
      "Importez le fichier XML dans VaultKeepR et vérifiez les entrées transférées."]

  },
  "google-password-manager": {
    slug: "google-password-manager",
    comparisonKind: "password-manager",
    name: "Google Password Manager",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "Chiffrement géré par le compte ou sur l'appareil (selon les paramètres)",
    comparison: {
      "en": {
        "security": "Google distinguishes account-managed encryption from optional on-device encryption. These modes give the unlocking key different custody and recovery properties. Check which mode is enabled rather than assuming that every Google Password Manager setup has the same encryption model.",
        "storage": "Chrome can store passwords locally on a device or in a Google Account for cross-device use. Those are different storage choices. Account-based synchronization depends on Google's service, while a local-only copy needs its own backup plan.",
        "access": "Local Chrome storage does not require being signed in to a Google Account. Account-based storage does. With on-device encryption, unlocking and recovery depend on the configured Google password or eligible device screen lock."
      },
      "fr": {
        "security": "Google distingue le chiffrement géré par le compte du chiffrement optionnel sur l'appareil. Ces modes n'ont pas les mêmes propriétés de contrôle des clés et de récupération. Vérifiez le mode activé plutôt que de supposer que toutes les configurations Google Password Manager ont le même modèle de chiffrement.",
        "storage": "Chrome peut conserver les mots de passe localement sur l'appareil ou dans un compte Google pour les utiliser sur plusieurs appareils. Ce sont deux choix de stockage distincts. La synchronisation liée au compte dépend du service Google ; une copie uniquement locale a besoin de sa propre sauvegarde.",
        "access": "Le stockage local de Chrome n'exige pas de connexion à un compte Google, contrairement au stockage lié au compte. Avec le chiffrement sur l'appareil, le déverrouillage et la récupération dépendent du mot de passe Google ou du verrouillage d'écran compatible configuré."
      }
    },
    sources: [
      {
        "label": "On-device encryption",
        "labelFr": "Chiffrement sur l'appareil",
        "url": "https://support.google.com/accounts/answer/11350823?hl=en"
      },
      {
        "label": "Local and account storage in Chrome",
        "labelFr": "Stockage local et lié au compte dans Chrome",
        "url": "https://support.google.com/accounts/answer/95606?hl=en"
      }
    ],
    price: "Included with Chrome / Android",
    priceFr: "Inclus dans Chrome / Android",
    encryption: "Account-managed or on-device encryption (setting-dependent)",
    storageType: "Local device / Google Account sync",
    storageTypeFr: "Appareil local / synchronisation du compte Google",
    authMethod: "Device unlock / Google Account (mode-dependent)",
    authMethodFr: "Déverrouillage de l'appareil / compte Google (selon le mode)",
    openSource: false,
    auditable: false,
    pros: [
      "Built into Chrome and Android",
      "Local or Google Account storage",
      "Password and passkey support"
    ],
    prosFr: [
      "Intégré à Chrome et Android",
      "Stockage local ou dans le compte Google",
      "Mots de passe et passkeys"
    ],

    cons: [
      "Google Account needed for account-based sync",
      "Key custody differs between encryption modes",
      "Check export and device compatibility before switching"
    ],

    consFr: [
      "Compte Google nécessaire pour la synchronisation liée au compte",
      "Contrôle des clés différent selon le mode de chiffrement",
      "Vérifier les exports et la compatibilité des appareils avant de changer"
    ],

    migrationSteps: [
    "Open Chrome and go to Settings > Autofill and Passwords.",
    "Click Google Password Manager.",
    "Go to Settings > Export Passwords.",
    "Confirm device lock and save CSV.",
    "Import CSV in VaultKeepR."],

    migrationStepsFr: [
    "Ouvrez Google Chrome > Paramètres > Saisie automatique.",
    "Cliquez sur Gestionnaire de mots de passe.",
    "Allez dans Paramètres > Exporter les mots de passe.",
    "Enregistrez le fichier CSV après authentification.",
    "Importez le CSV dans VaultKeepR."]

  },
  "apple-keychain": {
    slug: "apple-keychain",
    comparisonKind: "password-manager",
    name: "Apple Keychain (iCloud)",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256-GCM en local ; synchronisation iCloud Keychain chiffrée de bout en bout",
    comparison: {
      "en": {
        "security": "Apple documents AES-256-GCM protection for local keychain items and end-to-end encryption for iCloud Keychain synchronization. This is not a generic master-password PBKDF2 vault. Keychain protection and unlock requirements depend on the operating system and item class.",
        "storage": "Keychain items live on supported devices, with optional synchronization through Apple's servers. iCloud Keychain synchronization is end-to-end encrypted. Its separate recovery service should not be treated as proof that Apple can read the passwords it syncs.",
        "access": "Device passcodes and supported biometrics control local access. An Apple Account is used for iCloud Keychain sync and recovery. Check the recovery prerequisites and support on the platforms you plan to use."
      },
      "fr": {
        "security": "Apple documente AES-256-GCM pour les éléments du trousseau local et le chiffrement de bout en bout pour la synchronisation iCloud Keychain. Ce n'est pas un coffre générique avec mot de passe maître et PBKDF2. La protection du trousseau et les conditions de déverrouillage dépendent du système et de la classe de l'élément.",
        "storage": "Les éléments du trousseau résident sur les appareils compatibles, avec une synchronisation optionnelle via les serveurs Apple. Cette synchronisation iCloud Keychain est chiffrée de bout en bout. Le service de récupération distinct ne prouve pas qu'Apple peut lire les mots de passe synchronisés.",
        "access": "Le code de l'appareil et la biométrie compatible contrôlent l'accès local. Un compte Apple sert à la synchronisation et à la récupération iCloud Keychain. Vérifiez les prérequis de récupération et la prise en charge des plateformes que vous comptez utiliser."
      }
    },
    sources: [
      {
        "label": "iCloud Keychain security",
        "labelFr": "Sécurité d'iCloud Keychain",
        "url": "https://support.apple.com/guide/security/icloud-keychain-security-overview-sec1c89c6f3b/web"
      },
      {
        "label": "Local keychain data protection",
        "labelFr": "Protection des données du trousseau local",
        "url": "https://support.apple.com/guide/security/keychain-data-protection-secb0694df1a/web"
      }
    ],
    price: "Included with supported Apple devices",
    priceFr: "Inclus avec les appareils Apple compatibles",
    encryption: "AES-256-GCM locally; end-to-end encrypted iCloud Keychain sync",
    storageType: "Device keychain / encrypted iCloud Keychain sync",
    storageTypeFr: "Trousseau de l'appareil / synchronisation iCloud Keychain chiffrée",
    authMethod: "Device passcode / Face ID / Touch ID; Apple Account for iCloud",
    authMethodFr: "Code de l'appareil / Face ID / Touch ID ; compte Apple pour iCloud",
    openSource: false,
    auditable: false,
    pros: [
      "Native Apple password and passkey integration",
      "End-to-end encrypted iCloud Keychain sync",
      "Device biometric unlock"
    ],

    prosFr: [
      "Intégration native des mots de passe et passkeys sur Apple",
      "Synchronisation iCloud Keychain chiffrée de bout en bout",
      "Déverrouillage biométrique de l'appareil"
    ],

    cons: [
      "Apple Account for iCloud sync",
      "Platform support differs outside Apple devices",
      "Review keychain recovery before replacing your devices"
    ],

    consFr: [
      "Compte Apple pour la synchronisation iCloud",
      "Prise en charge différente hors des appareils Apple",
      "Vérifier la récupération du trousseau avant de remplacer ses appareils"
    ],

    migrationSteps: [
    "On Mac, open System Settings > Passwords.",
    "Click the three-dots icon and choose Export All Passwords.",
    "Confirm password and export as CSV.",
    "Import the CSV file into VaultKeepR."],

    migrationStepsFr: [
    "Sur Mac, ouvrez Réglages Système > Mots de passe.",
    "Cliquez sur l'icône options (trois points) > Exporter tous les mots de passe.",
    "Validez avec FaceID/code et enregistrez le CSV.",
    "Importez le fichier CSV dans VaultKeepR."]

  },
  nordpass: {
    slug: "nordpass",
    comparisonKind: "password-manager",
    name: "NordPass",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "XChaCha20-Poly1305 + Argon2id",
    comparison: {
      "en": {
        "security": "NordPass documents XChaCha20-based vault protection and Argon2id when deriving a master key from the master password. It also uses separate keys for vault data and sharing. Argon2id is therefore not a VaultKeepR-only feature, and NordPass should not be labeled PBKDF2-only.",
        "storage": "NordPass hosts encrypted vaults on AWS. Its published model derives and uses decryption keys on the device. The hosted service and account are availability dependencies, not evidence of routine provider access to plaintext.",
        "access": "NordPass uses an account and, in its password-based model, a master password to unlock local key material. Biometric and business recovery options depend on the client and configuration. Review those options together with your plan's device limits."
      },
      "fr": {
        "security": "NordPass documente une protection du coffre fondée sur XChaCha20 et Argon2id pour dériver une clé maîtresse à partir du mot de passe maître. Des clés distinctes servent aux données du coffre et au partage. Argon2id n'est donc pas exclusif à VaultKeepR, et NordPass ne doit pas être décrit comme reposant uniquement sur PBKDF2.",
        "storage": "NordPass héberge les coffres chiffrés sur AWS. Son modèle publié dérive et utilise les clés de déchiffrement sur l'appareil. Le service hébergé et le compte sont des dépendances de disponibilité, pas la preuve d'un accès habituel du fournisseur aux données en clair.",
        "access": "NordPass utilise un compte et, dans son modèle avec mot de passe, un mot de passe maître pour déverrouiller les clés locales. Les options biométriques et de récupération professionnelle dépendent du client et de la configuration. Vérifiez-les avec les limites d'appareils de votre offre."
      }
    },
    sources: [
      {
        "label": "Encryption and hosting",
        "labelFr": "Chiffrement et hébergement",
        "url": "https://nordpass.com/security/"
      },
      {
        "label": "Plans and device limits",
        "labelFr": "Offres et limites d'appareils",
        "url": "https://nordpass.com/plans/"
      }
    ],
    price: "Free; paid Premium and Family plans",
    priceFr: "Gratuit ; offres Premium et Family payantes",
    encryption: "XChaCha20-Poly1305 + Argon2id",
    storageType: "NordPass-hosted encrypted vaults (AWS)",
    storageTypeFr: "Coffres chiffrés hébergés par NordPass (AWS)",
    authMethod: "Email + Master Password",
    authMethodFr: "E-mail + Mot de passe maître",
    openSource: false,
    auditable: false,
    pros: [
      "XChaCha20 vault encryption",
      "Argon2id password-based derivation",
      "Browser and mobile autofill"
    ],
    prosFr: [
      "Chiffrement du coffre en XChaCha20",
      "Dérivation avec mot de passe par Argon2id",
      "Remplissage automatique navigateur et mobile"
    ],

    cons: [
      "NordPass account for access and sync",
      "Hosted service for remote availability",
      "Multiple-device access and extras depend on the plan"
    ],

    consFr: [
      "Compte NordPass pour l'accès et la synchronisation",
      "Service hébergé pour la disponibilité distante",
      "Accès multi-appareil et options selon l'offre"
    ],

    migrationSteps: [
    "Open NordPass desktop app.",
    "Go to Settings > Export.",
    "Enter Master Password and choose CSV format.",
    "Save the file.",
    "Drag and drop into VaultKeepR import."],

    migrationStepsFr: [
    "Ouvrez NordPass.",
    "Allez dans Paramètres > Exporter.",
    "Saisissez votre mot de passe et choisissez le format CSV.",
    "Enregistrez le fichier.",
    "Importez le fichier dans VaultKeepR."]

  },
  vaultwarden: {
    slug: "vaultwarden",
    comparisonKind: "password-manager",
    name: "Vaultwarden",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "Chiffrement du client Bitwarden (KDF choisie dans le compte)",
    comparison: {
      "en": {
        "security": "Vaultwarden implements a server API used by Bitwarden clients; it is not a separate universal vault cipher. Password-based encryption and the selected KDF belong to the client and account configuration. Check client compatibility before changing cryptographic settings.",
        "storage": "Vaultwarden is self-hosted, so its operator chooses the server and manages database and attachment backups. It is not necessarily hosted on a particular cloud provider or limited to a single database setup. Self-hosting still needs updates, HTTPS, and an availability plan.",
        "access": "Users unlock their vaults through compatible Bitwarden clients. A server administrator token is not the ordinary user's vault-unlocking method. Server administration, user authentication, and possession of vault decryption keys are different responsibilities."
      },
      "fr": {
        "security": "Vaultwarden implémente une API serveur utilisée par les clients Bitwarden ; ce n'est pas un chiffrement de coffre distinct et universel. Le chiffrement avec mot de passe et la KDF choisie dépendent du client et de la configuration du compte. Vérifiez la compatibilité du client avant de changer les paramètres cryptographiques.",
        "storage": "Vaultwarden est auto-hébergé : l'exploitant choisit le serveur et gère les sauvegardes de la base et des pièces jointes. Il n'est pas nécessairement lié à un fournisseur cloud précis ni à une configuration unique de base de données. L'auto-hébergement exige encore des mises à jour, HTTPS et un plan de disponibilité.",
        "access": "Les utilisateurs déverrouillent leur coffre dans les clients Bitwarden compatibles. Le jeton d'administration du serveur n'est pas la méthode normale de déverrouillage du coffre utilisateur. Administration serveur, authentification et possession des clés de déchiffrement sont des responsabilités différentes."
      }
    },
    sources: [
      {
        "label": "Vaultwarden scope and clients",
        "labelFr": "Périmètre et clients Vaultwarden",
        "url": "https://github.com/dani-garcia/vaultwarden"
      },
      {
        "label": "Project README",
        "labelFr": "README du projet",
        "url": "https://raw.githubusercontent.com/dani-garcia/vaultwarden/main/README.md"
      },
      {
        "label": "Server backup requirements",
        "labelFr": "Prérequis des sauvegardes serveur",
        "url": "https://github.com/dani-garcia/vaultwarden/wiki/Backing-up-your-vault"
      },
      {
        "label": "Bitwarden client exports",
        "labelFr": "Exports des clients Bitwarden",
        "url": "https://bitwarden.com/help/export-your-data/"
      }
    ],
    price: "Free (self-hosted)",
    priceFr: "Gratuit (auto-hébergé)",
    encryption: "Bitwarden client encryption (account KDF setting)",
    storageType: "Self-hosted Bitwarden-compatible server",
    storageTypeFr: "Serveur compatible Bitwarden auto-hébergé",
    authMethod: "Bitwarden clients: email + master password (options vary)",
    authMethodFr: "Clients Bitwarden : e-mail + mot de passe maître (options variables)",
    openSource: true,
    auditable: true,
    pros: [
      "Open-source Rust server",
      "Works with Bitwarden clients",
      "Operator chooses hosting and backups"
    ],

    prosFr: [
      "Serveur Rust open source",
      "Fonctionne avec les clients Bitwarden",
      "Hébergement et sauvegardes choisis par l'exploitant"
    ],

    cons: [
      "Server updates and HTTPS to maintain",
      "Operator responsible for backups and uptime",
      "Independent project, not the official Bitwarden server"
    ],

    consFr: [
      "Mises à jour serveur et HTTPS à maintenir",
      "Sauvegardes et disponibilité à la charge de l'exploitant",
      "Projet indépendant, distinct du serveur officiel Bitwarden"
    ],

    migrationSteps: [
      "Open the Bitwarden client connected to your Vaultwarden instance and unlock the vault.",
      "Export the vault as unencrypted JSON using that client.",
      "Import the unencrypted JSON file in VaultKeepR and check the transferred entries. The server database is not a password-vault import file."
    ],

    extraMigrateSectionEn: {
      "title": "Vaultwarden backups and password exports",
      "body": "A server backup and a password-manager export serve different purposes. Follow Vaultwarden's backup documentation for a consistent copy of its database, attachments, and configuration. To move credentials to VaultKeepR, unlock a compatible Bitwarden client, export unencrypted JSON, and import it on a trusted device. Verify the entries before removing the export."
    },
    extraMigrateSectionFr: {
      "title": "Sauvegardes Vaultwarden et exports de mots de passe",
      "body": "Une sauvegarde du serveur et un export de gestionnaire ne servent pas au même usage. Suivez la documentation de sauvegarde Vaultwarden pour copier sa base, ses pièces jointes et sa configuration de façon cohérente. Pour transférer les accès vers VaultKeepR, déverrouillez un client Bitwarden compatible, exportez en JSON non chiffré et importez sur un appareil de confiance. Vérifiez les entrées avant de supprimer l'export."
    },
    migrationStepsFr: [
      "Ouvrez le client Bitwarden connecté à votre instance Vaultwarden et déverrouillez le coffre.",
      "Exportez le coffre en JSON non chiffré depuis ce client.",
      "Importez le fichier JSON non chiffré dans VaultKeepR et vérifiez les entrées transférées. La base du serveur n'est pas un fichier d'import de coffre."
    ]

  },
  keeper: {
    slug: "keeper",
    comparisonKind: "password-manager",
    name: "Keeper",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256 ; PBKDF2 avec connexion par mot de passe maître",
    comparison: {
      "en": {
        "security": "Keeper uses client-generated AES-256 keys for vault records. Its master-password model uses PBKDF2, while SSO and passwordless models use different key-unlocking arrangements. The consumer master-password model should not be generalized to every enterprise deployment.",
        "storage": "Keeper hosts encrypted vault data in AWS regions. Encryption and decryption of record contents take place on the client under its published model. Region, plan, and administrator policies affect storage and offline-cache choices.",
        "access": "Personal and family users can use a master password and supported biometrics. Enterprise SSO follows a different device-key model. Review the actual account type and recovery policies instead of assuming a single email-reset workflow."
      },
      "fr": {
        "security": "Keeper utilise des clés AES-256 générées dans le client pour les éléments du coffre. Son modèle avec mot de passe maître utilise PBKDF2 ; les modèles SSO et sans mot de passe déverrouillent les clés autrement. Le modèle individuel avec mot de passe maître ne doit pas être généralisé à tous les déploiements d'entreprise.",
        "storage": "Keeper héberge les coffres chiffrés dans des régions AWS. Selon son modèle publié, le chiffrement et le déchiffrement des éléments ont lieu dans le client. La région, l'offre et les politiques d'administration influencent le stockage et le cache hors ligne.",
        "access": "Les utilisateurs individuels et familiaux peuvent utiliser un mot de passe maître et la biométrie compatible. Le SSO d'entreprise suit un modèle de clés d'appareil différent. Vérifiez le type de compte et ses règles de récupération au lieu de supposer un parcours unique de réinitialisation par e-mail."
      }
    },
    sources: [
      {
        "label": "Encryption and login models",
        "labelFr": "Modèles de chiffrement et de connexion",
        "url": "https://www.keepersecurity.com/security.html"
      },
      {
        "label": "Personal and Family plans",
        "labelFr": "Offres Personal et Family",
        "url": "https://www.keepersecurity.com/pricing/personal-and-family.html"
      }
    ],
    price: "Paid Personal and Family plans (see official pricing)",
    priceFr: "Offres Personal et Family payantes (voir les tarifs officiels)",
    encryption: "AES-256; PBKDF2 for master-password login",
    storageType: "Centralized AWS Cloud",
    storageTypeFr: "Cloud AWS Centralisé",
    authMethod: "Master password / biometrics / SSO (plan-dependent)",
    authMethodFr: "Mot de passe maître / biométrie / SSO (selon l'offre)",
    openSource: false,
    auditable: false,
    pros: [
      "Personal, family, and enterprise plans",
      "Encrypted record sharing",
      "Enterprise administration controls"
    ],

    prosFr: [
      "Offres individuelles, familiales et d'entreprise",
      "Partage d'éléments chiffrés",
      "Contrôles d'administration d'entreprise"
    ],

    cons: [
      "Hosted service for sync",
      "Plan-specific access and recovery models",
      "Review paid add-ons separately from the base plan"
    ],

    consFr: [
      "Service hébergé pour la synchronisation",
      "Modèles d'accès et de récupération selon l'offre",
      "Vérifier les options payantes distinctes de l'offre de base"
    ],
    seoTitle: "Keeper Alternatives — Best Secure Password Manager 2026",
    seoTitleFr:
    "Alternatives à Keeper — Meilleur gestionnaire de mots de passe sécurisé 2026",
    extraCompareSectionEn: {
      "title": "Personal vaults and enterprise administration",
      "body": "Keeper's Personal and Family plans and its enterprise SSO deployments have different access and administration models. Match the comparison to the account you actually use. A personal VaultKeepR vault should not be presented as a replacement for a complete enterprise access-management deployment."
    },
    extraCompareSectionFr: {
      "title": "Coffres personnels et administration d'entreprise",
      "body": "Les offres Personal et Family de Keeper et ses déploiements SSO d'entreprise n'ont pas les mêmes modèles d'accès et d'administration. Comparez le compte que vous utilisez réellement. Un coffre personnel VaultKeepR ne doit pas être présenté comme le remplacement d'un déploiement complet de gestion des accès d'entreprise."
    },
    migrationSteps: [
    "Open Keeper Desktop app.",
    "Select Settings > Export.",
    "Choose CSV format.",
    "Enter master password to download.",
    "Upload into VaultKeepR Settings."],

    migrationStepsFr: [
    "Ouvrez Keeper Desktop.",
    "Sélectionnez Paramètres > Exporter.",
    "Choisissez le format CSV.",
    "Validez avec votre mot de passe.",
    "Importez dans l'onglet Paramètres de VaultKeepR."]

  },
  roboform: {
    slug: "roboform",
    comparisonKind: "password-manager",
    name: "RoboForm",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256 + PBKDF2-SHA256",
    comparison: {
      "en": {
        "security": "RoboForm documents AES-256 encryption with PBKDF2-SHA256 for its password-based model. It states that decryption occurs on the device. Master-password strength and the configured derivation cost remain relevant to offline guessing.",
        "storage": "RoboForm maintains an encrypted local vault copy, with cloud backup, synchronization, and local-only options depending on the plan and settings. These choices affect availability; they should not be collapsed into a claim that every vault is held only on one server.",
        "access": "RoboForm uses an account and master password, with additional unlock and two-factor options depending on the client. Emergency access and other recovery-related features must be checked against the chosen plan and configuration."
      },
      "fr": {
        "security": "RoboForm documente AES-256 et PBKDF2-SHA256 pour son modèle avec mot de passe. Il précise que le déchiffrement a lieu sur l'appareil. La force du mot de passe maître et le coût de dérivation configuré restent pertinents face aux essais hors ligne.",
        "storage": "RoboForm conserve une copie locale chiffrée du coffre ; sauvegarde cloud, synchronisation et mode uniquement local dépendent de l'offre et des paramètres. Ces choix influencent la disponibilité et ne doivent pas devenir l'affirmation que chaque coffre réside seulement sur un serveur.",
        "access": "RoboForm utilise un compte et un mot de passe maître, avec des options de déverrouillage et de double authentification selon le client. L'accès d'urgence et les autres fonctions liées à la récupération doivent être vérifiés pour l'offre et la configuration choisies."
      }
    },
    sources: [
      {
        "label": "Encryption and client-side decryption",
        "labelFr": "Chiffrement et déchiffrement dans le client",
        "url": "https://www.roboform.com/security"
      },
      {
        "label": "Security whitepaper",
        "labelFr": "Livre blanc de sécurité",
        "url": "https://www.roboform.com/pdf/RoboForm_Security_White_Paper.pdf"
      },
      {
        "label": "Personal plans",
        "labelFr": "Offres personnelles",
        "url": "https://www.roboform.com/pricing-personal"
      }
    ],
    price: "Free (one device); paid Premium and Family plans",
    priceFr: "Gratuit (un appareil) ; offres Premium et Family payantes",
    encryption: "AES-256 + PBKDF2-SHA256",
    storageType: "Local encrypted copy / RoboForm-hosted sync",
    storageTypeFr: "Copie locale chiffrée / synchronisation RoboForm",
    authMethod: "Email + Master Password",
    authMethodFr: "E-mail + Mot de passe maître",
    openSource: false,
    auditable: false,
    pros: [
      "Form filling",
      "Local encrypted vault copy",
      "Individual and family plans"
    ],

    prosFr: [
      "Remplissage de formulaires",
      "Copie locale chiffrée du coffre",
      "Offres individuelles et familiales"
    ],

    cons: [
      "Device and sync limits depend on the plan",
      "Hosted service for cloud sync",
      "Review export contents before switching"
    ],

    consFr: [
      "Limites d'appareils et de synchronisation selon l'offre",
      "Service hébergé pour la synchronisation cloud",
      "Vérifier le contenu de l'export avant de changer"
    ],

    migrationSteps: [
    "Click RoboForm icon > Options > Account > Export.",
    "Select CSV file format.",
    "Save the database export.",
    "Import CSV into VaultKeepR."],

    migrationStepsFr: [
    "Cliquez sur RoboForm > Options > Compte > Exporter.",
    "Sélectionnez le format de fichier CSV.",
    "Enregistrez le document.",
    "Importez le fichier CSV dans VaultKeepR."]

  },
  enpass: {
    slug: "enpass",
    comparisonKind: "password-manager",
    name: "Enpass",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "AES-256 (SQLCipher) + PBKDF2-HMAC-SHA512",
    comparison: {
      "en": {
        "security": "Enpass documents AES-256 through SQLCipher and PBKDF2-HMAC-SHA512 for password-based key derivation. The encrypted database is unlocked on the device. Compare the password, key-file settings, and database parameters rather than assuming a vendor-held decryption key.",
        "storage": "Enpass stores the vault locally. You can choose a supported personal cloud service or WebDAV for encrypted synchronization. That is not a password database hosted by Enpass; the selected storage service and your copies determine remote availability.",
        "access": "A master password unlocks the Enpass vault, with key-file and biometric options depending on the client. Optional license activation and cloud-provider accounts are distinct from vault encryption. Keep the unlocking material and usable backups under your control."
      },
      "fr": {
        "security": "Enpass documente AES-256 via SQLCipher et PBKDF2-HMAC-SHA512 pour la dérivation avec mot de passe. La base chiffrée est déverrouillée sur l'appareil. Comparez le mot de passe, les options de fichier clé et les paramètres de la base plutôt que de supposer une clé de déchiffrement détenue par l'éditeur.",
        "storage": "Enpass conserve le coffre en local. Vous pouvez choisir un cloud personnel compatible ou WebDAV pour la synchronisation chiffrée. Ce n'est pas une base de mots de passe hébergée par Enpass ; le service choisi et vos copies déterminent la disponibilité distante.",
        "access": "Un mot de passe maître déverrouille le coffre Enpass, avec des options de fichier clé et de biométrie selon le client. L'activation d'une licence et les comptes des services cloud sont distincts du chiffrement du coffre. Conservez vos secrets de déverrouillage et des sauvegardes utilisables."
      }
    },
    sources: [
      {
        "label": "Encryption and user-chosen storage",
        "labelFr": "Chiffrement et stockage choisi par l'utilisateur",
        "url": "https://www.enpass.io/security/"
      },
      {
        "label": "Sync security whitepaper",
        "labelFr": "Livre blanc de sécurité de la synchronisation",
        "url": "https://dl.enpass.io/docs/whitepaper/enpass-security-whitepaper.pdf"
      },
      {
        "label": "Current free-plan limits and paid plans",
        "labelFr": "Limites actuelles de l'offre gratuite et offres payantes",
        "url": "https://www.enpass.io/pricing/"
      }
    ],
    price: "Free plan (up to 25 items); paid plans",
    priceFr: "Offre gratuite (jusqu'à 25 éléments) ; offres payantes",
    encryption: "AES-256 (SQLCipher) + PBKDF2-HMAC-SHA512",
    storageType: "Local vault / user-selected cloud or WebDAV",
    storageTypeFr: "Coffre local / cloud choisi par l'utilisateur ou WebDAV",
    authMethod: "Master Password",
    authMethodFr: "Mot de passe maître",
    openSource: false,
    auditable: false,
    pros: [
      "Local vault storage",
      "Choice of sync backend",
      "Encrypted database using SQLCipher"
    ],

    prosFr: [
      "Stockage local du coffre",
      "Choix du service de synchronisation",
      "Base chiffrée avec SQLCipher"
    ],

    cons: [
      "Sync configuration and storage availability to manage",
      "Free-plan item limits",
      "Keep the master password and any key file available"
    ],

    consFr: [
      "Configuration de synchronisation et disponibilité du stockage à gérer",
      "Limites d'éléments dans l'offre gratuite",
      "Conserver le mot de passe maître et tout fichier clé"
    ],

    migrationSteps: [
    "Open Enpass desktop application.",
    "Go to File > Export.",
    "Select CSV format.",
    "Enter master password and save.",
    "Upload CSV into VaultKeepR."],

    migrationStepsFr: [
    "Ouvrez l'application Enpass.",
    "Allez dans Fichier > Exporter.",
    "Sélectionnez le format CSV.",
    "Validez avec votre mot de passe.",
    "Chargez le fichier CSV dans VaultKeepR."]

  },
  "mullvad-vpn": {
    slug: "mullvad-vpn",
    comparisonKind: "vpn",
    name: "Mullvad VPN",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "Chiffrement de tunnel VPN, pas de coffre de mots de passe",
    comparison: {
      "en": {
        "security": "Mullvad VPN encrypts network traffic through a VPN tunnel. Its tunnel algorithms are not password-vault ciphers or vault KDFs. VaultKeepR stores credentials; one product should not be presented as a security upgrade that replaces the other.",
        "storage": "Mullvad operates a VPN network, not a database of your saved website passwords. VPN connectivity and password-vault availability are separate concerns. A password manager can store your account number, but it cannot provide Mullvad's VPN connection.",
        "access": "Mullvad uses a numbered account without a required email address. That account identifies VPN access, not a vault-unlocking secret. Keep the account number available and use a password manager separately for website credentials."
      },
      "fr": {
        "security": "Mullvad VPN chiffre le trafic réseau dans un tunnel VPN. Les algorithmes du tunnel ne sont pas ceux d'un coffre de mots de passe ni de sa KDF. VaultKeepR conserve des identifiants ; un produit ne doit pas être présenté comme une amélioration de sécurité remplaçant l'autre.",
        "storage": "Mullvad exploite un réseau VPN, pas une base de vos mots de passe de sites web. La connexion VPN et la disponibilité d'un coffre sont des questions distinctes. Un gestionnaire peut conserver le numéro du compte, mais ne fournit pas la connexion VPN Mullvad.",
        "access": "Mullvad utilise un compte numéroté sans adresse e-mail obligatoire. Ce compte identifie l'accès VPN, pas un secret de déverrouillage de coffre. Conservez le numéro du compte et utilisez séparément un gestionnaire pour les identifiants des sites."
      }
    },
    sources: [
      {
        "label": "What Mullvad VPN does",
        "labelFr": "Fonctions de Mullvad VPN",
        "url": "https://mullvad.net/en/why-mullvad-vpn"
      },
      {
        "label": "VPN pricing",
        "labelFr": "Tarifs du VPN",
        "url": "https://mullvad.net/en/pricing"
      }
    ],
    price: "€5 / mo",
    priceFr: "5 € / mois",
    encryption: "VPN tunnel encryption, not password-vault encryption",
    storageType: "VPN service, not password-vault storage",
    storageTypeFr: "Service VPN, pas de stockage de coffre de mots de passe",
    authMethod: "Random 16-digit Account Number",
    authMethodFr: "Numéro de compte à 16 chiffres aléatoires",
    openSource: true,
    auditable: true,
    pros: [
      "No account email required",
      "Cash and cryptocurrency payments",
      "VPN apps for desktop and mobile"
    ],

    prosFr: [
      "Pas d'e-mail de compte requis",
      "Paiement en espèces et cryptomonnaies",
      "Applications VPN de bureau et mobiles"
    ],

    cons: [
      "Does not replace a password manager",
      "Account number to retain",
      "VPN access depends on an active account and network connectivity"
    ],

    consFr: [
      "Ne remplace pas un gestionnaire de mots de passe",
      "Numéro de compte à conserver",
      "Accès VPN dépendant d'un compte actif et du réseau"
    ],

    migrationSteps: [
      "Mullvad VPN and a password manager serve different purposes.",
      "Keep Mullvad for VPN access if you need it. There is no password vault to export from Mullvad.",
      "You can save the Mullvad account number manually in a password manager; this does not transfer or replace the VPN service."
    ],

    migrationStepsFr: [
      "Mullvad VPN et un gestionnaire de mots de passe répondent à des besoins différents.",
      "Conservez Mullvad pour l'accès VPN si vous en avez besoin. Mullvad ne fournit pas de coffre de mots de passe à exporter.",
      "Vous pouvez enregistrer manuellement le numéro de compte Mullvad dans un gestionnaire ; cela ne transfère ni ne remplace le service VPN."
    ]

  },
  "trezor-suite": {
    slug: "trezor-suite",
    comparisonKind: "crypto-wallet",
    name: "Trezor Suite",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "Opérations de portefeuille matériel, pas chiffrement de coffre",
    comparison: {
      "en": {
        "security": "Trezor Suite is an interface for a Trezor hardware wallet and crypto operations. A password-vault cipher and KDF comparison is not applicable to that role. Trezor Password Manager was a separate product; its support ended on June 30, 2023.",
        "storage": "Trezor Suite manages crypto accounts, portfolio information, and transactions. It should not be described as a password database synchronized through Google Drive or Dropbox. Those password-storage claims belonged to the separate legacy Trezor Password Manager.",
        "access": "A connected Trezor device approves wallet operations; PIN and passphrase requirements depend on its configuration. These are wallet controls, not VaultKeepR vault-unlocking methods. Adding a password manager does not replace the hardware wallet."
      },
      "fr": {
        "security": "Trezor Suite est une interface de portefeuille matériel Trezor pour les opérations crypto. Un comparatif de chiffrement de coffre et de KDF ne s'applique pas à ce rôle. Trezor Password Manager était un produit distinct, dont le support a pris fin le 30 juin 2023.",
        "storage": "Trezor Suite gère les comptes crypto, les informations du portefeuille et les transactions. Il ne doit pas être décrit comme une base de mots de passe synchronisée via Google Drive ou Dropbox. Ces affirmations de stockage concernaient l'ancien Trezor Password Manager, distinct de Suite.",
        "access": "Un appareil Trezor connecté valide les opérations du portefeuille ; les exigences de PIN et de passphrase dépendent de sa configuration. Ce sont des contrôles de portefeuille, pas des méthodes de déverrouillage de coffre VaultKeepR. Ajouter un gestionnaire de mots de passe ne remplace pas le portefeuille matériel."
      }
    },
    sources: [
      {
        "label": "Trezor Suite's role",
        "labelFr": "Rôle de Trezor Suite",
        "url": "https://trezor.io/trezor-suite"
      },
      {
        "label": "End of Trezor Password Manager support",
        "labelFr": "Fin du support de Trezor Password Manager",
        "url": "https://blog.trezor.io/ending-support-for-trezor-password-manager-23319d16b31c"
      },
      {
        "label": "Legacy password-manager exports",
        "labelFr": "Exports de l'ancien gestionnaire de mots de passe",
        "url": "https://trezor.io/learn/a/trezor-password-manager"
      }
    ],
    price: "See Trezor app and hardware pricing",
    priceFr: "Voir les offres d'application et de matériel Trezor",
    encryption: "Hardware-wallet operations, not password-vault encryption",
    storageType: "Crypto-wallet interface, not a password database",
    storageTypeFr: "Interface de portefeuille crypto, pas base de mots de passe",
    authMethod: "Trezor device for transaction approval",
    authMethodFr: "Appareil Trezor pour valider les transactions",
    openSource: true,
    auditable: true,
    pros: [
      "Trezor hardware-wallet integration",
      "Crypto portfolio and transaction management",
      "Desktop and mobile apps"
    ],

    prosFr: [
      "Intégration des portefeuilles matériels Trezor",
      "Gestion du portefeuille crypto et des transactions",
      "Applications de bureau et mobiles"
    ],

    cons: [
      "Not a password manager",
      "Not the discontinued Trezor Password Manager",
      "Password migration and wallet recovery are separate tasks"
    ],

    consFr: [
      "N'est pas un gestionnaire de mots de passe",
      "Distinct de l'ancien Trezor Password Manager",
      "Migration des mots de passe et récupération du portefeuille distinctes"
    ],

    migrationSteps: [
      "Trezor Suite is a crypto-wallet app, not Trezor Password Manager.",
      "If you used the discontinued Trezor Password Manager, follow its official export guide and use the resulting CSV, not a nonexistent Suite password export.",
      "Check a legacy export's columns and imported entries before relying on it. A password import does not migrate a hardware wallet or recover its funds."
    ],

    migrationStepsFr: [
      "Trezor Suite est une application de portefeuille crypto, distincte de Trezor Password Manager.",
      "Si vous utilisiez l'ancien Trezor Password Manager, suivez son guide officiel d'export et utilisez le CSV obtenu, pas un export de mots de passe Suite inexistant.",
      "Vérifiez les colonnes de l'ancien export et les entrées importées avant de vous y fier. Un import de mots de passe ne migre pas un portefeuille matériel et ne récupère pas ses fonds."
    ]

  },
  frame: {
    slug: "frame",
    comparisonKind: "web3-wallet",
    name: "Frame",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "Signature Web3, pas chiffrement de coffre de mots de passe",
    comparison: {
      "en": {
        "security": "Frame is a Web3 wallet for accounts, tokens, NFTs, and transaction signing. The linked documentation describes hardware and software signers, not a password-vault encryption model. Assigning it a universal master-password KDF would be misleading.",
        "storage": "Frame connects to blockchain infrastructure and lets users choose RPC providers. This is different from synchronizing a database of website passwords. This comparison does not claim an unverified password-sync architecture for Frame.",
        "access": "Frame supports hardware and software signers for Web3 interactions. A signer authorizes wallet operations, not the reading of website passwords. A password manager complements this workflow; it does not replace Frame's signing function."
      },
      "fr": {
        "security": "Frame est un portefeuille Web3 pour les comptes, les tokens, les NFT et la signature des transactions. La documentation liée décrit des signataires matériels et logiciels, pas un modèle de chiffrement de coffre de mots de passe. Lui attribuer une KDF universelle de mot de passe maître serait trompeur.",
        "storage": "Frame se connecte à l'infrastructure blockchain et permet de choisir des fournisseurs RPC. C'est un autre usage que la synchronisation d'une base de mots de passe de sites. Ce comparatif ne lui attribue pas d'architecture de synchronisation de mots de passe non vérifiée.",
        "access": "Frame permet des interactions Web3 avec des signataires matériels ou logiciels. Un signataire autorise des opérations de portefeuille, pas la lecture de mots de passe de sites. Un gestionnaire complète ce parcours ; il ne remplace pas la signature assurée par Frame."
      }
    },
    sources: [
      {
        "label": "Frame product and public source",
        "labelFr": "Produit Frame et code public",
        "url": "https://frame.sh/"
      },
      {
        "label": "Web3 wallet documentation",
        "labelFr": "Documentation du portefeuille Web3",
        "url": "https://docs.frame.sh/"
      },
      {
        "label": "Desktop wallet scope",
        "labelFr": "Périmètre du portefeuille de bureau",
        "url": "https://docs.frame.sh/docs/Introduction/"
      }
    ],
    price: "Open-source app (see official downloads)",
    priceFr: "Application open source (voir les téléchargements officiels)",
    encryption: "Web3 signing, not a password-vault cipher",
    storageType: "Desktop Web3 wallet / selected RPC infrastructure",
    storageTypeFr: "Portefeuille Web3 de bureau / infrastructure RPC choisie",
    authMethod: "Hardware or software signers",
    authMethodFr: "Signataires matériels ou logiciels",
    openSource: true,
    auditable: true,
    pros: [
      "System-wide Web3 access",
      "Hardware and software signers",
      "Public source code"
    ],

    prosFr: [
      "Accès Web3 à l'échelle du système",
      "Signataires matériels et logiciels",
      "Code source public"
    ],

    cons: [
      "Not a password manager",
      "RPC infrastructure to choose",
      "Website credentials need a separate password vault"
    ],

    consFr: [
      "N'est pas un gestionnaire de mots de passe",
      "Infrastructure RPC à choisir",
      "Identifiants de sites à conserver dans un coffre distinct"
    ],

    migrationSteps: [
      "Frame manages Web3 accounts and transaction signing, not a website-password vault.",
      "There is no Frame password-vault migration described here. Keep your signer and wallet setup separate.",
      "Use a password manager for website credentials; that does not transfer Frame accounts or replace transaction signing."
    ],

    migrationStepsFr: [
      "Frame gère les comptes Web3 et la signature des transactions, pas un coffre de mots de passe de sites.",
      "Cette page ne décrit pas de migration de coffre de mots de passe Frame. Conservez séparément votre configuration de signataire et de portefeuille.",
      "Utilisez un gestionnaire pour les identifiants de sites ; cela ne transfère pas les comptes Frame et ne remplace pas la signature des transactions."
    ]

  },
  lesspass: {
    slug: "lesspass",
    comparisonKind: "password-generator",
    name: "LessPass",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "Génération de mots de passe par PBKDF2, pas chiffrement de coffre stocké",
    comparison: {
      "en": {
        "security": "LessPass computes passwords from the master password, site, login, and generation options. Its published algorithm uses PBKDF2; that is password derivation, not encryption of a stored vault. The inputs and options must stay consistent to reproduce a password.",
        "storage": "LessPass's generated-password model does not need an encrypted password database to synchronize. Optional saved site profiles describe inputs and settings rather than a conventional vault of stored passwords. Keep the profile information you need to reproduce existing credentials.",
        "access": "Offline password generation does not require an email-based vault account. You need the master password and the original site, login, and options. Moving to a stored vault means regenerating credentials and saving them manually, not inventing a CSV password export."
      },
      "fr": {
        "security": "LessPass calcule les mots de passe à partir du mot de passe maître, du site, de l'identifiant et des options de génération. Son algorithme publié utilise PBKDF2 ; il s'agit de dérivation de mots de passe, pas de chiffrement d'un coffre stocké. Les données et options doivent rester identiques pour reproduire un mot de passe.",
        "storage": "Le modèle de mots de passe générés de LessPass n'a pas besoin de synchroniser une base de mots de passe chiffrée. Les profils de sites optionnels décrivent les données et paramètres de génération plutôt qu'un coffre classique de mots de passe stockés. Conservez les informations de profil nécessaires pour reproduire vos accès.",
        "access": "La génération hors ligne n'exige pas de compte de coffre lié à un e-mail. Vous avez besoin du mot de passe maître et des données d'origine : site, identifiant et options. Passer à un coffre stocké consiste à recalculer les accès puis à les enregistrer manuellement, pas à inventer un export CSV de mots de passe."
      }
    },
    sources: [
      {
        "label": "Stateless password generation",
        "labelFr": "Génération de mots de passe sans état",
        "url": "https://www.lesspass.com/"
      },
      {
        "label": "Algorithm and optional profiles",
        "labelFr": "Algorithme et profils optionnels",
        "url": "https://blog.lesspass.com/2016-10-19/how-does-it-work"
      }
    ],
    price: "Free (Open-source)",
    priceFr: "Gratuit (Open-source)",
    encryption: "PBKDF2 password generation, not stored-vault encryption",
    storageType: "Generated passwords; optional site profiles",
    storageTypeFr: "Mots de passe générés ; profils de sites optionnels",
    authMethod: "Master Password + Site / Login parameters",
    authMethodFr: "Mot de passe maître + Paramètres du site et identifiant",
    openSource: true,
    auditable: true,
    pros: [
      "Offline password generation",
      "Open-source code",
      "No password-vault database to synchronize"
    ],

    prosFr: [
      "Génération de mots de passe hors ligne",
      "Code open source",
      "Pas de base de coffre de mots de passe à synchroniser"
    ],

    cons: [
      "Exact inputs and generation options to retain",
      "Not a general-purpose file or note vault",
      "Generated passwords must meet each site's rules"
    ],

    consFr: [
      "Données et options de génération exactes à conserver",
      "Pas un coffre généraliste de fichiers ou de notes",
      "Mots de passe générés soumis aux règles de chaque site"
    ],

    migrationSteps: [
      "LessPass regenerates passwords from the master password, site, login, and generation options rather than storing a password vault.",
      "List your sites and regenerate each password with its original parameters on your device.",
      "Create a VaultKeepR vault and manually save each credential. Check that it still works on the original site."],

    migrationStepsFr: [
      "LessPass recalcule les mots de passe à partir du mot de passe maître, du site, de l'identifiant et des options, au lieu de stocker un coffre de mots de passe.",
      "Listez vos sites et recalculez chaque mot de passe avec ses paramètres d'origine sur votre appareil.",
      "Créez un coffre VaultKeepR et enregistrez manuellement chaque accès. Vérifiez qu'il fonctionne encore sur le site concerné."]

  },
  spectre: {
    slug: "spectre",
    comparisonKind: "password-generator",
    name: "Spectre",
    factsCheckedAt: "2026-10-07",
    encryptionFr: "Dérivation des mots de passe par scrypt + HMAC-SHA256",
    comparison: {
      "en": {
        "security": "Spectre's published algorithm derives a user key with scrypt and a site key with HMAC-SHA256 before producing a site password. This is deterministic password generation, not encryption of a conventional password vault. The secret, name, site, counter, and output template affect the result.",
        "storage": "In Spectre's generated-password model, passwords are calculated when needed rather than stored in a synchronized vault. Site settings and counters still need to be preserved. This model does not justify a guarantee against every kind of credential compromise.",
        "access": "The same name, personal secret, and site settings reproduce the generated password. There is no need to assign an email-account workflow to this algorithm. To move generated credentials into VaultKeepR, regenerate them and add them manually; a site-profile export is not a password-vault import."
      },
      "fr": {
        "security": "L'algorithme publié de Spectre dérive une clé utilisateur avec scrypt puis une clé de site avec HMAC-SHA256 avant de produire le mot de passe du site. C'est une génération déterministe, pas le chiffrement d'un coffre classique. Le secret, le nom, le site, le compteur et le modèle de sortie influencent le résultat.",
        "storage": "Dans le modèle de mots de passe générés de Spectre, les mots de passe sont calculés au besoin plutôt que conservés dans un coffre synchronisé. Les paramètres des sites et les compteurs restent à préserver. Ce modèle ne justifie pas une garantie contre toute compromission d'identifiants.",
        "access": "Le même nom, le même secret personnel et les mêmes paramètres de site reproduisent le mot de passe généré. Il n'y a pas lieu d'attribuer un parcours de compte e-mail à cet algorithme. Pour transférer ces accès dans VaultKeepR, recalculez-les et ajoutez-les manuellement ; un export de profils de sites n'est pas un import de coffre de mots de passe."
      }
    },
    sources: [
      {
        "label": "Spectre password generation",
        "labelFr": "Génération des mots de passe Spectre",
        "url": "https://spectre.app/"
      },
      {
        "label": "Published algorithm",
        "labelFr": "Algorithme publié",
        "url": "https://spectre.app/spectre-algorithm.pdf"
      },
      {
        "label": "Free software and client features",
        "labelFr": "Logiciel libre et fonctions des clients",
        "url": "https://spectre.app/blog/2021-10-31-spectre-ios-launch/"
      }
    ],
    price: "Free (open-source algorithm)",
    priceFr: "Gratuit (algorithme open source)",
    encryption: "scrypt + HMAC-SHA256 password derivation",
    storageType: "Generated passwords; site settings to retain",
    storageTypeFr: "Mots de passe générés ; paramètres de sites à conserver",
    authMethod: "Name + personal secret + site and counter",
    authMethodFr: "Nom + secret personnel + site et compteur",
    openSource: true,
    auditable: true,
    pros: [
      "Deterministic password generation",
      "Published algorithm and source code",
      "No generated-password vault to synchronize"
    ],

    prosFr: [
      "Génération déterministe des mots de passe",
      "Algorithme et code publiés",
      "Pas de coffre de mots de passe générés à synchroniser"
    ],

    cons: [
      "Personal secret and exact inputs to retain",
      "Not a general-purpose document vault",
      "Site counters and output templates affect passwords"
    ],

    consFr: [
      "Secret personnel et données exactes à conserver",
      "Pas un coffre généraliste de documents",
      "Compteurs de sites et modèles de sortie influencent les mots de passe"
    ],

    migrationSteps: [
      "In Spectre's generated-password model, passwords are derived from your name, secret, site, and counter rather than kept in a conventional vault.",
      "Regenerate each password using exactly the same inputs and generation settings.",
      "Create a VaultKeepR vault and manually save the credentials. A Spectre site-profile export is not a password-vault import."],

    migrationStepsFr: [
      "Dans le modèle de mots de passe générés de Spectre, les mots de passe sont dérivés du nom, du secret, du site et du compteur, au lieu d'être conservés dans un coffre classique.",
      "Recalculez chaque mot de passe avec les mêmes données et paramètres de génération.",
      "Créez un coffre VaultKeepR et enregistrez manuellement les accès. Un export des profils de sites Spectre n'est pas un import de coffre de mots de passe."]

  }
};

export const FORGOT_SERVICES: Record<string, ForgotPasswordService> = {
  facebook: {
    slug: "facebook",
    name: "Facebook",
    officialRecoveryUrl: "https://www.facebook.com/login/identify",
    steps: [
    "Go to the Facebook Find Your Account page.",
    "Type the email, mobile number, full name or username associated with your account, then click Search.",
    "Choose to receive the reset code via your registered Email or SMS.",
    "Enter the 6-digit code received and choose a new secure password."],

    stepsFr: [
    "Accédez à la page Facebook 'Trouver votre compte'.",
    "Saisissez l'adresse e-mail, le numéro de mobile, le nom complet ou l'identifiant, puis cliquez sur Rechercher.",
    "Sélectionnez le mode de réception du code (E-mail ou SMS).",
    "Saisissez le code à 6 chiffres reçu et configurez votre nouveau mot de passe."]

  },
  google: {
    slug: "google",
    name: "Google (Gmail)",
    officialRecoveryUrl: "https://accounts.google.com/signin/recovery",
    steps: [
    "Go to the Google Account Recovery page.",
    "Enter your email address or phone number and click Next.",
    "Enter the last password you remember, or select 'Try another way' to use phone recovery or recovery email.",
    "Verify the prompt on your mobile phone or enter the temporary code sent to your recovery inbox."],

    stepsFr: [
    "Accédez à la page de récupération de compte Google.",
    "Saisissez votre e-mail ou votre numéro de téléphone, puis cliquez sur Suivant.",
    "Entrez le dernier mot de passe mémorisé, ou choisissez 'Essayer une autre méthode' (code SMS, invite sur smartphone, e-mail de secours).",
    "Validez l'invite sur votre téléphone ou copiez le code reçu."]

  },
  apple: {
    slug: "apple",
    name: "Apple ID (iCloud)",
    officialRecoveryUrl: "https://iforgot.apple.com",
    steps: [
    "Go to the official Apple iForgot website.",
    "Enter your Apple ID (the email associated with your account) and enter the captcha code.",
    "Confirm the trusted phone number linked to your Apple ID.",
    "Look for a notification on your Apple devices (Mac, iPhone, iPad) and follow instructions to reset."],

    stepsFr: [
    "Rendez-vous sur le site officiel Apple iForgot.",
    "Entrez votre identifiant Apple ID (adresse e-mail associée) et le code de sécurité.",
    "Confirmez le numéro de téléphone de confiance associé.",
    "Suivez les instructions de réinitialisation affichées sur votre iPhone, iPad ou Mac."]

  },
  netflix: {
    slug: "netflix",
    name: "Netflix",
    officialRecoveryUrl: "https://www.netflix.com/LoginHelp",
    steps: [
    "Visit the Netflix Login Help page.",
    "Choose your preferred recovery option: Email, Text Message (SMS), or Voice Call.",
    "Enter your email or phone number and click 'Email Me' or 'Text Me'.",
    "Click the link inside the Netflix email or enter the SMS code to define a new password."],

    stepsFr: [
    "Allez sur la page d'aide à la connexion Netflix.",
    "Sélectionnez l'option de récupération : E-mail, SMS ou Appel vocal.",
    "Entrez vos coordonnées et cliquez sur 'Envoyer un e-mail/SMS'.",
    "Cliquez sur le lien reçu par e-mail ou saisissez le code SMS pour modifier le mot de passe."]

  },
  amazon: {
    slug: "amazon",
    name: "Amazon",
    officialRecoveryUrl: "https://www.amazon.com/gp/help/customer/display.html?nodeId=TOUEbsRFKYaqr7GrvZ",
    steps: [
    "Go to the Amazon Password Assistance page.",
    "Enter the email address or mobile phone number associated with your Amazon account.",
    "An OTP (One-Time Password) will be sent to your email or phone.",
    "Enter the OTP code on the website screen and set a new password."],

    stepsFr: [
    "Rendez-vous sur la page d'aide au mot de passe Amazon.",
    "Saisissez l'adresse e-mail ou le numéro de téléphone associé.",
    "Un code de sécurité à usage unique (OTP) vous est envoyé par e-mail ou SMS.",
    "Copiez ce code sur le site pour définir un mot de passe sécurisé."]

  },
  instagram: {
    slug: "instagram",
    name: "Instagram",
    officialRecoveryUrl: "https://www.instagram.com/accounts/password/reset/",
    steps: [
    "Go to the Instagram Password Reset page.",
    "Enter your Username, Email, or Phone Number and click Send Login Link.",
    "Check your email inbox or SMS for a message from Instagram.",
    "Click the reset link in the message to set a new password."],

    stepsFr: [
    "Rendez-vous sur la page de réinitialisation Instagram.",
    "Entrez votre nom d'utilisateur, e-mail ou téléphone et cliquez sur Envoyer le lien de connexion.",
    "Consultez vos e-mails ou SMS reçus d'Instagram.",
    "Cliquez sur le lien de réinitialisation reçu pour configurer un nouveau mot de passe."]

  },
  tiktok: {
    slug: "tiktok",
    name: "TikTok",
    officialRecoveryUrl: "https://www.tiktok.com/login",
    steps: [
    "Open TikTok app or go to TikTok login on web.",
    "Click 'Forgot password?'.",
    "Choose Email or Phone Number.",
    "Enter the verification code sent to you and set a new password."],

    stepsFr: [
    "Ouvrez TikTok ou allez sur la page de connexion web.",
    "Cliquez sur 'Mot de passe oublié ?'.",
    "Choisissez E-mail ou Numéro de téléphone.",
    "Saisissez le code de validation reçu et configurez un nouveau mot de passe."]

  },
  linkedin: {
    slug: "linkedin",
    name: "LinkedIn",
    officialRecoveryUrl:
    "https://www.linkedin.com/checkpoint/rp/request-password-reset",
    steps: [
    "Go to the LinkedIn Password Reset page.",
    "Enter your registered Email or Phone Number and click Find Account.",
    "LinkedIn will send a verification code via Email or SMS.",
    "Enter the code on LinkedIn and choose your new password."],

    stepsFr: [
    "Allez sur la page de réinitialisation LinkedIn.",
    "Saisissez votre e-mail ou numéro de téléphone et cliquez sur Trouver le compte.",
    "LinkedIn vous envoie un code de vérification par e-mail ou SMS.",
    "Saisissez ce code et configurez un nouveau mot de passe."]

  },
  snapchat: {
    slug: "snapchat",
    name: "Snapchat",
    officialRecoveryUrl:
    "https://accounts.snapchat.com/accounts/password_reset_request",
    steps: [
    "Open the Snapchat login screen and click 'Forgot your password?'.",
    "Select whether you want to reset via Phone or Email.",
    "Enter your details and submit to receive a reset code or link.",
    "Follow the link or enter the code to configure a new password."],

    stepsFr: [
    "Sur l'écran de connexion Snapchat, cliquez sur 'Mot de passe oublié ?'.",
    "Sélectionnez une réinitialisation par téléphone ou par e-mail.",
    "Saisissez vos informations et validez.",
    "Suivez le lien reçu ou tapez le code pour changer de mot de passe."]

  },
  twitter: {
    slug: "twitter",
    name: "X (Twitter)",
    officialRecoveryUrl: "https://x.com/password/reset",
    steps: [
    "Go to the X (Twitter) Password Reset page.",
    "Enter your Email, Phone Number, or Username and click Search.",
    "Select Email or SMS to receive a reset code.",
    "Enter the code and define a new secure password."],

    stepsFr: [
    "Allez sur la page de réinitialisation de X (Twitter).",
    "Entrez votre e-mail, téléphone ou nom d'utilisateur et cliquez sur Rechercher.",
    "Sélectionnez E-mail ou SMS pour recevoir un code.",
    "Saisissez le code et configurez un nouveau mot de passe sécurisé."]

  },
  spotify: {
    slug: "spotify",
    name: "Spotify",
    officialRecoveryUrl: "https://www.spotify.com/password-reset/",
    steps: [
    "Go to the Spotify Password Reset page.",
    "Enter your Email Address or Username and click Send.",
    "Open the email sent by Spotify and click the reset link.",
    "Set your new password and log in."],

    stepsFr: [
    "Accédez à la page de réinitialisation Spotify.",
    "Saisissez votre e-mail ou nom d'utilisateur et cliquez sur Envoyer.",
    "Ouvrez l'e-mail envoyé par Spotify et cliquez sur le lien de réinitialisation.",
    "Configurez votre nouveau mot de passe."]

  },
  microsoft: {
    slug: "microsoft",
    name: "Microsoft",
    officialRecoveryUrl: "https://account.live.com/ResetPassword.aspx",
    steps: [
    "Go to the Microsoft Account Recovery page.",
    "Enter your email, phone, or Skype name and click Next.",
    "Select how you would like to receive the security code (Email, Text).",
    "Enter the verification code and set a new password."],

    stepsFr: [
    "Allez sur la page de récupération de compte Microsoft.",
    "Entrez votre adresse e-mail, téléphone ou identifiant Skype, puis cliquez sur Suivant.",
    "Sélectionnez le mode de réception du code (E-mail ou SMS).",
    "Saisissez le code de validation et configurez un nouveau mot de passe."]

  },
  yahoo: {
    slug: "yahoo",
    name: "Yahoo",
    officialRecoveryUrl: "https://login.yahoo.com/forgot",
    steps: [
    "Go to the Yahoo Sign-in Helper page.",
    "Enter your Username, Email address, or mobile number and click Continue.",
    "Choose to receive a verification code via SMS or alternate Email.",
    "Enter the verification code and set a new password."],

    stepsFr: [
    "Rendez-vous sur l'assistant de connexion Yahoo.",
    "Saisissez votre nom d'utilisateur, e-mail ou mobile et cliquez sur Continuer.",
    "Choisissez de recevoir un code par SMS ou e-mail secondaire.",
    "Saisissez le code de vérification et configurez un nouveau mot de passe."]

  },
  steam: {
    slug: "steam",
    name: "Steam",
    officialRecoveryUrl:
    "https://help.steampowered.com/en/wizard/HelpWithLoginInfo",
    steps: [
    "Go to Steam Support - Help I Can't Sign In page.",
    "Select 'I forgot my Steam Account name or password'.",
    "Enter your account name, email address, or phone number and click search.",
    "Choose to send an account verification code to your email or mobile app.",
    "Enter the code and change your Steam password."],

    stepsFr: [
    "Allez sur le support Steam - Aide à la connexion.",
    "Sélectionnez 'J'ai oublié mon nom de compte ou mon mot de passe Steam'.",
    "Entrez votre nom de compte, e-mail ou numéro de téléphone et recherchez.",
    "Choisissez d'envoyer un code de vérification par e-mail ou application mobile.",
    "Entrez le code pour changer de mot de passe."]

  },
  playstation: {
    slug: "playstation",
    name: "PlayStation Network",
    officialRecoveryUrl: "https://www.playstation.com/en-us/support/account/password-reset/",
    steps: [
    "Go to the PlayStation Network Account Recovery page.",
    "Enter your Sign-In ID (Email Address) and click Next.",
    "Check your email for a PlayStation Network password reset link.",
    "Click the link, verify your identity (usually with date of birth), and set a new password."],

    stepsFr: [
    "Rendez-vous sur la page de récupération de compte PlayStation Network.",
    "Saisissez votre ID de connexion (adresse e-mail) et cliquez sur Suivant.",
    "Ouvrez l'e-mail de réinitialisation envoyé par PlayStation Network.",
    "Cliquez sur le lien, validez votre identité (date de naissance) et changez de mot de passe."]

  }
};

export interface DeleteAccountService {
  slug: string;
  name: string;
  officialDeleteUrl: string;
  steps: string[];
  stepsFr: string[];
}

export const DELETE_SERVICES: Record<string, DeleteAccountService> = {
  facebook: {
    slug: "facebook",
    name: "Facebook",
    officialDeleteUrl: "https://www.facebook.com/deactivate_delete_account",
    steps: [
    "Log in to Facebook, click your profile picture and select Settings & Privacy > Settings.",
    "Click Accounts Center, then select Personal Details.",
    "Click Account Ownership and Control, then select Deactivation or Deletion.",
    "Choose Delete Account, click Continue and follow instructions to confirm."],

    stepsFr: [
    "Connectez-vous à Facebook, cliquez sur votre photo et allez dans Paramètres et confidentialité > Paramètres.",
    "Cliquez sur l'Espace Comptes, puis sur Informations personnelles.",
    "Cliquez sur Propriété et contrôle du compte > Désactivation ou suppression.",
    "Sélectionnez Supprimer le compte, cliquez sur Continuer et suivez les invites."]

  },
  google: {
    slug: "google",
    name: "Google",
    officialDeleteUrl:
    "https://myaccount.google.com/delete-services-or-account",
    steps: [
    "Sign in to your Google Account.",
    "Go to Data & Privacy section.",
    "Scroll down to 'More options' and select 'Delete your Google Account'.",
    "Confirm your identity and follow instructions to permanently delete the account."],

    stepsFr: [
    "Connectez-vous à votre compte Google.",
    "Allez dans la section Données et confidentialité.",
    "Faites défiler jusqu'à 'Plus d'options' et sélectionnez 'Supprimer votre compte Google'.",
    "Confirmez votre identité et suivez les instructions de suppression."]

  },
  apple: {
    slug: "apple",
    name: "Apple ID",
    officialDeleteUrl: "https://privacy.apple.com",
    steps: [
    "Sign in to Apple Data and Privacy website.",
    "Scroll down to 'Delete your account' and select 'Request to delete your account'.",
    "Choose a reason for deletion, review information, and click Continue.",
    "Keep the unique access code provided to track status or cancel request if needed."],

    stepsFr: [
    "Connectez-vous sur le site Données et confidentialité d'Apple.",
    "Faites défiler jusqu'à 'Supprimer votre compte' et sélectionnez 'Demander la suppression de votre compte'.",
    "Choisissez un motif de suppression, validez les informations et cliquez sur Continuer.",
    "Notez précieusement le code d'accès temporaire fourni."]

  },
  netflix: {
    slug: "netflix",
    name: "Netflix",
    officialDeleteUrl: "https://www.netflix.com/cancelplan",
    steps: [
    "Log in to Netflix and cancel your membership via account settings.",
    "Netflix automatically deletes accounts 10 months after cancellation.",
    "To request immediate deletion, email privacy@netflix.com using your registered email address.",
    "Once processed, all user profiles and watch history are permanently deleted."],

    stepsFr: [
    "Connectez-vous à Netflix et résiliez votre abonnement dans les paramètres.",
    "Netflix supprime automatiquement les comptes résiliés après 10 mois.",
    "Pour exiger une suppression immédiate, écrivez à privacy@netflix.com avec votre e-mail de compte.",
    "Une fois traité, l'historique et les profils sont définitivement effacés."]

  },
  amazon: {
    slug: "amazon",
    name: "Amazon",
    officialDeleteUrl: "https://www.amazon.com/gp/help/customer/display.html?nodeId=T7kp044x58TExGCiPc",
    steps: [
    "Go to the Close Your Amazon Account page.",
    "Log in and select the reason for closing your account.",
    "Check the box to confirm you understand the consequences (loss of Kindle, Prime, etc.).",
    "Click 'Close My Account'. Open the confirmation email and click confirm."],

    stepsFr: [
    "Rendez-vous sur la page de fermeture de compte Amazon.",
    "Connectez-vous et sélectionnez le motif de fermeture.",
    "Cochez la case pour confirmer que vous acceptez les conséquences (perte de Kindle, Prime, etc.).",
    "Cliquez sur 'Fermer mon compte' et confirmez via l'e-mail reçu."]

  },
  instagram: {
    slug: "instagram",
    name: "Instagram",
    officialDeleteUrl:
    "https://www.instagram.com/accounts/remove/request/permanent/",
    steps: [
    "Log in to your Instagram account on a web browser.",
    "Go to the Delete Your Account page.",
    "Choose an answer from the drop-down menu for 'Why are you deleting your account?'.",
    "Re-enter your password and click 'Delete [username]'."],

    stepsFr: [
    "Connectez-vous à Instagram sur un navigateur web.",
    "Accédez à la page Supprimer votre compte.",
    "Sélectionnez le motif de suppression dans le menu déroulant.",
    "Saisissez à nouveau votre mot de passe et cliquez sur 'Supprimer [nom d'utilisateur]'."]

  },
  tiktok: {
    slug: "tiktok",
    name: "TikTok",
    officialDeleteUrl: "https://www.tiktok.com/setting",
    steps: [
    "Open TikTok app, tap Profile in bottom right, then menu icon in top right.",
    "Go to Settings and Privacy > Account > Deactivate or delete account.",
    "Select 'Delete account permanently' and provide a reason.",
    "Verify your account with your password or verification code and tap Delete."],

    stepsFr: [
    "Sur TikTok, allez sur votre Profil, appuyez sur le menu en haut à droite.",
    "Allez dans Paramètres et confidentialité > Compte > Désactiver ou supprimer le compte.",
    "Sélectionnez 'Supprimer le compte définitivement' et indiquez la raison.",
    "Authentifiez-vous et validez pour lancer la suppression définitive."]

  },
  linkedin: {
    slug: "linkedin",
    name: "LinkedIn",
    officialDeleteUrl: "https://www.linkedin.com/help/linkedin/answer/a1379064",
    steps: [
    "Click your Me icon at the top of your LinkedIn homepage and select Settings & Privacy.",
    "Under Account preferences, scroll down to Account management and click Change next to Close account.",
    "Check the reason for closing and click Next.",
    "Enter your password and click Close account to finish."],

    stepsFr: [
    "Cliquez sur votre icône Profil (Vous) en haut de la page et allez dans Préférences et confidentialité.",
    "Dans l'onglet Préférences du compte, faites défiler jusqu'à Gestion du compte > Fermer le compte.",
    "Indiquez la raison de fermeture et cliquez sur Suivant.",
    "Entrez votre mot de passe et validez pour fermer définitivement."]

  },
  snapchat: {
    slug: "snapchat",
    name: "Snapchat",
    officialDeleteUrl: "https://accounts.snapchat.com/accounts/delete_account",
    steps: [
    "Go to the Snapchat Accounts Portal website.",
    "Type the username and password for the account you want to delete.",
    "Click Continue to submit your request.",
    "The account will be deactivated for 30 days, then permanently deleted."],

    stepsFr: [
    "Rendez-vous sur le portail des comptes Snapchat.",
    "Saisissez l'identifiant et le mot de passe du compte à supprimer.",
    "Cliquez sur Continuer pour soumettre votre demande.",
    "Le compte reste désactivé pendant 30 jours, puis est effacé définitivement."]

  },
  twitter: {
    slug: "twitter",
    name: "X (Twitter)",
    officialDeleteUrl: "https://x.com/settings/deactivate",
    steps: [
    "Log in to X (Twitter), click More, then Settings and Privacy.",
    "In the 'Your Account' section, click 'Deactivate your account'.",
    "Review the deactivation details, choose a reactivation period (30 days or 12 months) and click Deactivate.",
    "Enter your password and confirm deactivation. The account is deleted permanently after this window."],

    stepsFr: [
    "Connectez-vous à X (Twitter), cliquez sur Plus > Paramètres et confidentialité.",
    "Dans la section 'Votre compte', cliquez sur 'Désactiver votre compte'.",
    "Prenez connaissance des détails et cliquez sur Désactiver.",
    "Saisissez votre mot de passe et confirmez. Le compte sera effacé définitivement après 30 jours."]

  },
  spotify: {
    slug: "spotify",
    name: "Spotify",
    officialDeleteUrl: "https://support.spotify.com/article/close-account/",
    steps: [
    "Go to Spotify Support and click Close your account and delete your data.",
    "Click Close account to begin the process.",
    "Confirm your account details and click Continue.",
    "Open the confirmation email sent by Spotify and click the 'Close My Account' link to finalize."],

    stepsFr: [
    "Allez sur le support Spotify et sélectionnez 'Fermer votre compte et supprimer vos données'.",
    "Cliquez sur Fermer le compte pour démarrer.",
    "Validez les informations du compte et cliquez sur Continuer.",
    "Ouvrez l'e-mail de confirmation reçu et cliquez sur le bouton de fermeture définitive."]

  },
  microsoft: {
    slug: "microsoft",
    name: "Microsoft",
    officialDeleteUrl: "https://account.live.com/closeaccount.aspx",
    steps: [
    "Go to Microsoft Close Your Account page.",
    "Read the checklist, then click Next.",
    "Check all the boxes to acknowledge the consequences (loss of Outlook, OneDrive, Xbox, etc.).",
    "Select a reason for closure, click 'Mark account for closure', and it will be deleted in 30 or 60 days."],

    stepsFr: [
    "Allez sur la page de clôture de compte Microsoft.",
    "Prenez connaissance des avertissements, puis cliquez sur Suivant.",
    "Cochez toutes les cases pour accepter les conséquences (perte d'Outlook, OneDrive, Xbox, etc.).",
    "Sélectionnez le motif et cliquez sur 'Marquer le compte pour clôture'."]

  },
  yahoo: {
    slug: "yahoo",
    name: "Yahoo",
    officialDeleteUrl: "https://yahoo.mydashboard.oath.com/delete-my-account",
    steps: [
    "Go to the Yahoo Delete My Account page and sign in.",
    "Read the account termination terms and verify your identity.",
    "Click 'Continue to delete my account'.",
    "Enter your email address to confirm, click 'Yes, terminate this account', and it will be deleted after 30 days."],

    stepsFr: [
    "Rendez-vous sur la page de résiliation de compte Yahoo.",
    "Connectez-vous et prenez connaissance des conditions.",
    "Cliquez sur 'Continuer pour supprimer mon compte'.",
    "Saisissez votre adresse e-mail de confirmation et cliquez sur 'Oui, résilier ce compte'."]

  },
  steam: {
    slug: "steam",
    name: "Steam",
    officialDeleteUrl:
    "https://help.steampowered.com/en/wizard/HelpWithAccountDelete",
    steps: [
    "Log in to Steam Support and go to the Account Deletion page.",
    "Click 'Proceed to Account Deletion'.",
    "Submit a deletion request with proof of ownership (e.g., credit card used, CD key).",
    "Steam Support will review and lock the account. Deletion occurs permanently after 30 days."],

    stepsFr: [
    "Connectez-vous au support Steam et accédez à la page de suppression de compte.",
    "Cliquez sur 'Procéder à la suppression du compte'.",
    "Soumettez une demande avec une preuve d'achat (carte bancaire, clé CD).",
    "Le support verrouille le compte, qui est supprimé définitivement après 30 jours."]

  },
  playstation: {
    slug: "playstation",
    name: "Playstation Network",
    officialDeleteUrl:
    "https://www.playstation.com/en-us/support/account/close-account/",
    steps: [
    "Go to the PlayStation Support close account page.",
    "Open the PlayStation app, sign in, and select Settings from the home screen.",
    "Scroll down and select 'Close Your Account', then follow the on-screen instructions.",
    "Your account enters a 30-day freeze period, then it is closed permanently with all data and content."],

    stepsFr: [
    "Rendez-vous sur la page de fermeture de compte du support PlayStation.",
    "Ouvrez l'application PlayStation, connectez-vous, puis ouvrez les Paramètres.",
    "Faites défiler jusqu'à 'Close Your Account' et suivez les instructions à l'écran.",
    "Le compte entre dans une période de gel de 30 jours, puis il est fermé définitivement avec toutes ses données."],

  }
};