/**
 * Per-competitor prose for /compare/<slug>.
 *
 * Why this file exists: the comparison tables are necessarily similar from one
 * competitor to the next (same rows, same product on the left). Measured
 * 8-word shingle overlap across the 15 English pages was 0.37 after the verdict
 * blocks landed, against a 0.25 target. Two paragraphs of competitor-specific
 * prose per page is what actually moves that number.
 *
 * Rules: no invented figures. Only architecture, product model, and migration
 * mechanics that are verifiable from the vendor's own documentation or from our
 * import parsers. No em dash.
 */
export type DeepDive = { en: string[]; fr: string[]; };

export const COMPARE_DEEP_DIVE: Record<string, DeepDive> = {
  "1password": {
    en: [
      "1Password is built around a subscription and a hosted service. Your vault lives in their infrastructure, the clients talk to it, and features such as Watchtower, travel mode and shared vaults assume that service is reachable. The encryption model is sound: the company documents Secret Key plus account password derivation, and the servers hold ciphertext. The trade-off is structural rather than cryptographic. Access, billing and recovery all pass through one vendor and one account.",
      "Moving your data is the easy part: 1Password exports CSV and 1PUX, and both parsers run on your device here, so nothing is uploaded to convert it. The part that does not transfer is behaviour. Watchtower findings, travel mode, shared vault permissions and item history have no equivalent, and any 2FA codes stored as one-time password fields have to be re-enrolled rather than copied."
    ],
    fr: [
      "1Password repose sur un abonnement et un service hébergé. Votre coffre vit dans son infrastructure, les clients dialoguent avec elle, et des fonctions comme Watchtower, le mode voyage ou les coffres partagés supposent que ce service répond. Le modèle cryptographique est solide : Secret Key plus mot de passe de compte, serveurs qui détiennent du chiffré. Le compromis est structurel, pas cryptographique. Accès, facturation et récupération passent par un seul éditeur et un seul compte.",
      "Transférer les données est la partie simple : 1Password exporte en CSV et en 1PUX, et les deux analyseurs tournent ici sur votre appareil, donc rien n'est envoyé pour la conversion. Ce qui ne suit pas, c'est le comportement. Les alertes Watchtower, le mode voyage, les permissions de coffres partagés et l'historique des éléments n'ont pas d'équivalent, et les codes 2FA stockés en champs TOTP doivent être réenrôlés plutôt que copiés."
    ]
  },
  bitwarden: {
    en: [
      "Bitwarden is the closest equivalent in philosophy: open source clients, a documented encryption model, a free tier, and an official self-hosting option. The difference is where the account lives. Even self-hosted, you run a server that holds your encrypted vault, issues sessions, and needs updates, backups and TLS. Collections, organisations and the admin console are built on that server model, which is why teams find it hard to leave.",
      "Importing is straightforward: encrypted JSON or plain CSV, parsed locally. What surprises people is the folder and collection mapping. Personal folders become flat tags here, and shared collections simply do not exist, so anything your family or team relied on has to be replaced by sharing exported items manually. If you administer other people's vaults, stay where you are."
    ],
    fr: [
      "Bitwarden est le plus proche en philosophie : clients open source, modèle de chiffrement documenté, offre gratuite et auto-hébergement officiel. La différence est l'endroit où vit le compte. Même auto-hébergé, vous exploitez un serveur qui détient le coffre chiffré, émet des sessions et demande mises à jour, sauvegardes et TLS. Les collections, les organisations et la console d'administration reposent sur ce modèle serveur, ce qui rend le départ difficile pour une équipe.",
      "L'import est simple : JSON chiffré ou CSV clair, analysés en local. Ce qui surprend, c'est la correspondance des dossiers et collections. Les dossiers personnels deviennent des étiquettes plates ici, et les collections partagées n'existent pas : ce qui servait à votre famille ou votre équipe doit être partagé à la main. Si vous administrez les coffres d'autres personnes, restez où vous êtes."
    ]
  },
  lastpass: {
    en: [
      "LastPass is a hosted manager with a long feature history: shared folders, emergency access, a security dashboard and browser extensions on every platform. The 2022 incident matters less for what it changed in the cryptography than for what it changed in trust: encrypted vault backups left the service, and the protection of those copies then depended entirely on how strong each master password was. That is the argument for a design where the vendor never holds a complete vault copy.",
      "Export is a plain CSV, which is both convenient and the risk: the file is readable by anything on the machine until you delete it. Import it here and the parser runs client side, so the intermediate copy is the only exposure. Emergency access and shared folders have no direct equivalent; plan to re-invite people rather than migrate permissions."
    ],
    fr: [
      "LastPass est un gestionnaire hébergé avec un long historique de fonctions : dossiers partagés, accès d'urgence, tableau de bord de sécurité et extensions sur toutes les plateformes. L'incident de 2022 compte moins pour ce qu'il a changé dans la cryptographie que pour la confiance : des sauvegardes chiffrées de coffres ont quitté le service, et la protection de ces copies dépendait alors entièrement de la solidité de chaque mot de passe maître. C'est l'argument d'une conception où l'éditeur ne détient jamais une copie complète.",
      "L'export est un CSV en clair, à la fois pratique et risqué : le fichier est lisible par tout ce qui tourne sur la machine jusqu'à sa suppression. Importez-le ici, l'analyseur tourne côté client, la copie intermédiaire reste la seule exposition. L'accès d'urgence et les dossiers partagés n'ont pas d'équivalent direct : prévoyez de réinviter les personnes plutôt que de migrer des permissions."
    ]
  },
  protonpass: {
    en: [
      "Proton Pass inherits Proton's account system: one identity for mail, drive, calendar and passwords, with apps open sourced and encryption documented. The password manager itself is capable, and the alias integration is genuinely useful if you already route mail through Proton. The dependency is the account. Losing access to the Proton identity means losing the vault, and recovery follows Proton's rules rather than yours.",
      "Migration is clean because Proton Pass exports CSV and even includes the aliases you created. Those aliases keep working only while the Proton account exists, so decide before you delete anything. Here, imported items land as standard logins: notes, TOTP secrets and custom fields are preserved by the parser, but alias forwarding is not something this manager can take over."
    ],
    fr: [
      "Proton Pass hérite du système de comptes Proton : une identité pour le mail, le drive, l'agenda et les mots de passe, avec des applications open source et un chiffrement documenté. Le gestionnaire est solide, et l'intégration des alias est réellement utile si vous faites déjà passer votre courrier par Proton. La dépendance, c'est le compte. Perdre l'identité Proton revient à perdre le coffre, et la récupération suit les règles de Proton, pas les vôtres.",
      "La migration est propre : Proton Pass exporte en CSV et inclut même les alias créés. Ces alias ne fonctionnent que tant que le compte Proton existe, donc tranchez avant de supprimer quoi que ce soit. Ici, les éléments importés deviennent des identifiants standards : notes, secrets TOTP et champs personnalisés sont conservés par l'analyseur, mais le transfert d'alias n'est pas quelque chose que ce gestionnaire peut reprendre."
    ]
  },
  dashlane: {
    en: [
      "Dashlane sells a bundle: password manager, dark web monitoring, a VPN on some plans, and a polished onboarding that walks non-technical users through their first audit. Everything runs on Dashlane's hosted service and the clients are closed source. There is no free tier to fall back on, which is why most people arrive here looking for a way out of a renewal rather than a missing feature.",
      "Dashlane exports CSV or an encrypted archive. The archive needs Dashlane to decrypt, so the CSV is the practical path: it is plain text, so delete it once imported. What you lose is the monitoring feed and the VPN, which are simply different products. What you keep is every credential, including secure notes and identities, provided you check the export includes them before closing the account."
    ],
    fr: [
      "Dashlane vend un ensemble : gestionnaire, surveillance du dark web, VPN sur certaines offres et un parcours d'inscription très guidé pour les non-techniciens. Tout tourne sur le service hébergé de Dashlane et les clients sont fermés. Il n'y a pas d'offre gratuite de repli, ce qui explique que la plupart des visiteurs cherchent surtout à éviter un renouvellement.",
      "Dashlane exporte en CSV ou en archive chiffrée. L'archive exige Dashlane pour être déchiffrée, donc le CSV est la voie pratique : il est en clair, supprimez-le après import. Ce que vous perdez, c'est le flux de surveillance et le VPN, qui sont d'autres produits. Ce que vous gardez, ce sont vos identifiants, y compris les notes sécurisées et les identités, à condition de vérifier que l'export les contient avant de fermer le compte."
    ]
  },
  keepass: {
    en: [
      "KeePass is a file format and a desktop application, not a service. Your database is an encrypted .kdbx on disk, the key comes from a master password and optionally a key file, and synchronization is whatever you build around it: a network share, a cloud folder, a git repository. That freedom is also the workload. Every device needs a client, every conflict is yours to resolve, and every backup is a file you remembered to copy.",
      "Importing a KeePass database works through XML export rather than the .kdbx itself, so the intermediate file is unencrypted and should be removed immediately. Groups map to folders, attachments are preserved by the parser, and custom fields survive. What does not come across is the key file model: here the vault is unlocked by your master password, a passkey or a biometric, with Shamir shares for recovery."
    ],
    fr: [
      "KeePass est un format de fichier et une application de bureau, pas un service. Votre base est un .kdbx chiffré sur disque, la clé vient d'un mot de passe maître et éventuellement d'un fichier clé, et la synchronisation est ce que vous construisez autour : partage réseau, dossier cloud, dépôt git. Cette liberté est aussi une charge. Chaque appareil demande un client, chaque conflit est à résoudre, chaque sauvegarde est un fichier qu'il faut penser à copier.",
      "Importer une base KeePass passe par un export XML, pas par le .kdbx lui-même : le fichier intermédiaire est en clair et doit être supprimé aussitôt. Les groupes deviennent des dossiers, les pièces jointes sont conservées par l'analyseur, les champs personnalisés survivent. Ce qui ne suit pas, c'est le modèle du fichier clé : ici le coffre s'ouvre avec le mot de passe maître, une passkey ou la biométrie, avec des fragments Shamir pour la récupération."
    ]
  },
  "google-password-manager": {
    en: [
      "Google Password Manager is not a product you install, it is a feature of Chrome and Android. It works because it is already there: autofill on every site you visit, passkey support tied to the device, and a checkup page that flags reused and breached credentials. The catch is the account. Everything is scoped to your Google identity, and the vault is only as portable as Google's export allows.",
      "The export is a CSV from passwords.google.com, and it is plain text: import it here and delete it. Expect the usual gaps. Entries saved without a username come through with an empty field, notes are often truncated, and passkeys do not export at all, because they are bound to the device and to Google's credential provider. Re-enrol those after switching, service by service."
    ],
    fr: [
      "Google Password Manager n'est pas un produit qu'on installe, c'est une fonction de Chrome et d'Android. Il fonctionne parce qu'il est déjà là : remplissage sur chaque site, prise en charge des passkeys liée à l'appareil, et une page de contrôle qui signale les mots de passe réutilisés ou compromis. Le piège, c'est le compte. Tout est rattaché à votre identité Google, et le coffre n'est portable que dans la limite de l'export proposé.",
      "L'export est un CSV depuis passwords.google.com, en clair : importez-le ici puis supprimez-le. Attendez-vous aux lacunes habituelles. Les entrées sans identifiant arrivent avec un champ vide, les notes sont souvent tronquées, et les passkeys ne s'exportent pas du tout, car elles sont liées à l'appareil et au fournisseur d'identifiants de Google. Réenrôlez-les après la bascule, service par service."
    ]
  },
  "apple-keychain": {
    en: [
      "iCloud Keychain is deeply integrated and almost invisible: passwords sync through iCloud, autofill happens in Safari and in apps, and passkeys are stored in the same place as passwords. With Advanced Data Protection enabled, the keys are end-to-end encrypted and Apple cannot read them. The limitation is the ecosystem. There is no Windows or Linux client, and the vault is tied to an Apple ID rather than to a file or a device you control.",
      "Exporting is a macOS-only operation, through System Settings then Passwords, and it produces a CSV. Do it on the Mac, copy the file straight into the import screen, and delete it. Passkeys and verification codes do not come across, and shared password groups are not represented. If everyone in your household is on Apple hardware, the integration is worth more than the portability."
    ],
    fr: [
      "Trousseau iCloud est profondément intégré et presque invisible : les mots de passe synchronisent via iCloud, le remplissage se fait dans Safari et dans les apps, et les passkeys sont stockées au même endroit. Avec la Protection avancée des données, les clés sont chiffrées de bout en bout et Apple ne peut pas les lire. La limite, c'est l'écosystème. Pas de client Windows ni Linux, et un coffre rattaché à un identifiant Apple plutôt qu'à un fichier.",
      "L'export est une opération macOS uniquement, via Réglages puis Mots de passe, et produit un CSV. Faites-le sur le Mac, collez le fichier directement dans l'écran d'import, puis supprimez-le. Les passkeys et les codes de vérification ne suivent pas, et les groupes de mots de passe partagés ne sont pas représentés. Si tout votre foyer est sur du matériel Apple, l'intégration vaut plus que la portabilité."
    ]
  },
  nordpass: {
    en: [
      "NordPass is sold as part of the Nord security bundle. The manager itself is a conventional hosted vault with a free tier, sharing, a breach scanner and a data breach monitoring feed. The cryptography is documented and uses modern primitives, but the clients are closed and the account layer is Nord's. Most people encounter it because they already pay for NordVPN, not because they chose it on its own merits.",
      "NordPass exports CSV. VaultKeepR's generic CSV import reads the name, URL, username, password, notes and folder columns, so a login export lands in the vault with its folders. There is no dedicated NordPass importer: card and identity rows in that file are not carried over, and the breach monitoring feed, the password health score and shared items stay with the original service. One practical detail: if your subscription was bundled, cancelling the VPN may also close the vault, so export before you change the billing."
    ],
    fr: [
      "NordPass se vend dans l'offre de sécurité Nord. Le gestionnaire est un coffre hébergé classique avec offre gratuite, partage, scanner de fuites et flux de surveillance. La cryptographie est documentée et utilise des primitives modernes, mais les clients sont fermés et la couche de compte appartient à Nord. La plupart des utilisateurs le croisent parce qu'ils paient déjà NordVPN, pas parce qu'ils l'ont choisi.",
      "NordPass exporte en CSV. L'import CSV générique de VaultKeepR lit les colonnes nom, URL, identifiant, mot de passe, notes et dossier : un export de connexions arrive donc dans le coffre avec ses dossiers. Il n'existe pas d'importeur NordPass dédié : les lignes de cartes et d'identités de ce fichier ne sont pas reprises, et le flux de surveillance des fuites, le score de santé des mots de passe et les éléments partagés restent sur le service d'origine. Détail pratique : si l'abonnement était groupé, résilier le VPN peut aussi fermer le coffre, donc exportez avant de toucher à la facturation."
    ]
  },
  vaultwarden: {
    en: [
      "Vaultwarden is an independent Rust implementation of the Bitwarden server API, used to self-host a compatible backend on modest hardware. It is not the official server, it is a compatible one, and that distinction matters for updates, for compatibility with newer Bitwarden clients, and for the security posture of whatever machine you expose. What you gain is control: no vendor account, no subscription, your own backups.",
      "What you take on is operations. Patching, TLS certificates, database backups, and the decision of what happens when the host dies. Exporting from Vaultwarden produces standard Bitwarden JSON or CSV, which imports cleanly here. Organisations and collections disappear in the move, and anything your users stored as attachments should be checked before you decommission the instance."
    ],
    fr: [
      "Vaultwarden est une implémentation Rust indépendante de l'API serveur Bitwarden, utilisée pour auto-héberger un backend compatible sur du matériel modeste. Ce n'est pas le serveur officiel, c'est un serveur compatible, et cette nuance compte pour les mises à jour, la compatibilité avec les nouveaux clients Bitwarden et la sécurité de la machine exposée. Ce que vous gagnez, c'est le contrôle : pas de compte éditeur, pas d'abonnement.",
      "Ce que vous prenez en charge, c'est l'exploitation. Correctifs, certificats TLS, sauvegardes de base, et la décision de ce qui arrive quand l'hôte meurt. Un export Vaultwarden produit du JSON ou CSV Bitwarden standard, qui s'importe proprement ici. Les organisations et collections disparaissent au passage, et les pièces jointes stockées par vos utilisateurs doivent être vérifiées avant de décommissionner l'instance."
    ]
  },
  keeper: {
    en: [
      "Keeper is aimed at organisations: seat-based licensing, role-based access, audit trails, SCIM provisioning, SIEM export and an admin console that assumes someone is paid to run it. The personal product exists but is priced like a business tool. That orientation shows in the defaults: policy enforcement, forced rotation and compliance reports are first-class, while the individual experience is heavier than most people need.",
      "Exporting individual records as CSV works and imports here without drama. What does not survive is everything that made Keeper a business product: roles, audit history, record permissions, compliance exports and the shared folder hierarchy. Teams should treat this as a one-way move for personal credentials only, and keep the organisational vault where it is."
    ],
    fr: [
      "Keeper vise les organisations : licences par siège, accès par rôles, pistes d'audit, provisioning SCIM, export SIEM et une console d'administration qui suppose quelqu'un payé pour l'exploiter. Le produit personnel existe mais se vend comme un outil professionnel. Cette orientation se voit dans les réglages par défaut : application de politiques, rotation forcée et rapports de conformité sont prioritaires, l'expérience individuelle est plus lourde que nécessaire.",
      "Exporter des enregistrements en CSV fonctionne et s'importe ici sans difficulté. Ce qui ne survit pas, c'est tout ce qui faisait de Keeper un produit d'entreprise : rôles, historique d'audit, permissions par enregistrement, exports de conformité et hiérarchie de dossiers partagés. Une équipe doit considérer cela comme un transfert à sens unique pour des identifiants personnels, et laisser le coffre organisationnel en place."
    ]
  },
  roboform: {
    en: [
      "RoboForm has been around since the era of browser toolbars, and it still shows: form filling is unusually thorough, with identity profiles that can populate long checkout and application forms. The modern product runs on hosted sync with a free tier limited to one device. That limit is the most common reason people start looking elsewhere, especially once they carry a phone and a laptop.",
      "CSV export from the desktop application is the reliable path, and the importer maps logins, notes, folders and identity fields. RoboForm identities arrive as separate items rather than as autofill profiles, which is a real behavioural change: here, card and identity data live inside the vault and are filled from the item itself. Expect to reorganise a few things by hand."
    ],
    fr: [
      "RoboForm existe depuis l'époque des barres d'outils, et cela se voit encore : le remplissage de formulaires est particulièrement complet, avec des profils d'identité capables de remplir de longs tunnels de commande. Le produit moderne repose sur une synchronisation hébergée avec une offre gratuite limitée à un appareil. Cette limite est la raison la plus fréquente du départ, surtout quand on a un téléphone et un portable.",
      "L'export CSV depuis l'application de bureau est la voie fiable, et l'import associe identifiants, notes, dossiers et champs d'identité. Les identités RoboForm arrivent comme des éléments distincts et non comme des profils de remplissage : c'est un vrai changement de comportement, ici les données de carte et d'identité vivent dans le coffre et se remplissent depuis l'élément. Prévoyez de réorganiser quelques choses à la main."
    ]
  },
  enpass: {
    en: [
      "Enpass takes the opposite bet from hosted managers: you pay once, and the encrypted database lives in a cloud drive you already use, with the vendor out of the storage path. That is a good fit for people who distrust centralised vaults but do not want to run a server. The cost is that sync quality depends entirely on the drive: conflict files, partial uploads and version history become your problem.",
      "Importing is a JSON or CSV backup, and the parser handles logins, notes, cards, identities and attachments. The dependency to check first is the licence: an Enpass purchase is per store and per major version, so verify what you still have access to before assuming the export is available forever. Attachments in particular are worth verifying, since they are often the last thing vendors support on export."
    ],
    fr: [
      "Enpass parie à l'inverse des gestionnaires hébergés : vous payez une fois, la base chiffrée vit dans un cloud que vous utilisez déjà, et l'éditeur sort du chemin du stockage. C'est un bon compromis pour qui se méfie des coffres centralisés sans vouloir administrer un serveur. Le coût, c'est que la qualité de synchronisation dépend entièrement du drive : fichiers de conflit, envois partiels et versions deviennent votre problème.",
      "L'import se fait depuis une sauvegarde JSON ou CSV, et l'analyseur gère identifiants, notes, cartes, identités et pièces jointes. La dépendance à vérifier d'abord, c'est la licence : un achat Enpass est lié à une boutique et à une version majeure, donc assurez-vous de l'accès avant de supposer que l'export restera disponible. Vérifiez en particulier les pièces jointes, souvent le dernier élément pris en charge à l'export."
    ]
  },
  lesspass: {
    en: [
      "LessPass does not store passwords. It recomputes them from a master password, a site, a login and a counter, so there is nothing to breach and nothing to back up. That model is elegant and genuinely stateless, and it fails in one specific situation: when a service changes its password policy, or when you need to rotate only one credential, the counter has to change and the old password is gone.",
      "There is nothing to import, because nothing is stored. What you do instead is recreate the entries you still use, which is the moment to fix the accounts where the derivation had drifted. Keep LessPass installed until you have confirmed each login works, and expect a handful of sites where the remembered counter is not the one that still works."
    ],
    fr: [
      "LessPass ne stocke aucun mot de passe. Il les recalcule à partir d'un mot de passe maître, d'un site, d'un identifiant et d'un compteur : rien à voler, rien à sauvegarder. Le modèle est élégant et réellement sans état, et il échoue dans une situation précise : quand un service change sa politique de mot de passe, ou quand il faut renouveler un seul identifiant, le compteur doit changer et l'ancien mot de passe est perdu.",
      "Il n'y a rien à importer, puisque rien n'est stocké. À la place, vous recréez les entrées encore utilisées, ce qui est le bon moment pour corriger les comptes où la dérivation avait dérivé. Gardez LessPass installé jusqu'à avoir confirmé chaque connexion, et attendez-vous à quelques sites où le compteur mémorisé n'est pas celui qui fonctionne encore."
    ]
  },
  spectre: {
    en: [
      "Spectre derives a password per site from a master secret and a site tag, using a published algorithm rather than a stored vault. It is fast, works offline, and leaves nothing on disk. The constraint is the same as any derivation scheme: the algorithm and the tag are the password, so changing either changes the outcome, and there is no history to fall back on when a site silently changes its rules.",
      "Migration means recreation, not import. Log in to each service you still use with Spectre, set a new unique password, and store it here. Do it in order of importance, starting with email and banking, because those are the accounts where a forgotten derivation costs the most. Keep the old app until every important login has been re-established."
    ],
    fr: [
      "Spectre dérive un mot de passe par site à partir d'un secret maître et d'un identifiant de site, selon un algorithme publié plutôt qu'un coffre stocké. C'est rapide, ça fonctionne hors ligne et rien ne reste sur le disque. La contrainte est celle de tout schéma de dérivation : l'algorithme et l'identifiant sont le mot de passe, donc changer l'un change le résultat, et il n'y a pas d'historique de repli.",
      "La migration est une recréation, pas un import. Connectez-vous à chaque service encore utilisé avec Spectre, définissez un nouveau mot de passe unique, et stockez-le ici. Faites-le par ordre d'importance, en commençant par le mail et la banque, car ce sont les comptes où une dérivation oubliée coûte le plus cher. Gardez l'ancienne application jusqu'à ce que chaque connexion importante soit rétablie."
    ]
  }
};
