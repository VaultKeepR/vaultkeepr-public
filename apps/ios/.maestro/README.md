# Maestro E2E (VaultKeepR iOS)

Flows Maestro pour l'app iOS (`com.vaultkeeper.app`). L'app Android a ses propres flows dans `apps/android/.maestro/` (mêmes scénarios, package `xyz.vaultkeepr.app`).

## Prérequis

- Maestro CLI (mobile.dev) : `brew install mobile-dev-inc/tap/maestro`
- Simulateur iOS booté (ex. `xcrun simctl boot "iPhone 17 Pro"`)
- App installée sur le simulateur — build Release sans Metro :

```
cd apps/ios/ios
xcodebuild -workspace VaultKeepR.xcworkspace -scheme VaultKeepR \
  -configuration Release -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro' \
  -derivedDataPath build/maestro build
xcrun simctl install booted build/maestro/Build/Products/Release-iphonesimulator/VaultKeepR.app
```

## Lancer

```
npm run e2e                      # depuis apps/ios — tous les flows, séquentiellement
npx maestro test .maestro/flows/01-create-vault.yaml   # un seul flow
MAESTRO_UDID=<udid-simulateur> npm run e2e             # si plusieurs appareils connectés
```

## Flows

- `01-create-vault.yaml` — état vierge : création du coffre via mot de maître, fin sur le modal « Back up your vault » (preuve que la dérivation Argon2id et la navigation ont réussi).
- `02-unlock-vault.yaml` — dépend de 01 (coffre existant) : relance l'app, déverrouille avec le mot de maître, fin sur le même modal.

Attention : `maestro test <répertoire>` lance les flows **en parallèle** (le 02 raterait pendant que le 01 efface l'état) — d'où l'énumération explicite des fichiers dans le script `e2e`. Quand un émulateur Android et un simulateur iOS sont connectés en même temps, Maestro choisit un appareil au hasard — épinglez la cible avec `MAESTRO_UDID`.

## Notes

- Mot de passe de test : `VaultE2e-2026!` (local au simulateur, jamais utilisé ailleurs).
- **Correspondance de texte iOS = exacte** : les cartes `MethodCard` exposent un label d'accessibilité fusionné (ex. « Master password, Encrypted with your password ») ; les sélecteurs du flow utilisent ces labels exacts.
- **Carte master password** : dépliée d'office quand la biométrie n'est pas enrôlée, repliée sinon. Le flow 02 gère les deux états avec une branche `runFlow.when` puis cible le champ via `index: 1` (index 0 = conteneur de la carte).
- **Pas de `hideKeyboard`** : il tapait un lien déplacé par le clavier et naviguait vers l'écran IPFS. La soumission passe par `pressKey: Enter`, qui déclenche `onSubmitEditing` (handleUnlock).
- Le modal de sauvegarde post-création bloque l'écran principal tant que l'export n'est pas fait ; les flows l'utilisent comme assertion finale au lieu de le contourner.
- Textes i18n anglais (locale par défaut de l'app). Maestro `clearState` ne purge pas le trousseau iOS ; si l'état devient suspect : `xcrun simctl erase booted`.
