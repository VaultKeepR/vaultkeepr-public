# Enveloppes hybrides post-quantiques : matrice d'interopérabilité et ordre de déploiement

Statut : étapes 1, 2a et 2b de la feuille de route, **écriture désactivée par
défaut et impossible dans un binaire de production**. Aucun client ne produit
d'enveloppe hybride tant que `isPqHybridWriteEnabled()` est faux, et le drapeau ne
peut s'ouvrir que dans une version de développement.

## Ce qui est en place

| Élément | Fichier | Rôle |
| --- | --- | --- |
| Échange hybride | `packages/core/src/pq/hybrid.ts` | X25519 + ML-KEM-768, combinateur HKDF-SHA256 lié à la transcription |
| Enveloppe compacte | `packages/core/src/pq/hybridEnvelope.ts` | enveloppe `v: 2`, `alg: "x25519-ml-kem-768-hkdf-sha256"`, corps base64 |
| Payload v5 | `packages/core/src/pq/hybridPayload.ts` | écriture v5 derrière le drapeau |
| Ouverture unifiée | `packages/core/src/pq/unlock.ts` | un seul point de dispatch secp256k1 / hybride |
| Lecture mobile | `packages/core/src/pq/mobileUnlock.ts` | ouverture d'un payload à enveloppe (v1, v2, v5) depuis le mot de passe et le sel Argon2id |
| Écriture mobile | `packages/core/src/pq/mobileUnlock.ts` | création, ré-emballage et rotation, derrière le drapeau |
| Migration | `packages/core/src/pq/mobileMigration.ts` | secp256k1 → hybride, essai à blanc, idempotente, retour arrière limité dans le temps |
| Drapeau | `packages/core/src/pq/flags.ts` | `VK_PQ_HYBRID_WRITE=1`, défaut faux, refusé en production |
| Banc | `packages/core/src/pq/bench.ts` | mesures sur appareil et sur Node |
| Auto-test iOS | `apps/ios/src/lib/pqSelfTest.ts` | 13 étapes, coffre jetable en mémoire, version de développement seulement |
| Auto-test extension | `apps/extension/popup-src/src/lib/pqSelfTest.ts` | mêmes 13 étapes dans le popup, `__DEV__` seulement |
| Fixtures d'échange | `apps/ios/src/lib/__fixtures__/`, `apps/extension/popup-src/src/lib/__fixtures__/` | payload v5 et v2 déposés par le CLI / core, plus le payload v5 écrit par le popup |

Dépendance : `@noble/post-quantum` **0.7.1**, version exacte, intégrité sha512 dans
`package-lock.json`, licence MIT, aucun script de cycle de vie. Vérifié en CI par
`scripts/pq/verify-pq-dependency.mjs`.

## Contrat de format

Enveloppe secp256k1 (v1 historique, sans en-tête ; v2 avec étiquette) : quatre
champs hexadécimaux, 326 octets de JSON typique.

Enveloppe hybride (v2) :

```json
{ "v": 2, "alg": "x25519-ml-kem-768-hkdf-sha256", "b": "<base64>" }
```

Corps décodé, 1193 octets, soit 1592 caractères base64 :

| Décalage | Taille | Contenu |
| --- | --- | --- |
| 0 | 1 | version de format interne (`0x01`) |
| 1 | 32 | clé publique éphémère X25519 |
| 33 | 1088 | chiffré ML-KEM-768 |
| 1121 | 24 | nonce XChaCha20 |
| 1145 | 48 | clé maître emballée (+ tag Poly1305) |

Combinateur : `HKDF-SHA256(ikm = ss_X25519 || ss_MLKEM, salt = absent,
info = label || pk_X25519 || pk_MLKEM || ct, 32)`, avec
`label = "vaultkeepr-pq-hybrid-x25519-mlkem768-v1"`. La clé publique et le chiffré
entrent dans l'`info`, donc une substitution de l'un ou de l'autre change la clé
dérivée et l'ouverture échoue.

Contrat on-chain inchangé : `VaultKeeperFragments` garde sa limite de 1024 octets,
le chiffré ML-KEM-768 seul en fait 1088. L'hybride reste hors chaîne.

## Matrice d'interopérabilité

Chaque ligne est couverte par `packages/core/src/pq/hybrid.test.ts` (lecture) et
`packages/core/src/pq/hybridInterop.test.ts` (produit écrit par chaque client, lu
par chaque lecteur). « Lit » veut
dire : ouvre l'enveloppe et rend la clé maître, pas seulement analyse le JSON.

| Blob | Écrit par | Web | Extension | CLI | iOS | Android |
| --- | --- | --- | --- | --- | --- | --- |
| v1, enveloppe sans en-tête (secp256k1) | clients historiques | lit | lit | lit | lit (`mobileUnlock`) | lit (`mobileUnlock`) |
| v2, enveloppe étiquetée secp256k1 | clients après étape 0 | lit | lit | lit | lit (`mobileUnlock`) | lit (`mobileUnlock`) |
| v5, enveloppe hybride | web, extension, CLI (core) et mobile, uniquement drapeau ouvert en développement | lit (`openVaultPayloadMasterKey`) | lit (même code core) | lit (API core, banc) | lit (`mobileUnlock`) | lit (`mobileUnlock`) |
| v6 et au-delà | — | refusé | refusé | refusé | refusé |

La ligne v5 est désormais vérifiée dans les deux sens au niveau des applications,
sans appareil : l'auto-test iOS ouvre la fixture écrite par le popup
(`pqHybridPayload.extension.json`) et l'auto-test de l'extension ouvre les
fixtures écrites par le CLI / core. Ces deux auto-tests ne tournent que dans une
version de développement, sur un coffre jetable, et ne touchent ni au vrai
coffre, ni au stockage, ni à IPFS, ni au réseau. Mode opératoire Chrome :
`apps/extension/docs/PQ_SELFTEST_CHROME.md`. Il n'existe pas encore de chemin
d'import de fixture dans l'application iOS : l'échange sur appareil reste à
faire, en même temps que le banc. refusé |

Depuis l'étape 2a, le mobile a son propre chemin d'ouverture : `loadVault` et
`loadVaultWithKey` détectent `envelope` sur le payload stocké et passent par
`openVaultPayloadOnMobile` (mot de passe + sel Argon2id) ou
`openVaultPayloadMasterKey` (clé déjà en cache). Le résultat est testé des deux
côtés (`apps/ios` et `apps/android`, `vaultStorage.envelope.test.ts`, 5 cas
chacun : v2, v5, clé en cache, ré-écriture même construction, refus d'écriture
hybride drapeau fermé).

En revanche `PQ_HYBRID_READERS.ios` et `.android` restent `false` : le code est
complet et testé en unité, mais ML-KEM-768 n'a encore tourné sur aucun appareil
physique sous Hermes pour ce chemin. Le banc sur appareil (étape 2) est la
condition qui reste, et il n'est pas fait. Le drapeau d'écriture reste donc fermé.

Le mobile n'écrit jamais une construction qu'il n'a pas lue : un payload
à enveloppe est ré-écrit avec la même construction (secp256k1 reste secp256k1),
et une ré-écriture hybride est refusée explicitement tant que
`isPqHybridWriteEnabled()` est faux.

## Écriture mobile (étape 2b)

Trois entrées, toutes dans `packages/core/src/pq/mobileUnlock.ts`, pour que les
deux applications ne divergent pas :

- `createVaultPayloadForMobile` : nouveau coffre. En mode `auto`, l'enveloppe
  hybride (v5) n'est écrite que si le drapeau est ouvert ; sinon la forme
  historique des applications (scellée par la clé Argon2id, sans enveloppe) est
  conservée à l'identique. Un coffre déjà existant sans enveloppe n'est jamais
  mis à niveau ici : il est ré-emballé tel qu'il était.
- `rewrapVaultPayloadForMobile` : changement de mot de passe. Le mode `keep`
  (défaut) garde la construction lue ; le mode `hybrid-envelope` est la mise à
  niveau explicite, utilisée par la migration et pour tourner l'identité.
- `mobileConstructionOf` : nomme la construction d'un payload stocké, pour que
  l'application n'ait pas à réinterpréter les en-têtes.

Le drapeau est désormais ceinturé : `isHybridWriteBuildAllowed()` est faux dans
un bundle React Native de production (`__DEV__ === false`, compilé ainsi dans les
builds release et TestFlight) et sous `NODE_ENV=production`. `VK_PQ_HYBRID_WRITE=1`
ne suffit donc plus dans un binaire de production, et
`setPqHybridWriteEnabled(true)` y lève une erreur au lieu d'être ignoré.

Aucun code produit n'appelle `setPqHybridWriteEnabled` ni
`createHybridVaultPayload` : les applications passent uniquement par les trois
entrées ci-dessus, plus le drapeau lu par le banc de développement.

## Migration d'enveloppe

`packages/core/src/pq/mobileMigration.ts`, jamais appelée automatiquement :

- `planVaultEnvelopeMigration` : lecture seule, dit si un payload est candidat et
  pourquoi il ne l'est pas (`already-hybrid`) ;
- `applyVaultEnvelopeMigration` : produit le payload hybride, exige le drapeau,
  et rend l'ancien payload avec une échéance de retour arrière (une heure par
  défaut). L'option `dryRun` calcule réellement la nouvelle enveloppe, ce qui
  prouve que la clé déverrouille le coffre et que le scellement hybride
  fonctionne, sans rien persister ;
- `rollbackVaultEnvelopeMigration` : rend les octets d'avant tant que l'échéance
  n'est pas passée, puis refuse explicitement.

La migration est idempotente : un payload déjà hybride rend `changed: false` au
lieu d'être re-scellé. Et elle ne produit jamais de double enveloppe : le retour
arrière remplace l'enveloppe hybride, il ne l'accompagne pas. Rester en double
format annulerait la protection, un attaquant attaquant la plus faible.

Plan de retrait de l'ancienne enveloppe : non activé. La séquence prévue est
migration explicite sur un canal interne, mesure, puis suppression de l'ancienne
enveloppe et du drapeau dans une version ultérieure, chaque étape testée.

### Erreur explicite pour les lecteurs antérieurs à l'étape 0

Un client livré avant l'étape 0 ne connaît ni `v` ni `alg` : devant une enveloppe
hybride il tentera secp256k1 et échouera sur un message de déchiffrement générique.
On ne peut pas corriger un binaire déjà livré. Deux garde-fous côté code actuel :

- `decryptKeyEnvelope` refuse une enveloppe hybride avec
  `Not a secp256k1 envelope` au lieu d'échouer sur un champ hexadécimal absent ;
- `parseVaultPayload` refuse un payload `v5` qui ne porte pas d'enveloppe hybride,
  et `resolveEnvelopeAlgorithm` refuse toute étiquette inconnue avant tout accord
  de clé.

Conséquence pour l'écriture : l'étape 1 doit être déployée sur toute la flotte
avant qu'un seul payload v5 soit écrit. C'est déjà la règle du drapeau
`isPqHybridWriteEnabled()`.

## Ordre de déploiement

1. **Lecteurs d'abord.** Livrer la lecture v5 et l'enveloppe hybride sur web,
   extension et CLI (étape 1), puis sur iOS et Android (étape 2a : `mobileUnlock`,
   fait ici). La ligne v5 du tableau est verte en code ; il manque la mesure sur
   appareil pour que `PQ_HYBRID_READERS` passe à vrai.
2. **Mesurer.** Banc sur appareil réel, cible : ouverture sous 1 s et aucune frame
   bloquée au-delà de 100 ms. Les chiffres du SPIKE donnaient environ 47 ms pour
   l'encapsulation et 65 ms pour la décapsulation sur Hermes ; à confirmer sur
   matériel.
3. **Écrire.** Passer `VK_PQ_HYBRID_WRITE=1` sur un canal interne seulement, jamais
   en production avant que la ligne 5 du tableau soit verte. Depuis l'étape 2b le
   mobile sait écrire le format (création, changement de mot de passe, migration
   explicite) mais reste inerte tant que le drapeau est fermé, et un binaire de
   production le refuse de toute façon.
4. **Ne pas revenir en arrière par double écriture.** Garder une enveloppe
   secp256k1 à côté de l'enveloppe hybride annule la protection : le voleur attaque
   la plus faible. Le retour arrière est un redéploiement de la version antérieure,
   pas un double format.

## Réserve de l'étape 0 sur les appairages

`PairPayload.alg` et `AgentMandateFile.alg` sont écrits depuis l'étape 0 et refusés
explicitement par `parsePairPayload` / l'ouverture de mandat quand l'algorithme est
inconnu, avant tout accord de clé. L'étape 1 n'y touche pas : aucune enveloppe
hybride n'est produite pour les appairages ni pour les mandats. Le jour où ce sera
le cas, le champ `alg` est déjà sur le fil et la version manquante (`v`) devra être
ajoutée de la même manière, avec la même règle : absence = construction
historique, jamais de mise à niveau silencieuse.

## Rotation de l'identité hybride

Trois pistes avaient été documentées :

1. **Version d'identité dans l'enveloppe.** Ajouter `idv` à côté de `v`/`alg` :
   le lecteur choisit la dérivation, l'écrivain peut tourner sans casser les
   anciens payloads. Coût : un champ, une règle de compatibilité, des vecteurs
   gelés en plus.
2. **Matériel de dérivation séparé.** Dériver l'identité d'un secret propre
   (stocké dans l'enveloppe scellée), au lieu du matériel du mot de passe. Coût :
   un secret de plus à sauvegarder et à protéger, donc une nouvelle surface.
3. **Ré-emballage à la volée.** Garder la dérivation actuelle et refuser le
   changement de mot de passe sans ré-écriture complète du payload. Coût :
   aucune nouvelle donnée, et la rotation se fait par le mot de passe.

L'étape 2b retient la troisième, la plus simple, et l'implémente derrière le même
drapeau : `rewrapVaultPayloadForMobile` en mode `hybrid-envelope`.

Raison : l'identité hybride est dérivée du matériel du mot de passe, donc changer
le mot de passe et re-sceller en hybride change réellement l'identité, sans champ
supplémentaire, sans secret supplémentaire à sauvegarder et sans nouveau vecteur
gelé. L'option 1 (`idv`) coûterait un champ et une règle de compatibilité de plus ;
l'option 2 (matériel séparé) ajouterait une surface de secret à protéger. Toutes
deux restent ouvertes si la rotation doit un jour se faire sans changer le mot de
passe.

Dans tous les cas, la rotation ne produit jamais de double enveloppe (voir le
point 4 de l'ordre de déploiement).

## Banc de développement

Sur iOS et Android, un appui long sur la ligne « Version » des réglages lance
`runPqHybridBench` (`__DEV__` uniquement) et affiche les mesures. Depuis l'étape
2b, la même exécution écrit une ligne unique et greppable dans les journaux :

```
[pq-bench] platform=ios it=5 keygen=30.1ms encaps=48.7ms decaps=51.2ms envelope-create=49.8ms envelope-open=52.6ms unlock=85.2ms bytes=1193 b64=1592
```

Visible dans Xcode, Metro et `adb logcat`. La protection anti-capture n'est pas
touchée : la ligne est un `console.log` de développement, retiré des bundles de
production par la transformation habituelle, et l'alerte reste l'affichage dans
l'application.

## Risque de durée de vie de l'identité hybride

L'identité hybride est dérivée par HKDF du matériel déjà utilisé pour sceller
l'enveloppe secp256k1 (clé dérivée du mot de passe, ou clé du portefeuille). Rien
de nouveau n'est stocké ni synchronisé, mais l'identité hybride hérite de la durée
de vie de ce matériel : elle ne peut pas être tournée indépendamment. Une rotation
propre demandera un champ de version d'identité ; hors périmètre de l'étape 1.

## Auto-test sur appareil (iOS, `__DEV__`)

Les réglages iOS ont une section « Post-quantum (dev) », présente uniquement
quand `__DEV__` est vrai :

- un interrupteur pour les écritures hybrides (`setPqHybridWriteEnabled`) ;
  désactivé par défaut, et la fonction lève une erreur hors build de
  développement, donc un binaire de production ne peut pas l'activer ;
- l'état de la lecture hybride, qui ne dépend d'aucun interrupteur : les payloads
  `password-key`, `secp256k1-envelope` et hybride sont déjà acceptés au
  déverrouillage ;
- un bouton « Run PQ self-test » qui exécute `apps/ios/src/lib/pqSelfTest.ts` sur
  un coffre jetable en mémoire.

Le scénario couvre, dans l'ordre : refus de l'écriture hybride drapeau éteint,
écriture hybride d'un coffre neuf, verrouillage puis réouverture, non-migration
d'un coffre `password-key` et d'un coffre `secp256k1`, plan de migration, essai à
blanc (entrée non mutée), migration réelle, retour arrière (et refus hors
fenêtre), changement de mot de passe avec rotation, ouverture de deux payloads
produits par le cœur et la CLI (fixtures dans
`apps/ios/src/lib/__fixtures__/`), refus d'une étiquette d'algorithme inconnue
avant tout accord de clé. Le scénario s'arrête là : aucune étape n'écrit dans
le Keychain, le groupe partagé, le stockage de l'app, IPFS ou le réseau.

### Export vers l'autofill : action séparée

Le seul geste du panneau qui écrit ailleurs que dans la mémoire est un bouton
distinct, « Write test entry to autofill (replaces list) », jamais exécuté par
l'auto-test :

- il publie une identité jetable (`https://self-test.vaultkeepr.xyz`,
  `pq-selftest-user`) via `exportCredentialsToAutofill` ;
- côté natif, l'appel **remplace la liste entière** lue par le
  CredentialProvider : les entrées du vrai coffre disparaissent jusqu'à ce que
  l'app les réécrive, ce qui se produit à la synchro ou au chargement IPFS
  suivants du vrai coffre. Aucune API de lecture ne permet de sauvegarder puis
  restaurer la liste précédente depuis JavaScript : c'est pourquoi le bouton
  demande une confirmation explicite et n'est pas dans le scénario ;
- il refuse de s'exécuter hors build `__DEV__` (`pqAutofillExport.ts`).

Chaque étape écrit trois lignes dans la console (Xcode, Metro) : `[pq-test]
START i/13 <étape>`, puis `[pq-test] END i/13 <étape> <ms> ms`, puis `[pq-test]
PASS|FAIL <étape> <détail>`. Un `[pq-test] SUMMARY` termine l'exécution, avec
l'étape la plus lente, suivi d'une ligne `[pq-test] KDF …` qui donne le nombre de
dérivations calculées, celles réutilisées et le coût de la plus lente. Les
détails ne contiennent que version, construction, nombre d'entrées, durée et
taille : aucune clé, aucun mot de passe, aucun chiffré. À l'écran, la ligne de
progression affiche « running i/13 · <étape> » puis la durée de l'étape.

### Pourquoi l'instrumentation et le cache

L'Argon2id en JavaScript pur coûte environ 3 s sous Node mais **101 s** sur
Hermes sans JIT pour un seul tirage (mêmes paramètres que l'app : t=3, m=65536,
p=4, dkLen=32, sortie identique). Le scénario ouvrait douze fois un coffre, donc
douze dérivations, soit plus de vingt minutes de thread JS bloqué : l'écran
paraissait gelé alors qu'il calculait. Trois corrections :

- le panneau injecte la dérivation de l'app (`useArgon2`, le WebView hash-wasm
  hors du thread JS), donc les chiffres mesurés sont ceux d'un déverrouillage
  réel, pas ceux du repli JavaScript ;
- les dérivations sont mises en cache par (mot de passe, sel) le temps d'une
  exécution : douze appels deviennent trois calculs et neuf réutilisations ;
- chaque étape cède la main à l'interface (`setTimeout 0`) et journalise son
  début, sa fin et sa durée, avec une alerte `[pq-test] KDF SLOW` au-delà de 5 s.

### Isolation

L'auto-test ne touche jamais le vrai coffre : il n'importe que le cœur
cryptographique, le journal et ses deux fixtures, et travaille sur des chaînes
JSON en mémoire, avec un mot de passe et un sel jetables. Il n'importe ni le
stockage, ni le Keychain, ni IPFS, ni le réseau, ni le module d'autosave.

La synchronisation IPFS de l'app, elle, tourne en arrière-plan : `IpfsAutosave`
est monté par `AppProviders`, fait un premier `pull` au montage, un à chaque
retour au premier plan et un par intervalle. Ses lignes `[IpfsAutosave] …
SYNC DIAGNOSTICS pre-pull` viennent donc de l'app, pas du test. Comme ce `pull`
peut fusionner puis réécrire le vrai coffre et coûte du temps CPU, le panneau met
la synchronisation en pause (`setDevSyncPaused`) pendant l'exécution et la
rétablit ensuite. Ce verrou ne peut s'armer que dans un build `__DEV__` : hors
développement le setter ne fait rien et le lecteur répond `false`.

Le mot de passe des fixtures est un secret de test jetable, documenté dans le
fichier de fixture ; il n'est jamais journalisé et ne protège aucune donnée
réelle.

## Drapeaux par défaut et interrupteur de lecture

État livré en 1.8.13 : **tout est fermé en écriture, et la lecture v5 est ouverte**
avec un interrupteur pour la refermer.

| Drapeau | Valeur par défaut | Comment il s'ouvre ou se ferme |
| --- | --- | --- |
| `isPqHybridWriteEnabled()` | `false` | `VK_PQ_HYBRID_WRITE=1` (CLI, banc) ou `setPqHybridWriteEnabled(true)` dans un écran de développement ; refusé dans un binaire de production |
| `isPqHybridReadEnabled()` | `true` | `VK_PQ_HYBRID_READ=0` (ou `setPqHybridReadEnabled(false)`) pour refuser v5 et revenir à v4 |
| `PQ_HYBRID_READERS` | web, extension, cli = `true` ; ios, android = `false` | passe à `true` après une mesure sur appareil réel |

L'interrupteur de lecture est le seul mécanisme qui permet de retirer v5 à une
flotte **sans publier de nouveau build** : il est livré avant que le premier
payload v5 existe. Le refus se fait en un point unique, `openKeyEnvelope`
(`packages/core/src/pq/unlock.ts`), avant toute dérivation de clé ou
décapsulation ML-KEM, avec le message explicite
`Hybrid payload reads are disabled by the kill switch (VK_PQ_HYBRID_READ=0)`.
Les payloads v1/v2 restent lisibles quand l'interrupteur est armé.

Preuves : `packages/core/src/pq/readKillSwitch.test.ts` (13 cas) et un test par
client (`apps/extension/tests/background/pq-read-kill-switch.test.ts`,
`apps/web/src/lib/vault-web/__tests__/pqReadKillSwitch.test.ts`,
`packages/cli/src/pqReadKillSwitch.test.ts`,
`apps/ios/src/__tests__/pqReadKillSwitch.test.ts`,
`apps/android/src/storage/pqReadKillSwitch.test.ts`).
