# Changelog -- VaultKeepR

> **Gestionnaire de mots de passe decentralise, zero-knowledge.**
> Toutes les modifications notables du projet sont documentees ici.
>
> Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/)
> Versioning : [Semantic Versioning](https://semver.org/lang/fr/)

---

## [1.8.15] -- 2026-12-27

La version 1.8.15 couvre l’extension Chrome 1.8.15, iOS 1.8.15 (build 39) et Android 1.8.15 (versionCode 58).
La 1.8.14 était une version de l’extension uniquement ; iOS et Android passent directement de 1.8.13 à 1.8.15.
Aucune action requise : les coffres existants restent lisibles.

### Extension (Chrome) -- 1.8.14 -> 1.8.15

#### Corrections
- **Coffre fragmenté (Shamir), stockage on-chain par relais signé** : l’extension signe la demande de stockage des fragments dans le service worker, puis vérifie la réponse du relais et la propriété on-chain avant d’annoncer un succès. La configuration du coffre fragmenté est authentifiée par une preuve datée et contrôlée côté serveur pour le palier payant ; un refus affiche un message clair et aucune part locale n’est enregistrée avant succès.
- **Récupération des manifestes Shamir** : les manifestes créés avec un compte intelligent (AA) sont retrouvés via la clé de recherche AA, avec repli sur l’ancienne clé.
- **Invitation d’héritage numérique vérifiée** : l’envoi porte une preuve datée du propriétaire et la réponse du serveur est contrôlée avant tout message de succès. Un refus Premium, un refus de preuve ou une autre erreur affichent un message distinct ; en cas d’échec, le bénéficiaire n’est pas ajouté et les champs saisis sont conservés.
- **Héritage numérique, accès Premium** : la création et la modification exigent Premium, Cloud Pro ou Ultimate. Un compte gratuit conserve la consultation d’un héritage existant, les liens de réclamation et la révocation, sans heartbeat, invitation ni modification ; la synchronisation des métadonnées est coupée hors Premium.
- **Offre de passkey après import** : la proposition est affichée une fois sur un appareil compatible, uniquement après un import, un appairage ou une récupération explicite, jamais après un déverrouillage ordinaire par mot de passe, clé d’appareil ou mot de passe de secours. L’enrôlement est additif et conserve les passkeys existantes ; l’offre est désormais stylée en modale (fond, carte, boutons, états occupé, erreur, succès).
- **Lignes des réglages** : l’action passe sur une ligne sous le texte aux largeurs étroites du popup, sans tronquer les libellés FR/EN.
- **Bundle de fond allégé** : le service worker ne charge plus Readability, qui reste utilisé dans le document hors écran ; le budget de l’extension est respecté sans minifier le code livré.

### iOS -- 1.8.13 -> 1.8.15 (build 37 -> 39)

#### Corrections
- **Coffre fragmenté (Shamir)** : configuration authentifiée par preuve datée et contrôle serveur du palier payant ; stockage on-chain via le relais signé existant (signature EIP-712) ; récupération des manifestes sous la clé de recherche du compte intelligent (AA) avec repli sur l’ancienne clé.
- **Offre biométrique après import** : la proposition n’est armée que par les imports et récupérations explicites, jamais par un déverrouillage ordinaire ; une préférence biométrique existante est conservée.
- **Invitation d’héritage numérique** : l’envoi d’une invitation et la génération d’un lien portent une preuve datée du propriétaire.
- **Héritage numérique, accès Premium** : paywall si le compte est gratuit sans héritage actif ; un héritage existant reste consultable et révocable en lecture seule, sans heartbeat, activation, édition ni invitation. La réclamation reste ouverte même après l’expiration du Premium du propriétaire.
- **Projet Xcode** : le module natif Secure Enclave référencé par le projet est suivi dans le dépôt et identique au plugin.

### Android -- 1.8.13 -> 1.8.15 (versionCode 56 -> 58)

#### Corrections
- **Coffre fragmenté (Shamir)** : configuration authentifiée par preuve datée et contrôle serveur du palier payant ; stockage on-chain via le relais signé existant (signature EIP-712) ; récupération des manifestes sous la clé de recherche du compte intelligent (AA) avec repli sur l’ancienne clé.
- **Offre biométrique après import** : la proposition n’est armée que par les imports et récupérations explicites, jamais par un déverrouillage ordinaire ; une préférence biométrique existante est conservée.
- **Invitation d’héritage numérique** : l’envoi d’une invitation et la génération d’un lien portent une preuve datée du propriétaire.
- **Héritage numérique, accès Premium** : paywall si le compte est gratuit sans héritage actif ; un héritage existant reste consultable et révocable en lecture seule, sans heartbeat, activation, édition ni invitation. La réclamation reste ouverte même après l’expiration du Premium du propriétaire.

### Héritage numérique, serveur, documentation et blog

#### Corrections
- **Contrôle Premium côté serveur** : la création et la modification de l’héritage (enveloppe, bénéficiaires, pointeur, invitations, activation et encodage d’appel) lisent les justificatifs d’offre du serveur, sans faire confiance à un indicateur client. La consultation, la réclamation, les notifications et la révocation restent accessibles ; les configurations existantes d’un compte gratuit sont préservées en lecture seule.
- **Preuves datées** : les actions de création et de modification de l’héritage, dont invitation, jeton d’invitation, activation et encodage d’appel, vérifient une preuve datée du propriétaire.
- **Textes d’héritage numérique** : la documentation, les fiches et les articles alignent la fonctionnalité Premium, le bénéficiaire désigné par e-mail ou identifiant de compte, une enveloppe chiffrée par bénéficiaire stockée hors chaîne, la référence et les délais conservés par le contrat, la réclamation avec le compte enregistré ou le lien reçu par e-mail, les frais de réseau pouvant rester à la charge du bénéficiaire selon le mode de désignation et XChaCha20-Poly1305. Les chiffres non sourcés et les mentions de Shamir ou de « 3 sur 5 » pour l’héritage sont retirés ; Shamir reste la récupération fragmentée.
- **Blog et redirections** : les doublons sont fusionnés, les liens internes et le hreflang corrigés, huit anciennes URL redirigées en 301, les textes e-mail et légaux alignés, et le prix annuel affiché dans les chaînes publiques harmonisé à 17,99 €.

## [1.8.14] -- 2026-12-14

Version de l'extension uniquement : iOS et Android restent en 1.8.13 (build 37 / versionCode 56).
Aucune action requise : les coffres existants, y compris les profils ayant enregistre une passkey
en 1.8.13, restent lisibles.

### Extension (Chrome) -- 1.8.13 -> 1.8.14

#### Corrections
- **Deverrouillage avec la passkey reellement utilisee** : le mot de passe PRF est desormais scelle dans une enveloppe AES-GCM par credential au lieu d'un bloc unique re-scelle sur la plus recente, donc un profil avec deux passkeys enregistrees se deverrouille avec l'une ou l'autre ; le point de dechiffrement du chemin de deverrouillage remonte son propre echec au lieu du message generique « PRF unlock failed ».
- **L'appairage survit a la fermeture du popup** : le flux sur le meme appareil garde la paire de cles de session dans l'onglet ouvert (`?vk-flow=device-sync`), les echecs de copie et de demarrage affichent un message localise, et aucune matiere de cle durable n'est ecrite.
- **Copie honnete de l'appairage sur le meme appareil** : l'ecran d'appairage web indique le sens reel (l'extension de cet ordinateur emet un code, le navigateur envoie le coffre), le QR est etiquete comme reserve au telephone, la couche de reception expose une action Copier l'URI, et le groupe des cles d'API est localise.
- **Espaces de fin de ligne** retires de la couche de deverrouillage ; le build de release reste identique octet pour octet.

### Coeur (tous les clients) -- lecture hybride post-quantique

#### Ajouts
- **Lecture hybride v5 ouverte par defaut, avec interrupteur** : `isPqHybridReadEnabled()` est independant du drapeau d'ecriture et valide dans un binaire de production ; `VK_PQ_HYBRID_READ=0` refuse une enveloppe v5 au point de refus unique, avant toute derivation ou decapsulation. L'ecriture reste fermee par defaut.
- Un test par client (web, extension, CLI, iOS, Android) prouvant que l'ecriture reste fermee par defaut et qu'un interrupteur arme refuse v5.

## [1.8.13] -- 2026-12-07

Correctifs et fiabilite. Aucune action requise : les coffres existants restent lisibles et
la mise a jour est compatible avec les versions precedentes.

### Android -- 1.8.12 -> 1.8.13 (versionCode 55 -> 56)

#### Corrections
- **Lecture d'un coffre publie dans un format plus recent** : le client le refuse desormais avec un message explicite au lieu d'echouer sans explication.
- **Pointeur de synchronisation** : la version de format et la version du client sont annoncees puis relues ; un pointeur plus ancien qu'un coffre deja publie est refuse plutot qu'accepte silencieusement.
- **Entrees de pointeur sans information de version** : traitees comme des coffres d'ancien format, donc toujours lisibles.

### iOS -- 1.8.12 -> 1.8.13 (build 36 -> 37)

Memes corrections de lecture et de pointeur que sur Android.

### Extension (Chrome) -- 1.8.12 -> 1.8.13

Memes corrections de lecture et de pointeur que sur Android, dans le service worker.

### CLI & Agent -- 0.2.2 -> 0.3.0

- Lecture des coffres publies dans le nouveau format.
- Refus explicite (`version-too-new`) d'un coffre plus recent que le lecteur, avant toute inspection du contenu.
- Le CLI s'arrete au format qu'il sait lire, sans tentative de repli.

## [1.8.12] -- 2026-11-05

### Android -- 1.8.11 -> 1.8.12 (versionCode 48 -> 53)

#### Ajouts
- **Autofill clavier** : suggestions en ligne quand le clavier propose l'identifiant.
- **Image de lancement** : image brandée pendant le chargement de l'app, logo système à 288 dp sur Android 12+.
- **Restauration d'une sauvegarde** : depuis l'écran d'accueil, avec progression d'import.
- **Ouverture du coffre à la clé d'appareil** : la clé d'appareil ouvre le coffre, le mot de passe saisi est adopté, le mot de passe de secours est essayé dans le même champ, et un échec de dérivation affiche « Mot de passe incorrect. »
- **Build de démo** : build dédié aux captures des fiches stores (coffre de démonstration, premium forcé), injecté par plugin de config.

#### Corrections
- **Synchronisation** : le coffre est tiré dès que l'app revient au premier plan.
- **Autofill** : proposé uniquement sur les formulaires de connexion.

#### Sécurité
- **Coffre fragmenté (rapport de MieRebus)** : après l'envoi de la transaction de dépôt, le propriétaire on-chain est relu ; un front-run qui aurait pris le slot est détecté et signalé au lieu de marquer l'étape « terminée ». La course à la première écriture est inhérente au contrat (le premier inscrit est choisi par l'appelant) : la mitigation est côté client.
- **Secrets biométriques** : enveloppés par une clé AndroidKeyStore.
- **Échecs silencieux** : le reset de la clé secrète, la suppression legacy, la synchronisation autofill, l'initialisation d'identité et le nettoyage du verrou avertissent au lieu d'échouer en silence.

### iOS -- 1.8.11 -> 1.8.12 (build 32 -> 34)

#### Ajouts
- **Ouverture du coffre à la clé d'appareil** : la clé d'appareil ouvre le coffre, le mot de passe saisi est adopté, le mot de passe de secours est essayé dans le même champ, et un échec de dérivation affiche « Mot de passe incorrect. »
- **Build de démo** : build dédié aux captures des fiches stores.

#### Corrections
- **Autofill** : la clé est recréée quand l'ensemble biométrique change.

#### Sécurité
- **Coffre fragmenté (rapport de MieRebus)** : lecture du propriétaire on-chain après le dépôt, comme sur Android.
- **Secrets biométriques** : scellés par une clé Secure Enclave.
- **Échecs silencieux** : le reset de la clé secrète, la suppression legacy et l'initialisation d'identité avertissent au lieu d'échouer en silence.

### Extension (Chrome) -- 1.8.11 -> 1.8.12

#### Ajouts
- **Effacement du presse-papiers** : à la demande depuis un toast du popup.
- **Build de démo** : build dédié aux captures des fiches stores.

#### Corrections
- **Sélecteur d'identifiants (SPA)** : la navigation ferme les overlays périmés ; un effet de fermeture périmé ne referme pas le sélecteur rouvert ; l'ouverture refuse un sélecteur ancré à un nœud détaché ; le sélecteur s'ouvre au clic primaire sur le champ, pas seulement au focus ; le debounce survit au démontage de la fenêtre.
- **Cache d'identifiants** : la lecture en cache réutilise la requête en vol au lieu de la doubler.
- **Corpus E2E** : 25/25 — numéro de carte brut, date d'expiration en `<select>`, email d'inscription, changement de mot de passe, abstention sur « mot de passe oublié ».
- **Premium de démo** : survit à la réécriture du stockage par load().
- **Icônes** : les sources sont suivies ; une extraction fraîche compile.

### Serveur et site

#### Modifié
- **Chiffres de la landing re-mesurés** : 4 926 tests (toutes suites), Scorecard 8/10 (scan du 2026-10-23). Avant : 813 tests et 7,6/10 (scan du 2026-10-07).
- **`lastmod` du sitemap** : vient maintenant du dernier commit git touchant chaque page, généré dans `apps/web/src/data/sitemap-lastmod.json`. `changefreq` et `priority` ne sont plus émis.
- **Données structurées** : `HowTo` retiré de la page d'accueil ; `Product` retiré des pages comparatif.
- **Guides de migration** (Bitwarden, Proton Pass) : les étapes d'export JSON non chiffré demandent maintenant de supprimer le fichier après l'import.
- **Blog** (Hashnode) : les 86 anciens articles ont été retirés (sauvegarde conservée), quatre nouveaux articles comparatifs et sécurité ont été publiés, et 14 URL indexées redirigent en 301 vers les pages correspondantes via Cloudflare.

#### Sécurité
- **Pages sécurité** : un seul discours sur les récompenses — pas de prime permanente pour les signalements e-mail, récompenses distribuées via le Vault Challenge public, signalements confirmés crédités dans le changelog — et accusé de réception sous 48 h partout ; l'ancienne route `/security/fr` redirige (308) vers `/fr/security`.
- **Coffre fragmenté (web, rapport de MieRebus)** : lecture du propriétaire on-chain après le dépôt sur l'écran de configuration Shamir, comme sur mobile.

#### Supprimé
- Bannière promotionnelle en haut de la landing.

## [1.8.11] -- 2026-10-19

### Android -- 1.8.10 -> 1.8.11 (versionCode 44 -> 48)

#### Ajouts
- **Recherche dans le sélecteur d'identifiants** : filtrage par saisie, comme sur iOS.
- **Codes de jonction** : créez un code pour ajouter un appareil, ou saisissez un code pour recevoir la clé d'un compte.
- **Accessibilité** : libellés pour le bouton d'action, la recherche et les réglages.

#### Corrections
- **Calculs Argon2 hors du thread JavaScript** : ils tournent dans la WebView, un à la fois, ainsi que le déchiffrement de secours.
- **Trousseau** : une erreur de lecture n'est plus prise pour une clé absente.
- **Sauvegarde manuelle** : le mot de passe est vérifié contre le coffre distant avant tout envoi.
- **Appairage** : la clé secrète reçue est stockée sur l'appareil.
- **Sauvegarde automatique** : elle s'arrête si la lecture distante ou la fusion échoue, au lieu d'envoyer des données.
- **Code de jonction** : affiché à une taille lisible.

#### Sécurité
- **Déverrouillage** : les tentatives sont limitées après des échecs répétés.
- **Certificats** : les empreintes épinglées sont régénérées depuis la chaîne en ligne, avec surveillance.

### iOS -- 1.8.8 -> 1.8.11 (build 17 -> 32)

#### Ajouts
- **Recherche dans le sélecteur d'identifiants** : filtrage par saisie, comme sur Android.
- **Codes de jonction** : créez un code après une synchronisation, saisissez un code sur l'écran de chargement depuis le cloud, et adoptez la clé selon la règle du compte.
- **Accessibilité** : libellés pour le bouton d'action, la recherche et les réglages.

#### Corrections
- **Calculs Argon2 hors du thread JavaScript** : ils tournent dans la WebView, un à la fois, ainsi que le déchiffrement de secours.
- **Trousseau** : une erreur de lecture n'est plus prise pour une clé absente.
- **Sauvegarde manuelle** : le mot de passe est vérifié contre le coffre distant avant tout envoi.
- **Synchronisation** : les fichiers chiffrés avec la clé secrète sont lus et écrits comme dans l'extension.
- **Code de jonction** : affiché à une taille lisible.

#### Sécurité
- **Déverrouillage** : les tentatives sont limitées après des échecs répétés.
- **Certificats** : les empreintes épinglées sont régénérées depuis la chaîne en ligne, avec surveillance.

### Extension (Chrome) -- 1.8.10 -> 1.8.11

Firefox est arrêté : aucun build ni paquet Firefox à partir de cette version. Les versions antérieures restent dans cet historique.

#### Ajouts
- **Carte bancaire, nom** : l'overlay affiche le nom choisi pour la carte, sinon le titulaire, sinon la marque.
- **Carte bancaire, vérification** : si la page ne confirme pas un champ, l'overlay reste ouvert et indique les champs refusés.
- **Stripe** : l'extension ne prétend pas avoir rempli le formulaire. Elle affiche « à vérifier » et propose de copier le numéro, la date et le CVV.
- **Copie du CVV** : le presse-papiers est effacé 15 secondes après la copie.
- **Mot de passe généré** : après « Générer un mot de passe », l'enregistrement est proposé même sans nom d'utilisateur, sauf si le site a déjà ce mot de passe.
- **Inscription** : le champ de confirmation reçoit le mot de passe généré, y compris sur les pages sans balise `<form>`.
- **Code 2FA** : l'overlay s'ouvre dès le chargement lorsque le champ de code a déjà le focus. Rien n'est rempli automatiquement.
- **Import de clé de compte** : le format de l'export iPhone, les clés contenant des espaces et les anciens formats sont acceptés.
- **Licence** : limite d'appareils par palier (Premium 3, Cloud Pro 5, Ultimate 10). Au-delà, l'appareil le moins récemment utilisé est retiré de la liste.
- **Synchronisation** : synchronisation avant la création d'un code de jonction, avec indicateur d'attente. Le fichier de synchronisation est chiffré avec la clé secrète lorsqu'elle existe.
- **Enregistrement** : la proposition reste affichée après une navigation, et les icônes des champs suivent le défilement.
- **Dernier CID du coffre** : affiché après chaque envoi.

#### Corrections
- **Liste d'identifiants** : les lignes ne sont plus compressées dans les longues listes.
- **Carte, iframes** : l'overlay se place sous le bon champ, et aucune valeur de carte n'est écrite dans un champ sans rapport.
- **Carte, remplissage** : la recherche des champs n'est plus interrompue après 50 ms lors d'un clic.
- **Carte, nom** : le nom choisi s'affiche de nouveau à la place du titulaire.
- **Détection** : sur un formulaire de connexion, les signaux de la page ne l'emportent plus sur le formulaire.
- **Enregistrement** : les fausses icônes d'identifiant ont disparu.
- **Écran verrouillé** : les cartes de méthodes ne rétrécissent plus et ne sont plus tronquées.
- **Licence** : une clé enregistrée est jugée par le serveur ; une clé expirée laisse la place à la licence du compte. La licence suit l'identité sur tous les appareils.
- **Affichage** : la couronne Premium n'apparaît qu'aux abonnés ; les icônes de la barre du bas sont alignées ; les boutons de conflit de synchronisation sont sous le message ; les liens Changelog et Contact Support du pied de page ne se collent plus.

#### Sécurité
- **Preuves du propriétaire** : chaque action serveur (synchronisation, alias, licence, dernier CID) est signée au moment de la requête, pour cette seule action, et n'est jamais stockée.
- **Délégation** : la délégation de 30 jours pour la sauvegarde automatique n'est plus créée.
- **Signature d'ouverture** : elle ne quitte plus l'appareil.

### Serveur et site

#### Corrections
- **Hôte API** : toute adresse hors `/api` répond 404 ; la console et l'administration ne sont plus indexées.
- **Analytics** : le suivi côté serveur est arrêté ; le traceur est limité au domaine principal.
- **Routes alias** : chaque route n'accepte que sa propre action.

#### Sécurité
- **Preuves datées** : fenêtre de 5 minutes. Un message daté n'est jamais accepté par l'ancienne règle, et une preuve refusée ne retombe jamais sur une autre voie.
- **Récupération (coffre fragmenté)** : analyse des fragments durcie, avec des tests adverses.

---

## [1.8.10] -- 2026-09-29

### Android -- 1.8.8 -> 1.8.10 (versionCode 42 -> 44, en build)

#### Ajouts
- **Service d'autofill natif** : `VaultKeeperAutofillService` remplit les formulaires de login depuis n'importe quelle app (parsing AssistStructure, matches exacts de domaine en premier, plafond 30 datasets) derrière une porte biométrique — le cache d'identifiants est chiffré AES-GCM sous clé Keystore matérielle et ne déchiffre qu'après succès du BiometricPrompt (`AutofillUnlockActivity`) ; cache exporté à chaque save/unlock du vault, effacé au reset. Câblé via le plugin config `withAndroidAutofill` (service + activité translucide injectés dans le manifeste mergé)

#### Corrections
- **Le Kotlin de l'autofill n'a jamais compilé** : `AssistStructure.getWindowCount()/getWindowAt()` n'existent pas (vraie API : `windowNodeCount` / `getWindowNodeAt()`), et `setAuthentication()` recevait le `PendingIntent` au lieu de son `IntentSender` — les 2 builds EAS du 28/09 ont échoué en `compileReleaseKotlin` avec exactement ces 6 erreurs. Corrigé (`ef2b40ea`), build relancé
- **Les sources du module autofill étaient gitignorées** : la ligne `android/` de `apps/android/.gitignore` avalait le dossier `android/` du module expo local — EAS, qui build depuis git, compilait du Kotlin absent/périmé (`78e9a7fb`)
- **`allowBackup=false` silencieusement ignoré** : `withAllowBackup` ciblait `<manifest>` au lieu de `<application>`, la 1.8.9 est donc partie avec les backups OS autorisés (finding MobSF sur la 1.8.8) — attribut déplacé sur le bon node XML (`32b431f3`, `b6593c28`)
- **Splash référençant un asset inexistant** : `splash-system-icon.png` n'était pas dans git, le prebuild EAS mourait en `ENOENT` (`10801931`) ; `.easignore` ré-inclut désormais les assets gitignorés pour EAS (`0b893b77`) ; package-lock régénéré pour le builder npm 10 d'EAS (`d0ea48b6`) ; projet EAS relié au compte `0xjust1` après un projectId corrompu (`4caa47a2`)

### Extension (Chrome + Firefox) -- moteur passkey réparé, save-prompt et détection form-anchored (1.8.8 -> 1.8.10)

#### Corrections
- **« Save in VaultKeepR » / la connexion n'atteignaient jamais le vault** : le durcissement sécurité d'août (P0-SEC-04) classait `PASSKEY_CREATE/GET/USE` comme sensibles et rejetait tout message des content scripts — or le pont WebAuthn *est* un content script : l'invite s'affichait, la page pendait, puis chaque site retombait sur le flux natif. Les 3 types du pont sont sortis du set (comme autosave/TOS) derrière le même backstop origine onglet-expéditeur ; les handlers re-valident le rpId contre l'origine ; `PASSKEY_DELETE` reste popup-only ; `PASSKEY_USE` reçoit le check rpId↔origine qui lui manquait (`27280b47`)
- **Boutons de l'invite passkey cliquables-mort, invite « pendante »** : les overlays passkey vanilla vivent dans l'hôte shadow isolé (`pointer-events: none` pour le passthrough des clics) sans jamais réactiver les pointer events — les clics traversaient vers la page et le pont restait 30 s sur son timeout avant le fallback natif. Les 2 racines d'overlay déclarent maintenant `pointer-events: auto` (`a44f2cbe`)
- **Entrées passkey silencieusement amputées à la persistance** : `applyPendingOpsToEntries` reconstruisait les entrées avec une whitelist de champs login only, perdant `type/rpId/credentialId/privateKeyHex` — un passkey créé était introuvable à la connexion suivante. Le replay des pending ops préserve le payload complet de la credential (`27280b47`)
- **Le save-prompt disparaissait avant de pouvoir cliquer** : le hook « auth-like POST » (fetch/XHR qui décide que l'utilisateur vient de se logger) patchait `window.fetch` dans le monde content ISOLÉ — invisible pour la page ; les logins AJAX n'étaient jamais détectés et l'invite ne s'ouvrait qu'en `beforeunload`, tuée avec la page. Le hook vit maintenant dans le script MAIN world (pont existant) et le pending-save est écrit directement dans `chrome.storage.session` (l'arrière-plan ouvre le niveau d'accès) : l'invite s'ouvre au submit, reste cliquable, et se ré-affiche sur la page suivante (`9ad103c4`)
- **Frappes perdues sur les champs identifiants** : le premier focus déclenchait l'init lourde qui déplaçait l'input dans un wrapper legacy — focus perdu en pleine saisie (aussi le fill programmatique). Le wrapper restaure le focus et le caret (`9ad103c4`)
- **Un compteur rouge « 2 » à côté des champs** : le trigger inline legacy affichait le nombre d'identifiants du site (chiffres rejetés) — caché sur tous ses chemins de rendu ; badge toolbar et tooltip propres (`1abbcad1`, `dbdd4a08`)
- **Détection ancrée au formulaire** : les signaux de page (titre/URL/titres) ne votent plus contre le contenu du form — `current-password` = login garanti, verbe signup fort sur le bouton primaire outvote un appel login (Zoho), `new-password` seul sur une page /login = l'astuce anti-gestionnaire (Proton), la combobox « Go to file » de GitHub n'est plus un champ username. Éval scale 89 % sur labels atomiques, corpus 90,9 % ; suite 1928/1922→1928/1928 (`9ad103c4`)
- **Autofill + passkeys Android validés sur device** : APK preview `dc2a83b8` (versionCode 44) testé sur téléphone réel — autofill natif et passkey opérationnels

### Store
- Screenshots Play Store rafraîchis : shot 01 en téléphone complet (header+liste stitchés), lockup logo outline conforme à la marque, rendus mockup 2x supersamplés (`8ac0fe1a`, `00a0337c`)

---
## [1.8.7] -- 2026-09-10

### Corrections
- **Prompt biométrique à la création du vault, tous les chemins (Android)** : le probe biométrique (write + read avec `authenticationPrompt`) était absent des 2 chemins restants de création — `handleImportBiometric` (ImportMethodModal) et la confirmation d'écrasement de vault existant. Extraction du probe dans `lib/biometricProbe.ts`, exécuté avant toute création sur les 3 chemins : le prompt empreinte s'affiche systématiquement et l'auth Keystore est établie avant l'écriture des entrées biométriques

### Versioning
- Android : 1.8.6 -> 1.8.7 (versionCode 40 -> 41)

---

## [1.8.6] -- 2026-09-10

### Corrections
- **Prompt biométrique à la création du vault (Android)** : `handleBiometricCreate` ne déclenchait aucune authentification biométrique — l'écriture Keychain avec `accessControl: BIOMETRY_CURRENT_SET` ne prompte pas sur Android (comportement iOS ≠ Android), et les entrées biométriques écrites sans auth préalable rendaient l'unlock biométrique silencieusement inopérant (`getBiometricCombined` échouait en exception sans prompt, catché). Fix : probe biométrique (write + read avec `authenticationPrompt`, même pattern que `SettingsAccessScreen`) exécuté avant toute création — le prompt empreinte s'affiche à la création du vault et l'unlock biométrique fonctionne sans toggle off/on

### Versioning
- Android : 1.8.5 -> 1.8.6 (versionCode 38 -> 40)

---
## [1.8.5] -- 2026-09-09

### Sécurité (audit reviewer Android)
- **`android:allowBackup="false"`** : les sauvegardes OS (cloud + transfert d'appareil) ne peuvent plus copier les données de l'app — un vault zero-knowledge n'a rien à faire dans un backup non chiffré par nos soins
- **Strip des permissions inutilisées** : `RECORD_AUDIO` (déclarée par `expo-camera` pour l'enregistrement vidéo, jamais utilisée), `ACCESS_FINE_LOCATION` et `ACCESS_COARSE_LOCATION` retirées du manifeste mergé via `tools:node="remove"` ; plugin prebuild `withStrippedPermissions` étendu en conséquence. CAMERA conservée (scan du QR code d'appairage desktop/extension)
- **Audit des composants `exported`** : `MainActivity` (launcher + deeplink `vaultkeeper://`, requis), `ClipboardFileProvider` (chemins restreints + grants temporaires), `RevocationBoundService` et `ProfileInstallReceiver` (protégés par permissions signature-level) — aucune surface IPC injustifiée
- **Documentation k-anonymity HIBP** (`apps/android/docs/SECURITY.md`) : la vérification de fuite envoie uniquement les 5 premiers caractères du hash SHA-1 (calculé localement), le suffixe est matché on-device et la réponse est paddée (`Add-Padding: true`) — le mot de passe et son hash complet ne quittent jamais l'appareil

### Maintenance
- **APK 189 MB → 101 MB** : restriction aux ABIs réelles `armeabi-v7a` + `arm64-v8a` (`reactNativeArchitectures` dans `gradle.properties` + `abiFilters` défensif dans `build.gradle`) — les libs x86/x86_64 ne servaient qu'à l'émulateur (duplication MLKit OCR, QuickCrypto, barhopper, Hermes sur 4 ABIs)

### iOS
- **Rebuild sur Expo SDK 57 / React Native 0.86.3 / React 19.2.3** (branche `chore/expo-57-upgrade`) : régression mémoire Hermes V1 résolue (présente sur SDK 56), New Architecture maintenue, OCR MLKit + NFC compilés et validés en build natif réel (gradle + xcodebuild)
- **`react-native-svg` patché pour RN 0.86** (`patches/react-native-svg+15.15.4.patch`) : l'API observer `ImageResponseObserverCoordinator` n'accepte plus les références brutes — passage direct du `shared_ptr` ; `patch-package` désormais branché au `postinstall` (les 6 patches existants n'étaient appliqués que manuellement)
- **IPA signée** : iPhone Distribution + profil App Store `com.vaultkeeper.app` auto-provisionné via Xcode, extension autofill `VaultKeeperCredentialProvider` incluse — export `app-store-connect` prêt pour TestFlight

### Audit sécurité MobSF (static + dynamic)
- **MobSF 4.4.1 sur les builds finaux** : IPA 51 → **73/100** (0 HIGH), APK 61 → **85/100** (0 HIGH) — rapports PDF officiels (22 + 131 pages) et JSON dans les livrables release
- **iOS — ATS full** : suppression de tout le bloc `NSAppTransportSecurity` (7 domaines d'exception no-op + `NSAllowsLocalNetworking`) et de `NSLocalNetworkUsageDescription` — le trafic sync (relay HTTPS + gateways IPFS publics) ne nécessite aucune exception, le pinning TrustKit sur les domaines VaultKeepR est conservé
- **iOS — permission micro supprimée** (`NSMicrophoneUsageDescription` jamais utilisé) ; descriptions caméra (QR sync + photo documents sécurisés) et photos (stockage cloud) documentées précisément
- **iOS — résidus WalletConnect purgés** (migration account abstraction) : 3 domaines d'exception obsolètes (`relay.walletconnect.org`, `walletconnect.org`, `gateway.ar.io`), schémas de requête `rainbow`/`trust`/`wc` jamais utilisés, plugin prebuild mort `withYttriumWrapperPatch` supprimé (aucun pod Yttrium dans le Podfile.lock)
- **iOS — symboles debug strippés** : `DEBUG_INFORMATION_FORMAT=dwarf-with-dsym` (debug info déportée en `.dSYM` — symbolication crash disponible) + `DEPLOYMENT_POSTPROCESSING`/`STRIP_INSTALLED_PRODUCT`/`STRIP_STYLE=all` sur les 2 cibles Xcode
- **iOS/Android — bundle dépollué de `scan.zkfair.io`** (hotspot MobSF, IP Hong Kong) : resolver Metro custom qui mappe `viem/chains` → `definitions/base.js` — Metro ne tree-shake pas le barrel, les 50+ définitions de chains (zkFair inclus) finissaient en strings mortes dans le bundle ; seules les strings de la chain BASE subsistent
- **Android — minSdk 24 → 29** (`gradle.properties` + `expo-build-properties`) : élimine le HIGH "installable sur Android 7.0 non patché" ; Android 8/9 (~3-4 % du parc) abandonnés, choix sécurité
- **Android — signature release vérifiée** : keystore upload, SHA-1 `0F:1A:BF:09:40:6A...` identique à l'empreinte Play ; les 2 HIGH "debug certificate" étaient des artefacts de signature d'un build non signé upload
- **Android — résidus WalletConnect purgés** : 4 schémas d’applis tierces (`metamask`/`trust`/`rainbow`/`wc`) retirés du bloc `<queries>`, plugin `withWalletQueries` supprimé
- **Dynamic analysis (émulateur Android 11 rooté, MITM MobSF + frida)** :
  - **Pinning TrustKit prouvé effectif** : le trafic vers `app.vaultkeepr.xyz` + gateways IPFS n'est pas interceptable (certificat MobSF rejeté par le pin) — seuls les domaines non-pinnés passent
  - **HIBP k-anonymity vérifié dans le trafic réel** : `api.pwnedpasswords.com/range/<5 caractères>` — le hash complet ne quitte jamais l'appareil
  - **0 tracker** (0/432 connus), **0 secret au repos** : `shared_prefs` et AsyncStorage sans password/vaultKey/token/CID en clair
  - **1 bug runtime détecté et corrigé** : assertion d'expo-clipboard exigeant `ClipboardFileProvider exported=true` (crash au démarrage) — tentative de durcissement `exported=false` révertée, contrainte lib documentée (à remonter upstream expo-clipboard)
- **Faux positifs MobSF documentés** (supprimés via API ou justifiés dans le rapport) : `rpath` iOS (requis pour les frameworks embarqués OpenSSL/hermesvm), warning "symbols not stripped" iOS (MobSF matche `radr://5614542`, le marqueur Apple des binaires strippés — bug upstream), base-config system CAs Android (standard, pinning en place), 92 "hardcoded secrets" (chaînes i18n Credential Manager)

### OpenSSF (repo public `vaultkeepr-public`)
- **3 badges OpenSSF obtenus** sur `github.com/VaultKeepR/vaultkeepr-public` :
  - **Scorecard 7.8/10** (v5.1.1, 2026-09-09) : scorecard.dev — CI/CD, sécurité de la supply chain (SLSA, dépendances épinglées), branche protégée, releases signées
  - **Best Practices — Silver** : bestpractices.dev/projects/14491 — gouvernance, CONTRIBUTING/SECURITY/CODE_OF_CONDUCT/DISCLOSURE, processus de release reproductible (niveau Passing dépassé, critères Silver validés)
  - **Baseline** : exigences de sécurité minimales du projet vérifiées
- Gouvernance open-source déjà en place : GOVERNANCE.md, ROADMAP.md, minisign.pub (vérification des releases)

### HTTP Observatory (site web `vaultkeepr.xyz`)
- **Grade B+ (80/100), 11/12 tests passés** (MDN Observatory, scan du 2026-09-09) : HTTPS + HSTS preload + redirections HTTP/www + CSP (nonce + frame-ancestors 'none') + Permissions-Policy verrouillée (camera/micro/geolocation vides) + 0 cookie
- **Action identifiée** : header `Strict-Transport-Security` dupliqué (Next.js `max-age=31536000; includeSubDomains` + Cloudflare edge `max-age=63072000`) — dédoublonner en conservant la politique la plus forte (`max-age=63072000; includeSubDomains; preload`) pour viser le A

### Versioning
- Android : 1.8.2 -> 1.8.5 (versionCode 37 -> 38)
- iOS : 1.8.0 -> 1.8.5 (build 13 -> 14)

---
## [1.8.3] -- 2026-08-13

### Sécurité
- **Migration du moteur SLM vers on-device** (`packages/core/src/slm-engine.ts`) : Suppression du proxy serveur (`/api/slm` → `shipdaily.xyz`). L'auto-tagging (`categorizeEntries`) utilise désormais un classifieur déterministe par domaine/mot-clé (FR+EN). Le résumé de brèche (`summarizeBreach`) utilise le fallback local déterministe. Aucune donnée du vault (URL, username) ne quitte plus l'appareil — vrai zero-knowledge sur iOS + Android
- **Auto-tag on-device sur extension** (`slm-engine.ts` + `slm-background.ts` + `messaging.js`) : Câblage du handler `ASK_SLM_AUTOTAG` (jusqu'ici UI orpheline). Classifieur déterministe, 0 réseau, aligné avec le mobile

### SEO / Site web
- **Consolidation du sitemap** : `robots.txt` pointe désormais vers `/new-sitemap.xml` (dynamique, complet) au lieu du fichier statique stale `/vk-sitemap.xml` (supprimé). Redirect cassé `/sitemap-main.xml` retiré
- **Réindexation des pages `/delete-account/*`** : Retrait du `robots: index:false` sur les 4 pages (hub + `[service]`, EN + FR) — la #1 source d'impressions (329+/mois) n'est plus bloquée
- **hreflang dans le sitemap** : `buildSitemap.ts` émet désormais `<xhtml:link rel="alternate" hreflang>` (en/fr/x-default) + pages FR manquantes ajoutées (`/docs/fr`, `/security/fr`, `/privacy/fr`, `/terms/fr`, `/shop/fr`)
- **Sections sémantiques** : `/compare/keeper` (Keeper vs BeyondTrust PAM), `/migrate/vaultwarden` (migration SQLite DB) — EN + FR
- **SocialProof sourcé** : stat "241 tests" → "496" (mesuré via `vitest`), témoignages de personnes fictives remplacés par des affirmations open-source/zero-knowledge vérifiables (risque E-E-A-T + juridique éliminé)
- **seoTitle Keeper** : "2025" → "2026"

### Maintenance
- **Strip des commentaires** : 1271 fichiers nettoyés (AST babel pour TS/JS/TSX, regex pour Swift/Sol/Shell/YAML/MD/CSS). Type-safe (0 nouvelle erreur), runtime-safe (496 tests core passent)
- **Repo public open-source** : Création de `github.com/VaultKeepR/vaultkeepr-public` — 16 packages (enterprise exclu) + 3 contrats Solidity + README bilingue EN/FR + SECURITY.md. 0 commentaire, 0 artefact interne, 0 leak
- **knip.json** ajouté (analyse code mort, calibré pour le monorepo)

### Versioning
| Plateforme | Version |
|---|---|
| Extension Chrome/Firefox | 1.8.2 |
| iOS | 1.8.0 |
| Android | 1.8.1 |
| Core SDK | (open-source) |

---
## [1.8.2] -- 2026-08-09

### Ajouts
- **Mot de passe de secours** (Chrome + Firefox) : Nouveau mécanisme de récupération pour les vaults PRF-only (déverrouillage par Touch ID / Face ID sans mot de passe maître). L'utilisateur définit un mot de passe de secours dans Parametres → Securite, qui chiffre le secret de déverrouillage (prfKey + secretKey) dans une envelope Argon2id + XChaCha20-Poly1305. En cas de perte de l'authenticator, le mot de passe de secours déchiffre l'envelope → récupère le secret → déverrouille le vault (local backup puis IPFS).
  - Bannière de rappel dans les paramètres si vault PRF-only sans mot de passe de secours configuré
  - Lien "Mot de passe de secours" dans les options avancées de l'écran de déverrouillage
  - Handlers : `SET_BACKUP_PASSWORD`, `GET_BACKUP_PASSWORD_STATUS`, `REMOVE_BACKUP_PASSWORD`, `UNLOCK_WITH_BACKUP_PASSWORD` (popup-only, marqués `SENSITIVE_MESSAGE_TYPES`)
  - i18n : clés `backupPassword.*` (EN + FR)
- **Seed cache PRF après pull IPFS** (`vault-sync.js`) : `pollCidAndSyncFromTab` seed désormais `vaultKeeperPrfCachedEntries` (local) après un pull réussi si un passkey est enrollé → prochains déverrouillages Touch ID rapides (cache local <50ms) au lieu de re-pull IPFS (~secondes)

### Corrections
- **Vault vide après rebuild / reload** (`unlock.js`) : Le path de déverrouillage par mot de passe (`UNLOCK_FROM_IPFS`) ne seedait jamais le cache PRF local. La backup étant chiffrée avec le masterPassword (≠ prfKey), Touch ID ne pouvait pas la déchiffrer → vault vide définitivement après rebuild. Fix : `seedPrfCacheAfterRestore()` appelé aux 4 points de restore (local-backup fallback, local-backup newer, v3 IPFS decrypt, v1/v2 IPFS decrypt)
- **Duplication d'entries vides sur les login forms** (`autosave-observer.ts`) : `setupCardAndIdentitySubmitCapture` utilisait `.some(detectIdentityField)` qui matchait un seul champ `autocomplete="email"` (ubiquitin sur Google/GitHub/SPA) → `ADD_IDENTITY` silencieux créait des entries `username="" password=""` sans UI à chaque submit. Fix : exige désormais ≥3 identity fields ET exclut les forms avec password field (mirrors `hasIdentityForm`)

### Versioning
- Extension Chrome : 1.8.1 -> 1.8.2
- Extension Firefox : 1.8.1 -> 1.8.2

---

## [1.8.0] -- 2026-08-08

### Ajouts
- **Mode clair** (iOS + Android) : Nouveau systeme de theme runtime (`theme.ts` + `ThemeProvider`) avec bascule Apparence dans les parametres et synchronisation systeme (`userInterfaceStyle: automatic`)
  - Conversion de tous les ecrans et composants iOS/Android vers `useThemedStyles` (styles recalculés selon le theme actif)
  - Correction de contraste : passwords generer lisibles en clair, cartes sombres fixes adaptees au theme (`C.surface`/`C.border`)
- **Breach Scanner email** (iOS + Android) : Port de la surveillance de fuites par email (consentement + statut par email, `vk_monitored_emails`)
- **Reorganisation des parametres + section Confidentialite** (iOS + Android + Chrome + Firefox) : nouvel onglet Confidentialite (frequence de sync, auto-clear presse-papiers, TOS, session persistee) ; bascule Apparence deplacee vers General ; Export deplace vers Storage & Sync
- **Mode demo** : masquage de la bascule utilisateur (iOS) et du raccourci clavier (extension) pour ne plus jamais declencher d'ecran demo

### Corrections
- **Audit mobile P0-P3 (41 constats)** : Suite complete des correctifs de securite iOS/Android
  - Crypto : decrypt AES-GCM CryptoKit corrige, `cipher||tag`, prototype `CCCryptorGCM`
  - Native : `userCanceled`, `@import CommonCrypto`, localisation extension (en/fr).lproj
  - Build extension iOS + app principale compilent ; prebuild Android OK (permissions retirees, OTA off)
- **AutoFill** : Correction crash `getBiometricRequirement` (destructuration non-iterable) -- callback robuste accepte scalaire ou tableau
- **Cloud** : Bouton retour affiche en mode embarqué (menu Cloud) et aligné sur le style des autres ecrans (cheveron + libellé)
- **Theme** : Correction du rendu sombre residuel sur SyncScreen, DetailScreen, ShareScreen, ReceiveShareScreen, ExportSection (blocs de styles auxiliaires convertis en factories themees)

### Versioning
- iOS : 1.7.0 -> 1.8.0 (build 7 -> 8)
- Android : 1.7.0 -> 1.8.0 (versionCode 33 -> 34)

---

## [1.7.0] -- 2026-07-14

### Securite
- **Certificat Pinning** : Activation du plugin `withCertPinning` sur iOS et Android
  - Pin leaf + ISRG Root X1 (expiration 2027-06-01) dans `Info.plist`
  - `network_security_config.xml` avec pins reels sur Android
- **Store Hardening (Sprint 1)** : Alignement des `host_permissions` extension, retrait de `test-overlays.html` des `web_accessible_resources`, alignement des 10 permissions Android (plus de `RECORD_AUDIO`), suppression de 6 dossiers fantomes
- **Logger** : Nouveau package `@vaultkeepr/logger` (redaction automatique des CIDs V0/V1, addresses, tx hashes, base64 >200 chars, mnemonics). 884 sites `console.*` migres vers `logger.{debug,warn,error,info}` sur 138 fichiers
- **FLAG_SECURE** : `useSecureScreen` applique a 24 ecrans vault x 2 plateformes (iOS + Android)
- **Doc crypto** : Mise a jour de tous les SECURITY.md / ARCHITECTURE.md / SYNC.md vers XChaCha20-Poly1305 (vault) + Argon2id (t=3, m=64 MiB, p=4) + 6 badges UI

### Ajouts
- **Mobile / Extension** : Previsualisation in-app des fichiers cloud (`CloudFilePreviewScreen`), nettoyage des parametres, integration de l'onglet cloud et redesign du selecteur d'entrees
- **Extension** : `SyncConflictBanner` UI (P1-3) -- surface visible quand la vault remote est plus recente
- **Blog** : Routes API blog (POST/PATCH/DELETE) + workflow n8n d'auto-publication site web + X
- **Dev.to** : 4 cover images pour les articles dev.to (1Password vs VaultKeepR, Bitwarden vs VaultKeepR, migration LastPass, zero-knowledge encryption)
- **Web** : Page `/pricing` et `/fr/pricing` avec JSON-LD FAQPage + Product, section `MiniPricing` inline sur la home, `StickySubNav`, `TopBanner` (dismissible), `ComparePreview` (6 cartes /compare), 3 articles long-tail (raspberry-pi, no-email, argon2id-vs-bcrypt), BACKLINK-PLAN.md, 38 nouvelles cles i18n EN + FR

### Corrections
- **Sync** : Audit cross-device P0-P2 complet (10 fixes, 0 regression)
  - P0-2 : `restoreIpfsMetadata` passe de LWW entry-level a 3-way merge field-level (5 tests)
  - P0-4 : Race condition pull/upload mobile resolue par mutex in-process partage (9 tests)
  - P1-1 : CRDT entry-replace staleness fix (`mergeDocuments`, `mergeIndependentDocs`) -- 6 tests
  - P1-3 : Surface `SyncConflict` descriptor + 2 messages IPC + 5 cles i18n FR/EN (5 tests storage)
  - P1-4 : Merge base snapshot pre-push dans `IpfsAutosave` (perte d'edit local cross-device)
  - P1-5 : `getDeviceId()` retourne un UUID v4 stable par install (au lieu de "ios-ios" bugge) -- 12 tests
  - P2-1 : Test E2E cross-device (`crossDevice.e2e.test.ts`) -- 9 scenarios (a trouve 2 vrais bugs)
  - P2-2 : `purgeTombstones()` appelee apres merge
- **SEO** : Resolution des problemes GSC -- redirections 301 sur `/landing` et `/passkey-auth`, `noindex` sur `/settings`, `/turbo-*`, `/premium/checkout`, og/twitter images et `_next/static`, retrait du bug bounty du sitemap, dates reelles blog dans le sitemap
- **Extension** : `escapeHtml` echappe desormais `"` et `'` ; `includesIgnoreAccents` via `stripDiacritics` ; `simulateUserFill` retire `element.click()`, dispatch `beforeinput` en premier, respecte `defaultPrevented` ; retro-compat V1 overlay phishing ; `classifyFormSignals` par typed intent (7 call sites) ; `handleFill` scope au form le plus proche
- **Extension** : Correction `Rules of Hooks` dans `overlays-v2/generate` (useCallback/useMemo avant le early return) + clés i18n manquantes `generator.copy` et `generator.strength.*`
- **n8n** : Regeneration du workflow JSON avec escaping correct (JSON valide)
- **Dev.to** : Redesign des cover images

### Ameliorations
- **Web** : Refonte SEO -- HeroSection avec H1 keyword visible, signaux de confiance, CTA secondaire, ancrages (#features, #how-it-works, #security, #faq), deplacement de 31 fichiers .md obsoletes vers `archive/`
- **Tests** : Suite de tests de securite exhaustive -- 1015 tests sur tous les packages ; 1529/1529 passent (105 fichiers, 0 echec) apres 30 corrections de tests

### Versioning
- Extension Chrome/Firefox : 1.7.0 (deja alignee)
- iOS : 1.6.5 -> 1.7.0 (build 6 -> 7)
- Android : 1.6.5 -> 1.7.0 (versionCode 31 -> 33)

---

## [1.6.5] -- 2026-06-02

### Ajouts
- **Legacy** : Synchronisation cross-device chiffrée de bout en bout des bénéficiaires via IPFS
  - Cryptographie résiliente utilisant HKDF et dérivation locale de clé pour protéger les métadonnées bénéficiaires
  - Endpoint serveur `/api/legacy/beneficiaries-cid` pour enregistrer de manière décentralisée le pointeur CID IPFS
- **Android** : Implémentation native complète de `AutofillService` (`VaultAutofillService.kt`) pour le remplissage automatique d'identifiants à l'échelle du système

### Corrections
- **iOS** : Correction de la navigation et du rafraîchissement d'état après l'activation manuelle ou automatique du Legacy
- **Extension** : Amélioration du filtrage exact des URLs pour le remplissage automatique TOTP et credentials
- **Mobile / Extension** : Correction du bug d'affichage des labels de bénéficiaires sur les écrans secondaires

---

## [1.6.4] -- 2026-05-29

### Ajouts
- **Legacy** : Nouveau système de transmission de vault chiffrée à des bénéficiaires désignés
  - **Smart Contract** : `VaultKeeperLegacy.sol` (Base Mainnet — Chain ID 8453)
    - Heartbeat on-chain avec cooldown configurable
    - Gestion multi-bénéficiaires avec parts en pourcentage (total = 100%)
    - Activation par le propriétaire ou expiration automatique du heartbeat
    - Claim des fragments chiffrés via signature ECDSA (enveloppe EIP-712)
    - Émission d'events : `HeartbeatUpdated`, `VaultActivated`, `FragmentClaimed`
    - Script de déploiement Foundry (`DeployLegacy.s.sol`) — déployé sur Base Mainnet
  - **Package** `@vaultkeepr/legacy` : SDK TypeScript complet
    - `heartbeat.ts` : mise à jour on-chain + scheduling automatique (1x/semaine)
    - `beneficiary.ts` : ajout/suppression/liste des bénéficiaires avec validation des parts
    - `envelope.ts` : chiffrement ECIES des fragments vault pour chaque bénéficiaire
    - `contract.ts` : ABI et helpers pour interagir avec `VaultKeeperLegacy`
    - `legacy.ts` : orchestrateur de haut niveau (activation, claim, status)
    - Suite de tests : 3 fichiers de tests unitaires (heartbeat, beneficiary, envelope)
  - **Web** : 8 nouvelles API routes `/api/legacy/*`
    - `activate` : activation manuelle du legacy (propriétaire)
    - `check-expiry` : vérification de l'expiration du heartbeat
    - `claim` : claim d'un fragment par un bénéficiaire (avec signature)
    - `claim-invite` : validation du lien d'invitation bénéficiaire
    - `encode-call` : encodage des calldata pour les transactions on-chain
    - `invite` : génération et envoi de liens d'invitation aux bénéficiaires
    - `notify` : notification Telegram + email vers les bénéficiaires
    - `status` : statut complet du vault legacy (heartbeat, bénéficiaires, activation)
  - **Web** : Page d'invitation bénéficiaire (`/legacy/invite`)
    - Layout dédié avec validation du token d'invitation
    - Interface de claim avec connexion de compte et signature
  - **iOS / Android** : Nouvel écran `LegacyScreen`
    - Dashboard de configuration Legacy (heartbeat, liste bénéficiaires, statut)
    - Ajout/suppression de bénéficiaires avec répartition des parts
    - Indicateur visuel du statut heartbeat (actif / expiré / non configuré)
    - Navigation intégrée depuis `RootNavigator` et `SettingsScreen`
  - **Extension** : Nouveau panneau `LegacyPanel`
    - Accès depuis les paramètres de l'extension (SettingsView)
    - Configuration du legacy et visualisation du statut heartbeat
- **Telegram Bot** : Bot de notification Legacy (`telegramBot.ts`)
  - Envoi de messages structurés aux bénéficiaires lors de l'activation
  - Instructions de claim avec lien direct vers `/legacy/invite`
  - Documentation complète du setup (`docs/TELEGRAM_BOT_SETUP.md`)
- **Emails Legacy** : Templates d'email pour les notifications bénéficiaires (`legacyEmails.ts`)
  - Email d'invitation initiale avec instructions de claim
  - Email d'activation avec lien sécurisé et deadline

### Corrections
- **Paiement Crypto** : Refactoring des routes `/api/premium/crypto/order` et `/api/premium/crypto/status`
  - Séparation des responsabilités order/status
  - Gestion améliorée des erreurs de polling on-chain
- **Alias** : Mise à jour de la configuration `packages/alias/src/config.ts`
- **Account abstraction** : Mise à jour de la configuration `packages/smart-account/src/config.ts`

### Types et i18n
- **Core** : Extension de `packages/core/src/types.ts` avec les types Legacy (`LegacyConfig`, `Beneficiary`, `LegacyStatus`)
- **i18n** : Ajout des clés de traduction Legacy dans `packages/i18n/src/translations.ts` (FR + EN)

### Infrastructure
- **Vercel** : Ajout de `apps/web/vercel.json` pour la configuration des rewrites et headers de sécurité
- **Broadcast** : Artifacts de déploiement Foundry sur Base Mainnet (`contracts/broadcast/DeployLegacy.s.sol/8453/`)
- **Tests** : Suite de tests `VaultKeeperLegacy.t.sol` pour le smart contract

### Versioning
- Branche `legacy` créée depuis `release/1.6.4`
- Smart Contract `VaultKeeperLegacy` déployé sur Base Mainnet (Chain ID 8453)

---

## [1.6.3] -- 2026-05-24

### Securite
- **HPKP** : Ajout du header `Public-Key-Pins` (report-only) sur `app.vaultkeepr.xyz` avec pin SHA-256 du certificat Let's Encrypt
- **Relay Bundler** : Proxy securise `/api/relay/bundler` pour les appels ERC-4337 (Pimlico) -- la cle API n'est plus exposee cote client

### Corrections
- **Extension** : Correction des faux positifs de detection de formulaires de login (`login-detect.ts`)
  - Ajout de 17+ patterns d'ignore (contact, newsletter, support, chat, feedback, subscribe, etc.)
  - `hasLoginForm()` exige desormais 2+ signaux (autocomplete, pattern, label) au lieu de 1
  - Les champs email isoles dans des formulaires non-login ne declenchent plus l'overlay
- **Extension** : Le username est desormais capture au moment du form submit (snapshot `_pendingSaveData`)
  - Corrige le bug ou seul le mot de passe etait enregistre lors de la sauvegarde de credentials
  - Le save prompt utilise les credentials snapshotees au lieu de re-collecter les champs DOM (evite les valeurs vides apres navigation SPA)
- **Extension** : Ajout du save prompt automatique apres generation de mot de passe via le bouton de l'extension
  - Timer de 2 secondes post-generation pour laisser le temps de remplir le username
  - Detection automatique add/update selon les entries existantes
- **Extension** : Correction du bug "Premium requis pour creer des alias email" (`usePremium.ts`)
  - Ajout d'une decouverte cross-adresse (`findAnyStoredLicenseKey`) quand l'adresse change (migration EOA → compte ERC-4337)
  - Migration automatique de la licence vers la nouvelle adresse
- **Extension** : Les mots de passe generes sont desormais accessibles dans l'historique du generateur
  - `getGeneratedHistory()` retourne maintenant les passwords (auparavant stripes pour securite mais empechait reveal + copy)

### Ameliorations
- **Extension / iOS / Android** : Ajout du bouton reveal/hide (Eye/EyeOff) dans l'historique des mots de passe
  - Generateur : chaque mot de passe genere est masque par defaut avec toggle individuel
  - Detail d'un identifiant : l'historique des anciens mots de passe a desormais un toggle reveal par item
  - Uniformisation du comportement sur les 3 plateformes
- **Notes** : Correction de la couleur de police des notes dans les credentials (uniformisation du blanc)

### Versioning
- Extension Chrome/Firefox : 1.6.2 → 1.6.3
- iOS : 1.6.1 → 1.6.3 (build 4)
- Android : 1.6.1 → 1.6.3 (versionCode 26)

---

## [1.6.2] -- 2026-05-22

### Corrections
- **QRSync** : Correction du transfert de vault entre iOS et l'extension -- le vault recu via QR pairing est maintenant correctement importe dans le storage de l'extension (le `CustomEvent` n'etait ecoute par aucun listener)
- **QRSync** : Correction de l'adresse AA (Account Abstraction) apres reception du vault -- le secretKey est stocke avant le mot de passe pour eviter une race condition lors de la derivation d'identite
- **QRSync** : Fermeture automatique du panneau Parametres apres un import reussi
- **QRSync** : Transfert automatique de la licence Premium lors du pairing entre appareils

### Ameliorations
- **Sync IPFS** : Polling accelere de 30s/60s a **10 secondes** sur toutes les plateformes (iOS + Extension)
- **Extension** : Le popup poll IPFS toutes les 10s tant qu'il est ouvert (chrome.alarms limite a 30s en background)
- **Extension** : Alarmes background reduites de 5min/1min a 30s/30s

### Versioning
- Extension Chrome/Firefox : 1.6.1 → 1.6.2
- iOS : polling modifie (pas de bump de version)

---

## [1.6.1] -- 2026-05-19

### Securite
- **Audit P0 -- In-App Purchase** : Hardening complet du pipeline de validation IAP
  - (P0-#1) Validation serveur Android IAP via Google Play Developer API (`purchases.subscriptionsv2.get`, JWT RS256)
  - (P0-#2) Verification cryptographique des signatures JWS Apple StoreKit 2
    - Pinning du certificat Apple Root CA - G3 (SHA-256 verifie)
    - Validation de la chaine x5c (DER), verification ES256 IEEE-P1363
    - 8 tests de rejet (alg=none, alg=HS256, x5c manquant, DER invalide)
  - (P0-#3) Whitelist stricte de productId (`productIdMap.ts`) -- suppression de tous les `String.includes()` pour l'inference de tier
    - Apple : `com.vaultkeeper.app.<tier>.<billing>`
    - Android : tuple `(productId, basePlanId)` -- 10 cas de test
  - (P0-#4) Rejet des signatures passkey legacy `0xpasskey` (bypass par rawId publique)
    - L'adresse synthetique derivee du rawId n'est plus acceptee server-side
    - 5 tests couvrant le vecteur de forgery historique
- **Passkey ECDSA** : Infrastructure cryptographique reelle pour les utilisateurs sans compte connecte
  - Phase 2 : Derivation secp256k1 via WebAuthn PRF extension + HKDF-SHA256
  - Phase 3 : Integration du stealth signer dans VaultView (4 callsites remplaces)
  - Binding TOFU (Trust-On-First-Use) avec protection anti-squat via `expectedCid`
  - Aucune dependance npm ajoutee -- `@noble/hashes`, `@noble/curves`, `viem`
- **WalletConnect** : Suppression complete du protocole WalletConnect de l'extension
  - `walletConnect.js` remplace par un stub no-op deprecie (482 → 72 lignes)
  - Suppression des endpoints WSS WalletConnect du CSP et du manifest
  - L'identite est desormais geree exclusivement par l'account abstraction (ERC-4337)

### Corrections
- **Sync** : Hardening du 3-way merge (`threeWayMerge`) -- 4 bugs de perte de donnees corriges
  - B1 : Propagation des suppressions de dossiers cross-device via `folderTombstones` (TTL 30 jours)
  - B2 : `cloudQuotaUsed` recalcule a partir des fichiers merges (plus de derive ascendante)
  - B3 : Merge field-level pour `documents` et `cloudFiles` (plus de LWW entier)
  - B4 : Tie-breaker deterministe pour les conflits simultanees
  - 16 tests de regression
- **Resilience** : Preservation de l'etat local sur erreurs transitoires serveur (5xx / reseau)
  - `cidPointer.ts` : Result type discrimine (`auth` vs `network` vs `corrupted`) -- plus de clearing premature de delegation
  - `PremiumContext` : Cache premium preserve sur erreurs 5xx/reseau (iOS, Android, Web)
- **Mobile** : Fix du drift d'adresse AA apres re-authentification biometrique
  - Remplacement de `getOrCreateSecretKey()` par `getStoredSecretKey()` durant le deverrouillage biometrique (iOS + Android)
  - Initialisation d'identite forcee meme avec mot de passe vide (flow Passkey)
- **Extension** : Auto-signature avec la cle masquee de l'appareil (`getHiddenWalletFromSecretKey`) en fallback quand aucune delegation n'est disponible
- **Extension** : CSP simplifiee (`connect-src 'self' https:`) -- suppression de la whitelist WalletConnect
- **iOS** : Fix Restore Purchase StoreKit 2 (`getAvailablePurchases` au lieu de `restorePurchases` casse dans expo-iap v3)

### Ajouts
- **Mobile** : Filtre par tags dans la liste des identifiants (iOS + Android)
  - Barre horizontale scrollable avec chips colores dynamiques
  - Selection/deselection par tap avec retour haptique

### Versioning
- Extension Chrome/Firefox : 1.6.0 → 1.6.1
- iOS : 1.6.0 → 1.6.1 (build 1)
- Android : 1.6.0 → 1.6.1 (versionCode 19)

---

## [1.6.0] -- 2026-05-17

### Securite
- **Sharing v2** (SEC-R4) : Suppression de l'ECDH self-loop dans le partage securise
  - Derivation directe `HKDF(ephemeralPrivKey, SHA256(PIN))` au lieu du faux `ECDH(priv, priv*G)`
  - URL fragment contient la cle privee (32 bytes) au lieu de la publique (65 bytes) -- URL plus courte
  - Blob v2 plus compact (pas de cle privee chiffree dans le blob, -72 bytes)
  - Retrocompatibilite v1 maintenue en lecture pour les shares existants
  - 8 appelants mis a jour (iOS, Android, Extension, Web)
- **CSP Extension** (SEC-R7) : Content Security Policy durcie avec 9 directives
  - `default-src 'self'` -- tout bloque par defaut
  - `connect-src` whitelist de 5 domaines + 2 WSS WalletConnect
  - `frame-src 'none'`, `object-src 'none'`, `base-uri 'self'`
  - `wasm-unsafe-eval` conserve (requis pour Argon2 + Automerge CRDT)
  - Audit confirme : zero `eval()` / `new Function()` dans le codebase

### Corrections
- **Core** : Fix `openpgp/lightweight` → `openpgp` dans `import.ts`
  - Le subpath `./lightweight` ne definit pas de condition `import` Node -- bloquait les tests
  - Resolution des 2 echecs pre-existants dans la suite de tests core
  - Debloquage du package `@vaultkeepr/recovery` (tests non executables avant)
- **Parite P2** : Formalisation de 6 features deja implementees mais non documentees
  - Android Credential Provider (`VaultAutofillService.kt`)
  - Google Play Billing (`PremiumContext.tsx` + `expo-iap`)
  - Email Aliases iOS/Android (`AliasPanel.tsx` + `useAlias.ts`)
  - Password History (3 plateformes)
  - Passphrase Generator (3 plateformes)
  - Seed Phrase Manager (Extension `EditForm` + `DetailPane` + iOS/Android folders)

### Tests
- **241 tests, 0 echec** (vs 163 tests, 2 echecs en 1.5.x)
  - `@vaultkeepr/core` : 95 → **173** tests (+78)
  - `@vaultkeepr/premium` : 6 → **31** tests (+25)
  - `@vaultkeepr/recovery` : 0 → **8** tests (debloque)
  - Nouveaux fichiers : `sharing.test.ts`, `passwordHealth.test.ts`, `passwordStrength.test.ts`

### Versioning
- Unification cross-plateforme a **1.6.0**
  - Extension Chrome/Firefox : 1.5.0 → 1.6.0
  - iOS : 1.5.1 → 1.6.0 (build 8)
  - Android : 1.5.2 → 1.6.0 (versionCode 19)

---

## [1.5.2] -- 2026-05-05

### Corrections
- **iOS** : Correction du rejet Apple App Store (Guideline 3.1.2(c)) -- ajout des liens Terms of Use et Privacy Policy dans le flow d'achat in-app
- **iOS** : Suppression du champ de saisie de licence visible (Guideline 3.1.1) -- le premium cross-plateforme passe desormais silencieusement par l'adresse derivee de l'appareil
- **iOS** : Ajout d'un footer legal sous le bouton d'achat avec explication du renouvellement automatique
- **iOS** : Optimisation du layout `PremiumScreen` pour garantir la visibilite du footer legal
- **Android** : Build AAB 1.5.2 (versionCode 10) pour le Play Store
- **i18n** : Remplacement de tous les textes hardcodes restants en francais par des cles de traduction

---

## [1.5.1] -- 2026-05-04

### Corrections
- **Web** : Resolution de la parite fonctionnelle Webapp / iOS -- integration de la gestion de synchronisation
- **Web** : Ajout du Delegation Status Card et de l'affichage de la connexion de compte dans l'onglet Sync des parametres
- **Web** : Finalisation du flux de renouvellement de delegation (signature + stockage persistant)
- **Web** : Suppression du code legacy de synchronisation CRDT (erreurs JSON)
- **iOS** : Restauration de la synchronisation IPFS et du flux de recovery
- **i18n** : Correction des cles de traduction manquantes pour les indicateurs de statut de sync

---

## [1.5.0] -- 2026-05-03

### Ajouts
- **Premium** : Nouveau modele a 4 paliers (Free / Premium / Pro / Ultimate)
  - Free : 1 document, 5 MB max, pas de cloud
  - Premium : 2 documents, 25 MB max, 10 MB cloud
  - Pro : 5 documents, 25 MB max, 50 GB cloud
  - Ultimate : documents illimites, 50 MB max, stockage illimite
- **Cloud** : Stockage cloud chiffre multi-noeud avec chiffrement de bout en bout
- **Paiement Crypto** : Checkout anonyme multi-chain (BTC, ETH, SOL, USDC) pour le plan Lifetime a 299 EUR
  - Derivation HD multi-chain avec polling on-chain en temps reel
  - Taux de change CoinGecko live
  - Timer flexible (2h pour BTC, 30min pour les autres)
  - Livraison automatique de cle de licence sans email
- **Landing Page** : Refonte avec nouvelles features (Cloud, Quick Share, TOS AI, Password Health), badges Premium (couronne Lucide), lien Android/Play Store
- **Privacy Policy** : Mise a jour pour refleter les nouvelles pratiques de gestion des donnees cross-plateforme
- **Android** : Premier build AAB 1.5.0 pour le Google Play Store (test interne)
- **Extension** : Publication v1.5.0 Chrome Web Store et Firefox Add-ons

### Corrections
- **Extension** : Correction du build de production (resolution des dependances)
- **iOS** : Synchronisation des versions Xcode (1.5.0, build 8)
- **Legal** : Mise a jour des CGV avec plan Lifetime, Fair Use, et clauses de non-remboursement crypto

---

## [1.4.0] -- 2026-04-29

### Ajouts
- **Extension** : Redesign des bannieres anti-phishing -- nouveau design plus visible et informatif
- **Extension / iOS** : Tour d'onboarding interactif avec spotlight guide pour les nouveaux utilisateurs
- **Extension** : Amelioration du panneau de gestion des alias email
- **NFC** : Implementation complete du protocole PACE sur iOS -- ecriture/lecture de mots de passe chiffres sur tags NFC
- **Passkeys** : Support WebAuthn/FIDO2 cross-plateforme (Extension + iOS)
- **IPFS Sync** : Synchronisation cross-plateforme amelioree avec nettoyage des emojis dans les traductions
- **CRDT Sync** : Nouveau package `@vaultkeepr/sync` base sur Automerge
  - Phase 2 : Integration du merge CRDT sur toutes les plateformes
  - Phase 3 : Payloads IPFS dual-format (JSON + CRDT)
  - Phase 5 : Cleanup et gestion des tombstones
- **CI** : Workflow de synchronisation automatique vers le repo public open-core
- **Recovery** : Correction du type mismatch pour `decryptVault` dans la creation de vault fragmentee

### Corrections
- **Mobile** : Correction de l'alignement des coordonnees du spotlight tour sur Android
- **Tests** : Mise a jour des tests de migration vault pour la nouvelle logique de categorisation notes/seeds

---

## [1.3.0] -- 2026-04-21

### Ajouts
- **Secure Share** : Redesign complet du partage securise
  - Nouveau sous-domaine `secret.vaultkeepr.xyz` pour les liens partages
  - Message personnel optionnel avec chaque partage
  - i18n complete (FR + EN) pour tous les textes du module
- **Quick Share** : Nouveau module standalone sur toutes les plateformes (Web, Extension, iOS, Android)
  - Partage de liens, notes, et fichiers (Premium only)
  - Upload jusqu'a 50 MB avec message personnalise
  - Accessible via bouton raccourci dans la barre d'outils de l'extension
- **Extension** : Redesign complet de la navigation et de l'UI popup
  - Reorganisation du menu parametres en 5 categories logiques
  - Correction de l'affichage du generateur de mots de passe

### Corrections
- **Extension** : Fix CSP bleeding overlay (`display: none` inline)
- **Extension** : Fix WalletConnect attestation 400 (metadata.url corrige)
- **Extension** : Ajout de la cle publique dans le manifest pour stabiliser l'ID d'extension
- **Extension** : `declarativeNetRequest` pour spoofer l'Origin des WebSockets WalletConnect (bypass 403)
- **i18n** : Suppression de la cle `title` dupliquee dans les traductions du generateur

---

## [1.2.0] -- 2026-04-20

### Ajouts
- **NFC PACE** : Authentification NFC des documents d'identite via le protocole PACE (iOS)
- **Secure Documents** : Coffre-fort de documents securises (Premium)
  - Upload et chiffrement de documents sensibles (CNI, passeport, permis, RIB, assurance)
  - Fragmentation sur plusieurs noeuds IPFS avec XChaCha20-Poly1305
  - Apercu floute avec reveal temporise (15 secondes)
  - Extraction OCR avec verification biometrique NFC
- **Android** : Premiere release de l'application mobile Android (React Native + Expo 55)
- **Extension** : Corrections multiples de stabilite

---

## [1.1.0] -- 2026-04-05

### Ajouts
- **Premium** : Refonte visuelle complete (Glassmorphism, animations, refresh global de l'UI)
  - Nouveau modal de souscription Premium
  - Integration des outils de securite dans l'interface Premium
- **Web** : Overhaul visuel Premium avec modale, integration Password Health et Breach Scanner

### Corrections
- **iOS/Web** : Fix de l'authentification IPFS sync, suppression du double Face ID, amelioration des performances de ListScreen
- **CSP** : Ajout de nonce aux scripts JSON-LD dans le layout et les pages blog

---

## [1.0.0] -- 2026-03-30

> Premier tag de release stable.

### Ajouts
- **Core** : Moteur cryptographique XChaCha20-Poly1305 + Argon2id (64 MiB, 3 iter, 4 parallelism)
  - HMAC-SHA256 commitment scheme anti-substitution
  - Compression gzip avant chiffrement
  - Support des vault versions 2 et 3
- **Recovery** : Shamir Secret Sharing (3-of-5) avec chiffrement HKDF par fragment
  - Distribution : Device, IPFS, Contact de confiance, Smart Contract, API VaultKeepR
- **Premium** : Systeme de licences HMAC-SHA256 signees serveur
  - Stripe (Web), In-App Purchase (iOS), cle de licence (Extension)
  - Email templates premium (dark theme, logo, bilingue)
- **IPFS** : Upload/download avec fallback multi-gateway (`Promise.any()`)
- **Passkeys** : Support WebAuthn/FIDO2 complet (ES256, P-256 ECDSA)
- **TOTP** : Authenticator integre (SHA-1, SHA-256, SHA-512) avec countdown anime
- **Password Health** : Dashboard avec scoring zxcvbn, detection de reutilisation
- **Breach Monitoring** : Integration HIBP avec k-anonymity
- **Email Aliases** : Generation et gestion d'alias email (Premium)
- **Password Generator** : Generation cryptographique avec rejection sampling (elimination du biais modulo)
- **Smart Contract** : `VaultKeeperFragments.sol` -- stockage on-chain de fragments chiffres (EVM)
- **Bug Bounty** : Programme Bug Bounty Vault Challenge avec page, scripts et API
- **Web App** : Next.js 15 (App Router)
  - Landing page avec animations particules et glassmorphism
  - Vault CRUD complet (mots de passe, cartes, identites, documents)
  - Blog SEO (12 articles)
  - Pages legales bilingues (Privacy Policy, CGV, Security Policy)
  - Sitemap, robots.txt, OpenGraph, JSON-LD
- **iOS App** : React Native 0.83.2 + Expo 55
  - Face ID / Touch ID
  - NFC document scanning
  - Credential Provider (AutoFill iOS)
  - WalletConnect v2 deep linking
  - 23 ecrans
- **Extension Chrome** : Manifest V3
  - Detection intelligente de formulaires de login avec overlay autofill
  - Detection de formulaires d'inscription avec generateur
  - Autofill identite et cartes bancaires
  - Autosave observer (detection de soumission reussie)
  - Detection anti-phishing dApp (MetaMask, ChainPatrol, Scam Sniffer)
  - Raccourcis clavier (`Cmd+Shift+L`, `Cmd+Shift+G`)
  - Palette de commandes (`Cmd+K`)
  - 39 composants React dans le popup
- **Extension Firefox** : Port du codebase Chrome avec manifest adapte
- **i18n** : Francais + Anglais complet (`@vaultkeepr/i18n`)
- **CI/CD** : GitHub Actions (lint, type-check, build, test, E2E Playwright)
- **Tests** : 241+ tests unitaires et d'integration sur 7 packages
- **Legal** : Declaration ANSSI, BIS Export Control, conformite Chrome Web Store et Firefox Add-ons
- **Securite** :
  - Audit complet pre-bug bounty (C1, C2, H1-H4, M3, M5, L1)
  - Suppression de PBKDF2 (v1) -- Argon2id uniquement
  - Suppression de `unsafe-eval` du CSP
  - Auto-backup des stores
  - Hardening API complet (auth + rate limiting sur toutes les routes)
  - Monitoring Umami via middleware
  - Hardening serveur (SSH key-only, UFW, Fail2Ban, systemd sandboxing)

---

## [0.x] -- 2026-03-03 a 2026-03-29 (Pre-release)

### Infrastructure initiale
- **2026-03-03** : Commit initial + synchronisation deps Expo 55 pour iOS
- **2026-03-21** : Import monorepo complet avec structure Turborepo
  - Configuration CI GitHub Actions (Node 22)
  - Resolution des problemes de lockfile workspaces
  - Build pipeline : core > i18n > ipfs > wallet > premium > alias > cloud > web > extension

### Developpement pre-1.0
- **2026-03-24** : Interface Fragments, landing "Coming Soon", systeme Premium, contrats Solidity
- **2026-03-26** : Modernisation UI/UX + refactoring VaultView.tsx (3670 > 2677 lignes, -27%)
  - Extraction de composants UI
  - 40 tests unitaires pour les modules extraits
  - Overlay d'onboarding first-run pour l'extension
- **2026-03-27** : Ajout de framer-motion pour les animations du popup extension
- **2026-03-28** : Gateway IPFS custom, fix WalletConnect, architecture modulaire du content script
- **2026-03-29** : Modernisation UX iOS -- alignement visuel avec l'extension

### Securite pre-launch (2026-03-31 a 2026-04-02)
- Audit legal, securite, monitoring, backup
- Rewrite des politiques de confidentialite
- Hardening API (auth + rate limiting)
- Overlay TOTP temps reel avec boutons Fill + Copy
- Performance overlay : latence reduite (debounce 30ms, cache 5s TTL, animations 150ms)
- QR code WalletConnect pour signature IPFS
- Isolation complete du vault (purge WC SDK keys)

---

*VaultKeepR -- Decentralized. Private. Yours.*
