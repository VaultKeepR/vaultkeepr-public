# Vault Keeper — App iOS

App React Native (Expo) pour iOS. Coffre-fort chiffré (Argon2 + XChaCha20) avec stockage local.

## Fonctions

- **Déverrouillage** : mot de passe maître, création de coffre si aucun n’existe
- **Liste** : onglets Identifiants, Cartes, Notes, Identités
- **Détail** : affichage + copier (site, identifiant, mot de passe, TOTP)
- **Ajout / édition** : entrées identifiants (site, identifiant, mot de passe, TOTP, notes) avec générateur de mot de passe
- **Stockage** : vault chiffré dans AsyncStorage (local)
- **Sync IPFS** : écran **Sync** (bouton dans la liste)
  - **Charger / synchroniser** : le coffre chiffré est récupéré au dernier pointeur connu (`/api/vault-cid`, ou nom IPNS en mode nœud perso), déchiffré avec le mot de passe maître (saisi ou déverrouillé par biométrie) après signature d’un message d’identité dérivé de la clé secrète de compte, puis fusionné avec le coffre local
  - **Sauvegarder** : chiffrement avec le mot de passe maître (ou la clé de session), envoi chiffré, puis publication d’un pointeur signé sur le CID (fenêtre de 5 minutes) ; en mode nœud perso, envoi sur votre nœud et publication du nom IPNS
  - **Codes de jonction** : « Ajouter un appareil » génère un code à 20 caractères, valable 10 minutes et à usage unique, qui scelle la clé de compte ; le nouvel appareil le saisit à l’écran de chargement depuis le cloud et adopte la clé selon la règle du compte. Le serveur ne voit ni le code ni la clé.
  - **Nœud IPFS perso (self-hosting)** : Réglages → Avancé, coller le contenu de `vaultkeepr-node.json` (`rpcUrl`, `token`, `gatewayUrl`) ou saisir l’URL RPC et le token ; vos lectures passent d’abord par votre passerelle, les passerelles publiques servent de repli. Gratuit, hors Premium ; « Revenir au cloud managé » désactive le mode.
- **Appairage QR** : `vk-pair://` et `vk-pair-send://` (ECDH P-256 éphémère + XChaCha20-Poly1305) ; les URI WalletConnect `wc:` sont refusés : l’app ne parle plus à WalletConnect.

## Dépendances

- `@vaultkeepr/core` (workspace) : vault, chiffrement, TOTP, cartes
- `@react-native-async-storage/async-storage` : persistance
- `expo-clipboard` : copier dans le presse-papiers
- `react-native-get-random-values` : polyfill crypto pour le core

## Lancer en dev

```bash
cd apps/ios
npm start
```

Puis scanner le QR code avec **Expo Go** sur iPhone, ou appuyer sur `i` pour le simulateur iOS (Mac + Xcode).

### Credentials / AutoFill en dev

En mode **Debug** (Metro, temps réel), l’**App Group** partagée entre l’app et l’extension AutoFill peut ne pas être correctement activée par le profil de provisioning, donc les identifiants ne sont parfois pas transférés vers l’extension.

- **Pour tester les credentials et l’AutoFill** : lance l’app en **Release** locale (sans archive) :
  ```bash
  npm run ios:release          # simulateur
  npm run ios:release:device   # appareil connecté
  ```
  Le bundle JS est généré à la volée ; pas de Metro, mais l’app se comporte comme en production (App Group, extension, etc.).

- **Vérifications si ça ne marche pas en Debug** : dans Xcode, pour les cibles **VaultKeeper** et **VaultKeeperCredentialProvider**, vérifier **Signing & Capabilities** → **App Groups** (`group.com.vaultkeeper.app`) et que la même **Team** est utilisée pour les deux.

## Build en local (sans EAS)

Prérequis : **Mac**, **Xcode** et **CocoaPods** (`sudo gem install cocoapods` ou via Homebrew).

### Générer le projet natif iOS

```bash
cd apps/ios
npm run prebuild
```

Cela crée le dossier `ios/` (Xcode project + Pods). Tu peux l’ignorer dans `.gitignore` si tu préfères le régénérer à chaque fois.

### Lancer sur simulateur ou appareil

```bash
npm run build:ios
```

Ou uniquement sur un appareil physique connecté :

```bash
npm run build:ios:device
```

(Choisis l’appareil dans la liste si demandé.)

### Créer un .ipa et l’envoyer avec Transporter (TestFlight)

1. **Générer le projet natif** (si pas déjà fait) :
   ```bash
   cd apps/ios
   npm run prebuild
   ```

2. **Ouvrir dans Xcode** (depuis `apps/ios`) :
   ```bash
   open ios/
   ```
   Puis double-cliquer sur le fichier **`.xcworkspace`** (ex. `vaultkeeper.xcworkspace`).

3. En haut à gauche : sélectionner la cible **Any iOS Device** (pas un simulateur).

4. **Product → Archive**. Attendre la fin du build.

5. La fenêtre **Organizer** s’ouvre. Sélectionner l’archive fraîchement créée → **Distribute App**.

6. Choisir **App Store Connect** → **Next** → **Export** (pas Upload) → **Next** → laisser les options par défaut → **Export** et enregistrer le **.ipa** sur le disque.

7. Ouvrir **Transporter** (app Apple, [Mac App Store](https://apps.apple.com/app/transporter/id1450874784)) → glisser le fichier **.ipa** dans la fenêtre → **Deliver**. Une fois l’envoi terminé, la build apparaît dans [App Store Connect](https://appstoreconnect.apple.com) → Ton app → **TestFlight** après traitement (10–30 min).

**Alternative** : à l’étape 6, tu peux choisir **Upload** au lieu d’Export : Xcode envoie directement vers App Store Connect (sans passer par Transporter).

### Build IPA en ligne de commande (terminal)

Pour générer l’**.ipa** directement en terminal (sans ouvrir Xcode) :

```bash
cd apps/ios
npm run ipa
```

Le script :
1. Lance `expo prebuild` si le dossier `ios/` n’existe pas
2. Détecte le workspace et le scheme
3. Lance `xcodebuild archive` puis `xcodebuild -exportArchive`
4. Écrit l’IPA dans `apps/ios/build/ipa/`

Ensuite, ouvre **Transporter** et dépose le fichier **.ipa** pour l’envoyer vers App Store Connect.

Prérequis : Xcode en ligne de commande (`xcode-select --install` si besoin), et **signing** configuré (équipe Apple dans Xcode ou variable d’environnement). Si l’export échoue pour la signature, ouvre une fois le projet dans Xcode, va dans **Signing & Capabilities**, sélectionne ton **Team**, puis relance `npm run ipa`.

## TestFlight (distribution beta)

Prérequis : **compte Apple Developer** (99 €/an) et **compte Expo** (gratuit).

### 1. Installer EAS CLI

```bash
npm install -g eas-cli
```

### 2. Se connecter à Expo

```bash
eas login
```

(Créer un compte sur [expo.dev](https://expo.dev) si besoin.)

### 3. Configurer le projet

```bash
cd apps/ios
eas build:configure
```

Choisir **iOS** et laisser générer la config si demandé. Le `bundleIdentifier` est déjà dans `app.json` (`com.vaultkeeper.app` — à modifier si tu utilises un autre domaine).

### 4. Build iOS pour production

```bash
eas build --platform ios --profile production
```

Le build tourne sur les serveurs Expo. À la fin, tu obtiens un lien vers un **.ipa**.

### 5. Soumettre sur TestFlight

**Option A — Soumission manuelle (App Store Connect)**  
- Télécharger le .ipa depuis le lien fourni par EAS.  
- Dans [App Store Connect](https://appstoreconnect.apple.com) : **Créer une app** (si pas déjà fait), renseigner nom, bundle ID `com.vaultkeeper.app`, etc.  
- Avec **Transporter** (Mac App Store) ou **Xcode → Window → Organizer** : envoyer le .ipa.  
- Dans App Store Connect → TestFlight : la build apparaît après traitement (10–30 min). Ajouter des testeurs internes/externes.

**Option B — Soumission automatique avec EAS Submit**

Après un premier envoi manuel (pour lier l’app à App Store Connect), tu peux remplir `eas.json` (section `submit.production.ios`) avec :

- `appleId` : ton Apple ID  
- `ascAppId` : ID de l’app dans App Store Connect (ex. 1234567890)  
- `appleTeamId` : ID d’équipe (Developer Account → Membership)

Puis :

```bash
eas submit --platform ios --profile production
```

Ou enchaîner build + envoi :

```bash
eas build --platform ios --profile production --auto-submit
```

### 6. Inviter des testeurs

Dans App Store Connect → Ton app → **TestFlight** : ajouter des testeurs internes (même équipe) ou externes (jusqu’à 10 000, première build externe nécessite une courte revue Apple).

## Sync IPFS

- **Cloud managé (défaut)** : le coffre chiffré part vers `/api/ipfs/upload` avec une preuve du propriétaire signée au moment de la requête (identité dérivée de la clé secrète), puis le pointeur `/api/vault-cid` est publié signé sur le CID. Aucune clé Pinata ni projet WalletConnect à configurer : l’app ne parle plus à WalletConnect et refuse les URI `wc:` au scan.
- **Nœud IPFS perso** : Réglages → Avancé. Coller le contenu de `vaultkeepr-node.json` (`rpcUrl`, `token`, `gatewayUrl`) ou saisir l’URL RPC et le bearer token ; « Tester la connexion » vérifie la joignabilité avant d’enregistrer. En mode perso, le pointeur devient le nom IPNS publié par votre nœud et `/api/vault-cid` n’est plus écrit. « Revenir au cloud managé » efface la configuration.
- **Codes de jonction** : `POST /api/key-join` ne transporte qu’un blob scellé sous le code (Argon2id calculé dans la WebView, jamais sur le thread UI) ; le blob expire en 10 minutes et ne se lit qu’une fois. Ni le code, ni la clé, ni le blob ne sont journalisés.
