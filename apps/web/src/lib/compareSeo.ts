/**
 * Per-competitor copy for the /compare/<slug> pages.
 *
 * Why a dedicated module: the previous implementation derived every title and
 * meta description from one template with only the competitor name swapped
 * ("Compare X vs VaultKeepR: encryption, storage, access methods, and
 * supported exports."). Fifteen near-identical descriptions give Google no
 * reason to prefer one page over another and flatten CTR on the whole cluster.
 *
 * Rules for this file:
 * - title: <= 45 chars before the " | VaultKeepR" suffix (51 max total)
 * - description: 140-155 chars, one concrete fact about THAT competitor
 * - verdict: three short lines, "switch if / stay if", no hedging
 * - no em dash (project-wide rule), no unverifiable breach or revenue claims
 */
export type CompareVerdict = { en: string[]; fr: string[]; };

export type CompareSeoEntry = {
  titleEn: string;
  titleFr: string;
  descriptionEn: string;
  descriptionFr: string;
  h1En: string;
  h1Fr: string;
  verdict: CompareVerdict;
  migrationEn: string;
  migrationFr: string;
  /** Optional contextual link to the long-form blog comparison for this competitor. */
  articleEn?: string;
};

export const COMPARE_SEO: Record<string, CompareSeoEntry> = {
  "1password": {
    titleEn: "1Password Alternative, Free and No Email",
    titleFr: "Alternative à 1Password, gratuite et sans e-mail",
    descriptionEn: "1Password is a paid subscription on hosted servers. VaultKeepR is free, needs no email, encrypts locally and syncs via IPFS. Compare the trade-offs.",
    descriptionFr: "1Password est un abonnement payant sur serveurs hébergés. VaultKeepR est gratuit, sans e-mail, chiffre en local et synchronise via IPFS. Comparez.",
    h1En: "The 1Password alternative that never asks for your email",
    h1Fr: "L'alternative à 1Password qui ne demande jamais votre e-mail",
    verdict: {
      en: [
        "Switch if you want no subscription, no account and a vault you can inspect locally.",
        "Switch if you already use an export file: the import runs on your device.",
        "Stay if you rely on 1Password's Watchtower, travel mode or shared vaults."
      ],
      fr: [
        "Changez si vous voulez zéro abonnement, zéro compte et un coffre inspectable en local.",
        "Changez si vous avez un fichier d'export : l'import se fait sur votre appareil.",
        "Restez si vous dépendez de Watchtower, du mode voyage ou des coffres partagés."
      ]
    },
    migrationEn: "Export from 1Password as CSV or 1PUX, then import locally.",
    migrationFr: "Exportez depuis 1Password en CSV ou 1PUX, puis importez en local.",
    articleEn: "/blog/vaultkeepr-vs-1password"
  },
  bitwarden: {
    titleEn: "Bitwarden Alternative, No Account Required",
    titleFr: "Alternative à Bitwarden, sans compte",
    descriptionEn: "Bitwarden is open source but still needs an account and a server. VaultKeepR encrypts on device, skips email signup and syncs over IPFS between your devices.",
    descriptionFr: "Bitwarden est open source mais exige un compte et un serveur. VaultKeepR chiffre sur l'appareil, évite l'inscription e-mail et synchronise via IPFS.",
    h1En: "A Bitwarden alternative without the account layer",
    h1Fr: "Une alternative à Bitwarden sans la couche de compte",
    verdict: {
      en: [
        "Switch if you want Bitwarden's open model without running or trusting a server account.",
        "Switch if you want Shamir 3-of-5 recovery instead of a master password reset path.",
        "Stay if you need shared collections or a team admin console."
      ],
      fr: [
        "Changez si vous voulez le modèle ouvert de Bitwarden sans compte sur un serveur.",
        "Changez pour une récupération Shamir 3 sur 5 plutôt qu'une réinitialisation par e-mail.",
        "Restez si vous avez besoin de collections partagées ou d'une console d'équipe."
      ]
    },
    migrationEn: "Bitwarden exports encrypted JSON or plain CSV. Import the CSV locally.",
    migrationFr: "Bitwarden exporte en JSON chiffré ou CSV clair. Importez le CSV en local."
  },
  lastpass: {
    titleEn: "LastPass Alternative, Local-First Encryption",
    titleFr: "Alternative à LastPass, chiffrement local",
    descriptionEn: "LastPass keeps your encrypted vault in its own cloud. VaultKeepR derives keys on your device, stores no email and has no central vault to breach.",
    descriptionFr: "LastPass garde votre coffre chiffré dans son cloud. VaultKeepR dérive les clés sur l'appareil, ne stocke aucun e-mail et n'a pas de coffre central.",
    h1En: "Move off LastPass without handing over another email",
    h1Fr: "Quittez LastPass sans confier un e-mail de plus",
    verdict: {
      en: [
        "Switch if a central hosted vault is exactly what you want to stop depending on.",
        "Switch if you want your export to be imported on-device, not uploaded.",
        "Stay if you depend on LastPass family sharing or its admin reporting."
      ],
      fr: [
        "Changez si vous ne voulez plus dépendre d'un coffre central hébergé.",
        "Changez si vous voulez un import traité sur l'appareil, sans envoi.",
        "Restez si vous dépendez du partage familial ou des rapports d'administration."
      ]
    },
    migrationEn: "LastPass exports CSV from the advanced options. Import it locally.",
    migrationFr: "LastPass exporte en CSV depuis les options avancées. Importez en local."
  },
  protonpass: {
    titleEn: "Proton Pass Alternative, No Proton Account",
    titleFr: "Alternative à Proton Pass, sans compte Proton",
    descriptionEn: "Proton Pass is open source but requires a Proton account. VaultKeepR needs no account, encrypts locally with Argon2id and XChaCha20-Poly1305, and syncs peer to peer.",
    descriptionFr: "Proton Pass est open source mais impose un compte Proton. VaultKeepR n'exige aucun compte, chiffre en local et synchronise de pair à pair.",
    h1En: "Proton Pass security without the Proton account",
    h1Fr: "La sécurité de Proton Pass sans le compte Proton",
    verdict: {
      en: [
        "Switch if you want the same modern crypto without an identity provider attached.",
        "Switch if you need password sharing with people who have no account either.",
        "Stay if you already pay for Proton Mail and want one bundled ecosystem."
      ],
      fr: [
        "Changez pour la même cryptographie moderne sans fournisseur d'identité rattaché.",
        "Changez si vous partagez des mots de passe avec des personnes sans compte.",
        "Restez si vous payez déjà Proton Mail et voulez un écosystème unique."
      ]
    },
    migrationEn: "Proton Pass exports CSV. Import it on device; nothing is uploaded.",
    migrationFr: "Proton Pass exporte en CSV. Importez sur l'appareil, rien n'est envoyé."
  },
  dashlane: {
    titleEn: "Dashlane Alternative, No Subscription",
    titleFr: "Alternative à Dashlane, sans abonnement",
    descriptionEn: "Dashlane is a paid, closed-source service with hosted sync. VaultKeepR is free, open on the crypto side, needs no email and keeps the vault on your devices.",
    descriptionFr: "Dashlane est un service payant et fermé avec synchronisation hébergée. VaultKeepR est gratuit, sans e-mail, et garde le coffre sur vos appareils.",
    h1En: "A Dashlane alternative with no subscription and no email",
    h1Fr: "Une alternative à Dashlane sans abonnement ni e-mail",
    verdict: {
      en: [
        "Switch if the annual subscription is the main reason you are looking around.",
        "Switch if you want an auditable crypto core under an MIT licence.",
        "Stay if you need Dashlane's VPN bundle or its dark web monitoring."
      ],
      fr: [
        "Changez si l'abonnement annuel est la raison principale de votre recherche.",
        "Changez pour un cœur cryptographique auditable sous licence MIT.",
        "Restez si vous tenez au VPN inclus ou à la surveillance du dark web."
      ]
    },
    migrationEn: "Dashlane exports CSV or a secure archive. Import the CSV locally.",
    migrationFr: "Dashlane exporte en CSV ou en archive sécurisée. Importez le CSV en local."
  },
  keepass: {
    titleEn: "KeePass Alternative with Built-In Sync",
    titleFr: "Alternative à KeePass avec sync intégrée",
    descriptionEn: "KeePass gives you a local .kdbx file and leaves sync to you. VaultKeepR keeps the local-first model but syncs encrypted blobs over IPFS and adds Shamir recovery.",
    descriptionFr: "KeePass fournit un fichier .kdbx local et vous laisse la synchronisation. VaultKeepR garde le local d'abord, synchronise via IPFS et ajoute Shamir.",
    h1En: "Keep the KeePass model, lose the sync workarounds",
    h1Fr: "Gardez le modèle KeePass, sans les bricolages de synchronisation",
    verdict: {
      en: [
        "Switch if you are syncing a .kdbx through Dropbox and want that handled.",
        "Switch if you want recovery shares instead of a single database file.",
        "Stay if you need KeePass plugins, KPXC hardware key support or CLI scripting."
      ],
      fr: [
        "Changez si vous synchronisez un .kdbx via Dropbox et voulez que ce soit géré.",
        "Changez pour des fragments de récupération au lieu d'un fichier unique.",
        "Restez si vous avez besoin des plugins KeePass, d'une clé matérielle ou du CLI."
      ]
    },
    migrationEn: "KeePass exports XML or CSV from the database menu. Import locally.",
    migrationFr: "KeePass exporte en XML ou CSV depuis le menu. Importez en local."
  },
  "google-password-manager": {
    titleEn: "Google Password Manager Alternative",
    titleFr: "Alternative à Google Password Manager",
    descriptionEn: "Google Password Manager works inside Chrome and needs a Google account. VaultKeepR is browser-independent, accountless and encrypts before anything is stored.",
    descriptionFr: "Google Password Manager vit dans Chrome et exige un compte Google. VaultKeepR est indépendant du navigateur, sans compte, et chiffre avant stockage.",
    h1En: "Get your passwords out of your Google account",
    h1Fr: "Sortez vos mots de passe de votre compte Google",
    verdict: {
      en: [
        "Switch if you want the same passwords on Chrome, Safari, iOS and Android.",
        "Switch if you do not want password storage tied to an advertising business.",
        "Stay if you only ever use Chrome and value zero setup."
      ],
      fr: [
        "Changez si vous voulez les mêmes mots de passe sur Chrome, Safari, iOS et Android.",
        "Changez si vous refusez que le stockage dépende d'une régie publicitaire.",
        "Restez si vous n'utilisez que Chrome et privilégiez le zéro configuration."
      ]
    },
    migrationEn: "Chrome exports CSV from passwords.google.com. Import it locally.",
    migrationFr: "Chrome exporte en CSV depuis passwords.google.com. Importez en local."
  },
  "apple-keychain": {
    titleEn: "Apple Keychain Alternative, Cross-Platform",
    titleFr: "Alternative à Trousseau Apple, multiplateforme",
    descriptionEn: "iCloud Keychain locks passwords to Apple devices and an Apple ID. VaultKeepR runs on Chrome, iOS and Android with no account, no email and local encryption.",
    descriptionFr: "Trousseau iCloud lie vos mots de passe aux appareils Apple et à un identifiant Apple. VaultKeepR tourne sur Chrome, iOS et Android sans compte.",
    h1En: "A keychain that also works outside Apple's ecosystem",
    h1Fr: "Un trousseau qui fonctionne aussi hors de l'écosystème Apple",
    verdict: {
      en: [
        "Switch if you use a Windows or Linux machine alongside your iPhone.",
        "Switch if you want an export you can read without Apple hardware.",
        "Stay if everything you own is Apple and you trust iCloud Advanced Data Protection."
      ],
      fr: [
        "Changez si vous utilisez un PC Windows ou Linux en plus de votre iPhone.",
        "Changez pour un export lisible sans matériel Apple.",
        "Restez si tout votre parc est Apple et que vous faites confiance à ADP."
      ]
    },
    migrationEn: "macOS exports CSV from System Settings, Passwords. Import locally.",
    migrationFr: "macOS exporte en CSV depuis Réglages, Mots de passe. Importez en local."
  },
  nordpass: {
    titleEn: "NordPass Alternative without the Bundle",
    titleFr: "Alternative à NordPass sans l'offre groupée",
    descriptionEn: "NordPass bundles password storage with NordVPN and a hosted account. VaultKeepR is a standalone, accountless vault with local key derivation and MIT crypto.",
    descriptionFr: "NordPass associe le stockage à NordVPN et à un compte hébergé. VaultKeepR est un coffre autonome, sans compte, à dérivation locale et crypto MIT.",
    h1En: "A NordPass alternative that is only a password manager",
    h1Fr: "Une alternative à NordPass qui n'est qu'un gestionnaire de mots de passe",
    verdict: {
      en: [
        "Switch if you do not want a VPN subscription priced into your vault.",
        "Switch if you want to verify the cryptography instead of reading a brochure.",
        "Stay if you actively use NordVPN and value the single billing relationship."
      ],
      fr: [
        "Changez si vous ne voulez pas d'un abonnement VPN intégré au prix du coffre.",
        "Changez pour vérifier la cryptographie au lieu de lire une plaquette.",
        "Restez si vous utilisez NordVPN et tenez à une facturation unique."
      ]
    },
    migrationEn: "NordPass exports CSV. Import it on device, nothing is uploaded.",
    migrationFr: "NordPass exporte en CSV. Importez sur l'appareil, rien n'est envoyé."
  },
  vaultwarden: {
    titleEn: "Vaultwarden and VaultKeepR, Compared",
    titleFr: "Vaultwarden et VaultKeepR, comparés",
    descriptionEn: "Vaultwarden is a self-hosted Bitwarden-compatible server you must operate. VaultKeepR needs no server: keys stay on device and ciphertext syncs over IPFS.",
    descriptionFr: "Vaultwarden est un serveur auto-hébergé compatible Bitwarden à exploiter. VaultKeepR n'a pas de serveur : les clés restent locales, le chiffré passe par IPFS.",
    h1En: "Self-hosted server, personal node, or managed cloud",
    h1Fr: "Serveur auto-hébergé ou aucun serveur du tout",
    verdict: {
      en: [
        "Switch if you would rather not patch, back up and expose a server.",
        "Switch if you want sync to work without a domain name or TLS certificate.",
        "Stay if you need the Bitwarden clients and already operate infrastructure."
      ],
      fr: [
        "Changez si vous préférez ne pas patcher, sauvegarder et exposer un serveur.",
        "Changez si vous voulez synchroniser sans nom de domaine ni certificat TLS.",
        "Restez si vous tenez aux clients Bitwarden et exploitez déjà une infrastructure."
      ]
    },
    migrationEn: "A Vaultwarden export is a Bitwarden JSON or CSV. Import it locally.",
    migrationFr: "Un export Vaultwarden est un JSON ou CSV Bitwarden. Importez en local."
  },
  keeper: {
    titleEn: "Keeper Alternative, No Seat Licence",
    titleFr: "Alternative à Keeper, sans licence par siège",
    descriptionEn: "Keeper sells seat-based business licences on hosted infrastructure. VaultKeepR is free for individuals, accountless, and encrypts on your device first.",
    descriptionFr: "Keeper vend des licences par siège sur une infrastructure hébergée. VaultKeepR est gratuit pour les particuliers, sans compte, et chiffre d'abord en local.",
    h1En: "A Keeper alternative for people, not procurement teams",
    h1Fr: "Une alternative à Keeper pour les personnes, pas pour les achats",
    verdict: {
      en: [
        "Switch if you are an individual and do not need compliance reporting.",
        "Switch if you want a licence-free personal vault with no renewal date.",
        "Stay if you need SCIM provisioning, SIEM export or an assigned account manager."
      ],
      fr: [
        "Changez si vous êtes un particulier sans besoin de rapports de conformité.",
        "Changez pour un coffre personnel sans licence ni date de renouvellement.",
        "Restez si vous avez besoin de provisioning SCIM, d'export SIEM ou d'un compte dédié."
      ]
    },
    migrationEn: "Keeper exports CSV or a JSON backup. Import the CSV locally.",
    migrationFr: "Keeper exporte en CSV ou sauvegarde JSON. Importez le CSV en local."
  },
  roboform: {
    titleEn: "RoboForm Alternative, No Email Signup",
    titleFr: "Alternative à RoboForm, sans inscription e-mail",
    descriptionEn: "RoboForm has a free tier capped at one device and syncs through its own service. VaultKeepR is free across devices with no email, no account and local encryption.",
    descriptionFr: "RoboForm plafonne son offre gratuite à un appareil et synchronise via son service. VaultKeepR est gratuit multi-appareils, sans e-mail ni compte.",
    h1En: "A RoboForm alternative without the one-device cap",
    h1Fr: "Une alternative à RoboForm sans la limite d'un appareil",
    verdict: {
      en: [
        "Switch if the free tier's one-device limit is what pushed you here.",
        "Switch if you want form filling without an account to log into.",
        "Stay if you depend on RoboForm's legacy desktop app or its password generator presets."
      ],
      fr: [
        "Changez si la limite d'un appareil en gratuit est ce qui vous amène ici.",
        "Changez pour remplir des formulaires sans compte à ouvrir.",
        "Restez si vous dépendez de l'application de bureau historique ou de ses préréglages."
      ]
    },
    migrationEn: "RoboForm exports CSV from the desktop app. Import it locally.",
    migrationFr: "RoboForm exporte en CSV depuis l'application de bureau. Importez en local."
  },
  enpass: {
    titleEn: "Enpass Alternative, No Licence Key",
    titleFr: "Alternative à Enpass, sans clé de licence",
    descriptionEn: "Enpass sells a one-time licence and stores your vault in your own cloud account. VaultKeepR is free, accountless and syncs ciphertext through IPFS instead.",
    descriptionFr: "Enpass vend une licence à vie et stocke votre coffre dans votre cloud. VaultKeepR est gratuit, sans compte, et synchronise le chiffré via IPFS.",
    h1En: "An Enpass alternative with no licence and no cloud folder",
    h1Fr: "Une alternative à Enpass sans licence ni dossier cloud",
    verdict: {
      en: [
        "Switch if you want to stop paying per platform or per major version.",
        "Switch if you do not want your vault sitting in a consumer cloud drive.",
        "Stay if you specifically want iCloud, OneDrive or Google Drive as your sync layer."
      ],
      fr: [
        "Changez si vous ne voulez plus payer par plateforme ou par version majeure.",
        "Changez si vous refusez que le coffre repose dans un cloud grand public.",
        "Restez si vous voulez précisément iCloud, OneDrive ou Google Drive comme sync."
      ]
    },
    migrationEn: "Enpass exports a JSON or CSV backup. Import the CSV locally.",
    migrationFr: "Enpass exporte une sauvegarde JSON ou CSV. Importez le CSV en local."
  },
  lesspass: {
    titleEn: "LessPass Alternative, Stored Vault",
    titleFr: "Alternative à LessPass, coffre stocké",
    descriptionEn: "LessPass recomputes passwords from a master password, site and counter, with nothing stored. VaultKeepR stores an encrypted vault, so changing a site's rules cannot lock you out.",
    descriptionFr: "LessPass recalcule les mots de passe à partir du maître, du site et d'un compteur, sans stockage. VaultKeepR stocke un coffre chiffré, donc vos accès restent modifiables.",
    h1En: "When a stateless generator is not enough",
    h1Fr: "Quand un générateur sans stockage ne suffit plus",
    verdict: {
      en: [
        "Switch if changing a site's password rules has ever locked you out of LessPass.",
        "Switch if you need to store notes, TOTP secrets or card data, not just passwords.",
        "Stay if you want zero stored data and accept recomputing every credential."
      ],
      fr: [
        "Changez si un changement de règles côté site vous a déjà bloqué avec LessPass.",
        "Changez si vous devez stocker des notes, des secrets TOTP ou des cartes.",
        "Restez si vous voulez zéro donnée stockée et acceptez de tout recalculer."
      ]
    },
    migrationEn: "LessPass stores nothing to export: recreate the entries you still use.",
    migrationFr: "LessPass ne stocke rien à exporter : recréez les entrées encore utilisées."
  },
  spectre: {
    titleEn: "Spectre Alternative, Encrypted Storage",
    titleFr: "Alternative à Spectre, stockage chiffré",
    descriptionEn: "Spectre derives passwords from a master secret and a site tag instead of storing a vault. VaultKeepR keeps an encrypted vault so credentials survive rule changes and device loss.",
    descriptionFr: "Spectre dérive les mots de passe d'un secret maître et d'un identifiant de site sans coffre. VaultKeepR conserve un coffre chiffré, résistant aux changements de règles.",
    h1En: "A Spectre alternative that stores what you cannot recompute",
    h1Fr: "Une alternative à Spectre qui stocke ce qui ne se recalcule pas",
    verdict: {
      en: [
        "Switch if you have ever lost access after a site changed its password policy.",
        "Switch if you need to keep recovery codes, notes and TOTP secrets.",
        "Stay if you want a deterministic algorithm and nothing at rest."
      ],
      fr: [
        "Changez si vous avez déjà perdu un accès après un changement de politique.",
        "Changez si vous devez conserver codes de secours, notes et secrets TOTP.",
        "Restez si vous voulez un algorithme déterministe et rien au repos."
      ]
    },
    migrationEn: "Spectre stores no vault: recreate the credentials you still need.",
    migrationFr: "Spectre ne stocke pas de coffre : recréez les identifiants utiles."
  }
};

export function getCompareSeo(slug: string): CompareSeoEntry | undefined {
  return COMPARE_SEO[slug];
}
