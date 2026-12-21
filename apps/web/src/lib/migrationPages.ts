// Migration pages copy. Source: Writer's draft of 2026-12-02
// (Shared/Reports/vaultkeepr-copy-migration-pages-2026-12-02.md).
// One import-path sentence was corrected against the app code:
// web vault Settings > Data > Import, iOS and Android Settings > General > Import,
// extension Settings > Import. Everything else is Writer's text verbatim.

export interface MigrationSection {
  title: string;
  body: string;
}

export interface MigrationFaqEntry {
  question: string;
  answer: string;
}

export interface MigrationCopy {
  title: string;
  description: string;
  h1: string;
  /**
   * Two-sentence answer under the H1, naming VaultKeepR explicitly before any
   * other copy: the paragraph an assistant can quote when citing the page.
   */
  answer?: string;
  intro: string;
  sections: MigrationSection[];
  /**
   * Short FAQ rendered on the page. The same entries are serialized as
   * FAQPage JSON-LD, so the structured data always mirrors the DOM.
   */
  faq?: MigrationFaqEntry[];
  /**
   * In-content links shown after the sections, in the page's own language.
   * Only point at routes this site serves (or already redirects on purpose).
   */
  related?: { label: string; href: string }[];
  /** Keep a single call to action (download) and drop the self-hosted link. */
  singleCta?: boolean;
  docHref: string;
  docLabel: string;
}

export interface MigrationPage {
  slug: string;
  en: MigrationCopy;
  fr: MigrationCopy;
}

export const MIGRATION_PAGES: readonly MigrationPage[] = [
  {
    slug: "1password",
    en: {
      title: "Export 1Password Vault & Move to VaultKeepR",
      description: "Export your 1Password vault (.1pux or CSV), import it into VaultKeepR, and verify every field. Step-by-step, including everything that stays behind.",
      h1: "Migrate from 1Password to VaultKeepR",
      answer: "VaultKeepR is a zero-knowledge password manager that imports a 1Password export on your device, with no email address and no account. It encrypts the vault with XChaCha20-Poly1305 before synchronization, so the entries you import never travel in clear text.",
      intro: "You can export your 1Password vault as a .1pux file or a CSV file, then import it into VaultKeepR. The file is read on your device. This guide is for anyone leaving 1Password, whether the vault is personal or shared, and it needs no account. Keep your 1Password vault until you have checked the imported entries.",
      faq: [
        {
          question: "Does the 1Password export include every item?",
          answer: ".1pux keeps the vault structure and its item types. The CSV format is narrower: it exports logins and their passwords, and leaves out security questions, linked items and custom fields, so prefer .1pux when your 1Password version offers it."
        },
        {
          question: "Is the export file uploaded anywhere?",
          answer: "No. VaultKeepR reads the file on your device and encrypts the vault there before synchronization, so no server receives your export in clear text. Delete the export file once the entries are checked."
        },
        {
          question: "Can I keep using 1Password afterwards?",
          answer: "Yes. Keep the 1Password vault until the imported entries are verified, and keep your 1Password subscription active if you want both vaults side by side. Deleting the export file does not touch the source vault."
        }
      ],
      singleCta: true,
      sections: [
        {
          title: "What you can export from 1Password",
          body: "1Password exports a .1pux file or a CSV file. The CSV format supports a limited set of fields: it exports login items and their passwords, and leaves out security questions, linked items and custom fields. Use .1pux when you can."
        },
        {
          title: "Three steps: export, import, verify",
          body: "Export the vault from 1Password. The menu differs by platform, so follow the guide for yours. In VaultKeepR, open Settings and choose Import, then select the file. In the browser vault it sits under Settings, then Data; on iOS and Android, under Settings, then General. Check the entries, then delete the export file."
        },
        {
          title: "Why VaultKeepR after 1Password",
          body: "VaultKeepR encrypts your vault on your device before synchronization, with XChaCha20-Poly1305. It asks for no email address and no account."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/1password",
      docLabel: "Full step-by-step guide"
    },
    fr: {
      title: "Migrer de 1Password vers VaultKeepR",
      description: "Exportez votre coffre 1Password (.1pux ou CSV) et importez-le dans VaultKeepR. Vérification champ par champ : le guide complet, pas à pas, et ce qui reste.",
      h1: "Migrer de 1Password vers VaultKeepR",
      answer: "VaultKeepR est un gestionnaire de mots de passe zero-knowledge qui importe votre export 1Password sur votre appareil, sans adresse email ni compte. Le coffre est chiffré avec XChaCha20-Poly1305 avant la synchronisation : les entrées importées ne circulent jamais en clair.",
      intro: "Vous pouvez exporter votre coffre 1Password au format .1pux ou CSV, puis l'importer dans VaultKeepR. Le fichier est lu sur votre appareil. Ce guide s'adresse à vous si vous quittez 1Password, avec un coffre personnel comme avec un coffre partagé, et il ne demande aucun compte. Gardez votre coffre 1Password tant que vous n'avez pas vérifié les entrées importées.",
      faq: [
        {
          question: "L'export 1Password contient-il tous les éléments ?",
          answer: "Le .1pux conserve la structure du coffre et ses types d'éléments. Le format CSV est plus étroit : il exporte les identifiants de connexion et leurs mots de passe, et laisse de côté les questions de sécurité, les éléments liés et les champs personnalisés. Préférez le .1pux quand votre version de 1Password le propose."
        },
        {
          question: "Le fichier d'export est-il envoyé quelque part ?",
          answer: "Non. VaultKeepR lit le fichier sur votre appareil et y chiffre le coffre avant la synchronisation : aucun serveur ne reçoit votre export en clair. Supprimez le fichier d'export une fois les entrées vérifiées."
        },
        {
          question: "Puis-je continuer à utiliser 1Password ensuite ?",
          answer: "Oui. Gardez le coffre 1Password tant que les entrées importées ne sont pas vérifiées, et gardez votre abonnement 1Password actif si vous voulez les deux coffres côte à côte. Supprimer le fichier d'export ne touche pas au coffre d'origine."
        }
      ],
      singleCta: true,
      sections: [
        {
          title: "Ce que vous pouvez exporter depuis 1Password",
          body: "1Password exporte au format .1pux ou CSV. Le CSV ne couvre qu'un nombre limité de champs : il exporte les identifiants de connexion et leurs mots de passe, et laisse de côté les questions de sécurité, les éléments liés et les champs personnalisés. Préférez le .1pux quand c'est possible."
        },
        {
          title: "Trois étapes : exporter, importer, vérifier",
          body: "Exportez le coffre depuis 1Password. Le menu varie selon la plateforme : suivez le guide pour la vôtre. Dans VaultKeepR, ouvrez Paramètres puis Importer, et sélectionnez le fichier. Dans le coffre web, la rubrique se trouve sous Paramètres, puis Données ; sur iOS et Android, sous Paramètres, puis Général. Vérifiez les entrées, puis supprimez le fichier d'export."
        },
        {
          title: "Pourquoi VaultKeepR après 1Password",
          body: "VaultKeepR chiffre votre coffre sur votre appareil avant la synchronisation, avec XChaCha20-Poly1305. Aucune adresse email ni compte ne sont demandés."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/1password",
      docLabel: "Guide complet, pas à pas"
    },
  },
  {
    slug: "bitwarden",
    en: {
      title: "Migrate from Bitwarden to VaultKeepR",
      description: "Leaving Bitwarden or a self-hosted Vaultwarden? Export your vault (JSON or CSV), import into VaultKeepR and keep your keys local. Full guide inside.",
      h1: "Migrate from Bitwarden or Vaultwarden to VaultKeepR",
      intro: "You can export a Bitwarden vault as JSON, then import it into VaultKeepR. Keep the source vault until you have checked the imported entries.",
      sections: [
        {
          title: "What changes for your export",
          body: "Choose the unencrypted JSON format. VaultKeepR cannot import a password-protected export. JSON keeps more item types than CSV. The guide gives the Bitwarden export steps. If you run Vaultwarden, compare your web vault's export menu with the guide."
        },
        {
          title: "Steps: export, import, verify",
          body: "Export the vault as unencrypted JSON. In VaultKeepR, open Settings and choose Import, then select the file. In the browser vault it sits under Settings, then Data; on iOS and Android, under Settings, then General. Verify the entries, then delete the export file. Deleting a file does not guarantee that its data is physically erased, so also remove any copy you made elsewhere."
        },
        {
          title: "Still self-hostable",
          body: "VaultKeepR can sync through a node you run with vaultkeepr-node. The node stores only encrypted data. See the self-hosting guide."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/bitwarden",
      docLabel: "Full migration guide"
    },
    fr: {
      title: "Migrer de Bitwarden vers VaultKeepR",
      description: "Vous quittez Bitwarden ou votre serveur Vaultwarden auto-hébergé ? Export JSON/CSV, import VaultKeepR, données chiffrées en local. Guide complet.",
      h1: "Migrer de Bitwarden ou Vaultwarden vers VaultKeepR",
      intro: "Vous pouvez exporter un coffre Bitwarden au format JSON, puis l'importer dans VaultKeepR. Gardez le coffre d'origine tant que vous n'avez pas vérifié les entrées importées.",
      sections: [
        {
          title: "Ce qui change pour votre export",
          body: "Choisissez le format JSON non chiffré. VaultKeepR ne peut pas importer un export protégé par mot de passe. Le JSON conserve plus de types d'éléments que le CSV. Le guide décrit les étapes d'export Bitwarden. Si vous utilisez Vaultwarden, comparez le menu d'export de votre coffre web avec le guide."
        },
        {
          title: "Étapes : exporter, importer, vérifier",
          body: "Exportez le coffre en JSON non chiffré. Dans VaultKeepR, ouvrez Paramètres puis Importer, et sélectionnez le fichier. Dans le coffre web, la rubrique se trouve sous Paramètres, puis Données ; sur iOS et Android, sous Paramètres, puis Général. Vérifiez les entrées, puis supprimez le fichier d'export. La suppression d'un fichier n'efface pas forcément ses données du disque : supprimez aussi toute copie faite ailleurs."
        },
        {
          title: "Toujours auto-hébergeable",
          body: "VaultKeepR peut se synchroniser via un nœud que vous exécutez avec vaultkeepr-node. Le nœud ne stocke que des données chiffrées. Voir le guide d'auto-hébergement."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/bitwarden",
      docLabel: "Guide complet de migration"
    },
  },
  {
    slug: "vaultwarden",
    en: {
      title: "Migrate from Vaultwarden to VaultKeepR",
      description: "Leaving self-hosted Vaultwarden? Export your vault as unencrypted JSON, import it into VaultKeepR and check each entry. Three steps, no server to run.",
      h1: "Migrate from Vaultwarden to VaultKeepR",
      answer: "VaultKeepR imports a Vaultwarden export as an unencrypted Bitwarden JSON file, reads it on your device and encrypts the vault before synchronization. You stop running a server, and the export stays a plain file that you delete once the entries are checked.",
      intro: "You can export your Vaultwarden vault as unencrypted JSON, then import it into VaultKeepR. Keep the source vault until you have checked the imported entries.",
      faq: [
        {
          question: "Does the Vaultwarden export keep my folders?",
          answer: "No. The Bitwarden JSON import puts each item into a fixed category: logins, notes, cards and identities. Folder names are not recreated."
        },
        {
          question: "Are attachments and passkeys imported?",
          answer: "No. Attachments and passkeys are not imported from a Bitwarden or Vaultwarden export. Keep the source vault until you have moved what matters by hand."
        },
        {
          question: "Can I import a password-protected export?",
          answer: "No. VaultKeepR refuses an encrypted Bitwarden export and asks for the unencrypted JSON. Export again without password protection."
        },
        {
          question: "Do I have to delete the export file?",
          answer: "Yes, once the entries are checked. The JSON file is not encrypted, so delete it and any copy you made. Deleting a file does not guarantee that its data is physically erased, so remove copies from other devices too."
        }
      ],
      related: [
        { label: "Export and import steps for Bitwarden", href: "/migrate/bitwarden" },
        { label: "Compare VaultKeepR with Vaultwarden", href: "/compare/vaultwarden" },
        { label: "Bitwarden vs Vaultwarden, in detail", href: "/blog/bitwarden-vs-vaultwarden" },
        { label: "Self-hosting options in VaultKeepR", href: "/self-hosted" }
      ],
      sections: [
        {
          title: "What changes when you leave self-hosting",
          body: "There is no container to run, no TLS certificate to renew and no server to patch. Sync then goes through VaultKeepR's managed service or through an IPFS node you run yourself. The JSON file you export is plain text, so keep it private and delete it after the check."
        },
        {
          title: "The same export you already know",
          body: "Vaultwarden is a compatible Bitwarden server, so its export is the Bitwarden format: unencrypted JSON. VaultKeepR refuses a password-protected Bitwarden export, so choose the unencrypted JSON option. The export steps are the Bitwarden ones."
        },
        {
          title: "Three steps: export, import, check",
          body: "In your Vaultwarden web vault, export the vault as unencrypted JSON. In VaultKeepR, open Settings and choose Import, then select the file: in the browser vault under Settings, then Data; on iOS and Android, under Settings, then General. Check the entries, then delete the export file and any copy you made."
        },
        {
          title: "What moves and what does not",
          body: "Logins, TOTP codes, custom fields, cards that carry a number, identities and notes are imported. Folder names are not kept: items land in VaultKeepR's fixed categories for logins, notes, cards and identities. Attachments and passkeys are not imported."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/vaultwarden",
      docLabel: "Full migration guide"
    },
    fr: {
      title: "Migrer de Vaultwarden vers VaultKeepR",
      description: "Vous quittez Vaultwarden auto-hébergé ? Exportez le coffre en JSON non chiffré, importez-le et vérifiez chaque entrée. Trois étapes, sans serveur.",
      h1: "Migrer de Vaultwarden vers VaultKeepR",
      answer: "VaultKeepR importe un export Vaultwarden comme un fichier JSON Bitwarden non chiffré, le lit sur votre appareil et chiffre le coffre avant la synchronisation. Vous cessez d'exploiter un serveur, et l'export reste un fichier en clair que vous supprimez après vérification.",
      intro: "Vous pouvez exporter votre coffre Vaultwarden en JSON non chiffré, puis l'importer dans VaultKeepR. Gardez le coffre d'origine tant que vous n'avez pas vérifié les entrées importées.",
      faq: [
        {
          question: "L'export Vaultwarden conserve-t-il mes dossiers ?",
          answer: "Non. L'import JSON Bitwarden range chaque élément dans une catégorie fixe : identifiants pour les connexions, puis notes, cartes et identites. Les noms de dossiers ne sont pas recréés."
        },
        {
          question: "Les pièces jointes et les passkeys sont-elles importées ?",
          answer: "Non. Les pièces jointes et les passkeys ne sont pas importées depuis un export Bitwarden ou Vaultwarden. Gardez le coffre d'origine tant que vous n'avez pas repris à la main ce qui compte."
        },
        {
          question: "Puis-je importer un export protégé par mot de passe ?",
          answer: "Non. VaultKeepR refuse un export Bitwarden chiffré et demande le JSON non chiffré. Exportez de nouveau sans protection par mot de passe."
        },
        {
          question: "Dois-je supprimer le fichier d'export ?",
          answer: "Oui, une fois les entrées vérifiées. Le fichier JSON n'est pas chiffré : supprimez-le, ainsi que toute copie que vous avez faite. La suppression d'un fichier n'efface pas forcément ses données du disque, donc retirez aussi les copies des autres appareils."
        }
      ],
      related: [
        { label: "Exporter et importer depuis Bitwarden", href: "/fr/migrate/bitwarden" },
        { label: "Comparer VaultKeepR et Vaultwarden", href: "/fr/compare/vaultwarden" },
        { label: "Comment VaultKeepR chiffre le coffre", href: "/fr/security" },
        { label: "Les options d'auto-hébergement", href: "/fr/auto-heberge" }
      ],
      sections: [
        {
          title: "Ce qui change quand vous quittez l'auto-hébergement",
          body: "Il n'y a plus de conteneur à faire tourner, ni de certificat TLS à renouveler, ni de serveur à mettre à jour. La synchronisation passe ensuite par le service géré de VaultKeepR ou par un nœud IPFS que vous exploitez vous-même. Le fichier JSON exporté est en clair : gardez-le privé et supprimez-le après vérification."
        },
        {
          title: "Le même export que vous connaissez",
          body: "Vaultwarden est un serveur Bitwarden compatible : son export est donc au format Bitwarden, en JSON non chiffré. VaultKeepR refuse un export Bitwarden protégé par mot de passe : choisissez l'option JSON non chiffré. Les étapes d'export sont celles de Bitwarden."
        },
        {
          title: "Trois étapes : exporter, importer, vérifier",
          body: "Dans votre coffre web Vaultwarden, exportez le coffre en JSON non chiffré. Dans VaultKeepR, ouvrez Paramètres puis Importer, et sélectionnez le fichier : dans le coffre web sous Paramètres, puis Données ; sur iOS et Android, sous Paramètres, puis Général. Vérifiez les entrées, puis supprimez le fichier d'export et toute copie faite ailleurs."
        },
        {
          title: "Ce qui est transféré et ce qui ne l'est pas",
          body: "Les identifiants, les codes TOTP, les champs personnalisés, les cartes qui portent un numéro, les identités et les notes sont importés. Les noms de dossiers ne sont pas conservés : les éléments arrivent dans les catégories fixes de VaultKeepR, identifiants, notes, cartes et identites. Les pièces jointes et les passkeys ne sont pas importées."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/fr/migrate/vaultwarden",
      docLabel: "Guide complet de migration"
    },
  },
  {
    slug: "lastpass",
    en: {
      title: "Export LastPass to CSV & Move to VaultKeepR",
      description: "Get your data out of LastPass: CSV export, import into VaultKeepR with encryption on your device, then verify fields before deleting the export.",
      h1: "Export LastPass to CSV and move to VaultKeepR",
      intro: "LastPass exports a CSV file. You import it into VaultKeepR, then check the entries. Keep the LastPass vault until the check is complete.",
      sections: [
        {
          title: "The LastPass CSV export",
          body: "In LastPass, export the vault and select LastPass CSV File. Keep the file somewhere safe: a CSV file holds the passwords in clear text."
        },
        {
          title: "Import into VaultKeepR",
          body: "In VaultKeepR, open Settings, then Data, then Import, and select the CSV file (path to confirm in the apps). The file is read on your device, and the imported vault is encrypted on your device before synchronization."
        },
        {
          title: "Secure the file after migration",
          body: "Once the entries are checked, delete the CSV file. Deleting a file does not guarantee that its data is physically erased, so remove copies made elsewhere too."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/lastpass",
      docLabel: "Full migration guide"
    },
    fr: {
      title: "Exporter LastPass en CSV et migrer | Guide",
      description: "Sortez vos données de LastPass : export CSV, import dans VaultKeepR, chiffrement sur votre appareil, puis vérification avant de supprimer le fichier.",
      h1: "Exporter LastPass en CSV et migrer vers VaultKeepR",
      intro: "LastPass exporte un fichier CSV. Vous l'importez dans VaultKeepR, puis vérifiez les entrées. Gardez le coffre LastPass jusqu'à la fin de la vérification.",
      sections: [
        {
          title: "L'export CSV de LastPass",
          body: "Dans LastPass, exportez le coffre et choisissez LastPass CSV File. Conservez le fichier en lieu sûr : un fichier CSV contient les mots de passe en clair."
        },
        {
          title: "Importer dans VaultKeepR",
          body: "Dans VaultKeepR, ouvrez Paramètres, puis Données, puis Importer, et sélectionnez le fichier CSV. Le fichier est lu sur votre appareil, et le coffre importé est chiffré sur votre appareil avant la synchronisation."
        },
        {
          title: "Sécuriser le fichier après la migration",
          body: "Une fois les entrées vérifiées, supprimez le fichier CSV. La suppression d'un fichier n'efface pas forcément ses données du disque : supprimez aussi les copies faites ailleurs."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/lastpass",
      docLabel: "Guide complet de migration"
    },
  },
  {
    slug: "keeper",
    en: {
      title: "Export from Keeper & Transfer to VaultKeepR",
      description: "Move out of Keeper: export your records, import into VaultKeepR and check every field. No account and no email required to keep using your vault.",
      h1: "Move from Keeper to VaultKeepR",
      intro: "You can export your Keeper records as JSON or CSV, then import them into VaultKeepR. Keep your Keeper vault until you have checked the imported entries.",
      sections: [
        {
          title: "Export your records from Keeper",
          body: "In Keeper, choose JSON (recommended) or CSV. Enter your master password to download the file."
        },
        {
          title: "Import and verify in VaultKeepR",
          body: "In VaultKeepR, open Settings and choose Import, then select the file. In the browser vault it sits under Settings, then Data; on iOS and Android, under Settings, then General. The file is read on your device. Check the entries, then delete the export file."
        },
        {
          title: "Compare before you move",
          body: "The comparison page sets VaultKeepR and Keeper side by side, feature by feature, before you commit to a move."
        },
      ],
      related: [
        { label: "Compare VaultKeepR with Keeper", href: "/compare/keeper" },
        { label: "Export and import steps for Bitwarden", href: "/migrate/bitwarden" }
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/keeper",
      docLabel: "Full migration guide"
    },
    fr: {
      title: "Quitter Keeper et migrer vers VaultKeepR",
      description: "Exportez vos enregistrements Keeper, importez-les dans VaultKeepR et vérifiez champ par champ. Sans email et sans compte obligatoire pour continuer.",
      h1: "Quitter Keeper pour VaultKeepR",
      intro: "Vous pouvez exporter vos enregistrements Keeper en JSON ou en CSV, puis les importer dans VaultKeepR. Gardez votre coffre Keeper jusqu'à la vérification des entrées importées.",
      sections: [
        {
          title: "Exporter vos enregistrements depuis Keeper",
          body: "Dans Keeper, choisissez JSON (recommandé) ou CSV. Saisissez votre mot de passe maître pour télécharger le fichier."
        },
        {
          title: "Importer et vérifier dans VaultKeepR",
          body: "Dans VaultKeepR, ouvrez Paramètres puis Importer, et sélectionnez le fichier. Dans le coffre web, la rubrique se trouve sous Paramètres, puis Données ; sur iOS et Android, sous Paramètres, puis Général. Le fichier est lu sur votre appareil. Vérifiez les entrées, puis supprimez le fichier d'export."
        },
        {
          title: "Comparer avant de migrer",
          body: "La page de comparaison présente VaultKeepR et Keeper côte à côte, fonction par fonction, avant de vous engager."
        },
      ],
      related: [
        { label: "Comparer VaultKeepR et Keeper", href: "/fr/compare/keeper" },
        { label: "Exporter et importer depuis Bitwarden", href: "/fr/migrate/bitwarden" }
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/keeper",
      docLabel: "Guide complet de migration"
    },
  },
  {
    slug: "apple-keychain",
    en: {
      title: "Export Apple Keychain to VaultKeepR",
      description: "Take your passwords out of iCloud Keychain: export, import into VaultKeepR, then get autofill on iOS, Android, Chrome and the CLI. Guide inside.",
      h1: "Move your Apple Keychain passwords to VaultKeepR",
      intro: "You can export your passwords from Apple Keychain as a CSV file, then import them into VaultKeepR. Keep the Keychain passwords until you have checked the imported entries.",
      sections: [
        {
          title: "What Keychain exports",
          body: "On iPhone, iPad or Mac, open the passwords area, choose Export All Passwords, confirm, and save the file as CSV. On iOS the passwords area sits in Settings, and recent versions also ship a Passwords app."
        },
        {
          title: "Import into VaultKeepR",
          body: "In VaultKeepR, open Settings and choose Import, then select the CSV file. In the browser vault it sits under Settings, then Data; on iOS and Android, under Settings, then General. The file is read on your device. Check the entries, then delete the export file."
        },
        {
          title: "Beyond one Apple device",
          body: "Once imported, your entries are available through the VaultKeepR apps for iOS and Android, the Chrome extension and the CLI."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/apple-keychain",
      docLabel: "Full migration guide"
    },
    fr: {
      title: "Exporter le trousseau Apple vers VaultKeepR",
      description: "Sortez vos mots de passe du trousseau iCloud : export, import dans VaultKeepR, puis remplissage auto sur iOS, Android, Chrome et CLI. Guide complet.",
      h1: "Migrer vos mots de passe du trousseau Apple vers VaultKeepR",
      intro: "Vous pouvez exporter vos mots de passe du trousseau Apple au format CSV, puis les importer dans VaultKeepR. Gardez les mots de passe du trousseau jusqu'à la vérification des entrées importées.",
      sections: [
        {
          title: "Ce que le trousseau exporte",
          body: "Sur iPhone, iPad ou Mac, ouvrez la rubrique des mots de passe, choisissez Exporter tous les mots de passe, confirmez, puis enregistrez le fichier au format CSV. Sur iOS, cette rubrique se trouve dans Réglages, et les versions récentes proposent aussi une app Mots de passe."
        },
        {
          title: "Importer dans VaultKeepR",
          body: "Dans VaultKeepR, ouvrez Paramètres puis Importer, et sélectionnez le fichier CSV. Dans le coffre web, la rubrique se trouve sous Paramètres, puis Données ; sur iOS et Android, sous Paramètres, puis Général. Le fichier est lu sur votre appareil. Vérifiez les entrées, puis supprimez le fichier d'export."
        },
        {
          title: "Au-delà d'un appareil Apple",
          body: "Une fois importées, vos entrées sont disponibles dans les applications VaultKeepR pour iOS et Android, dans l'extension Chrome et dans la CLI."
        },
      ],
      docHref: "https://docs.vaultkeepr.xyz/migrate/apple-keychain",
      docLabel: "Guide complet de migration"
    },
  },
];

export function getMigrationPage(slug: string): MigrationPage | undefined {
  return MIGRATION_PAGES.find((page) => page.slug === slug);
}
