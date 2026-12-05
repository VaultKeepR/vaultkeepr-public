# Débogage des crashs iOS

## Logs JS (Metro)

Les `console.log` avec préfixe `[boot]`, `[App]`, `[wc]` permettent de localiser où le JS s'arrête.

## Crash natif (sans logs)

Si l'app crash sans erreur dans Metro, c'est probablement un crash natif (Swift/ObjC).

**Pour capturer le crash :**

1. Ouvrir le projet dans Xcode :
   ```bash
   cd apps/ios && open ios/vaultkeeper.xcworkspace
   ```
   (ou `.xcodeproj` si pas de workspace)

2. Sélectionner ton iPhone comme destination

3. Menu **Product > Run** (ou Cmd+R)

4. L'app se lance depuis Xcode. En cas de crash, la console Xcode affiche la stack trace native.

## Interpréter les logs

- `[boot] 1` à `[boot] 6` : démarrage
- `[App] mount` : App monté
- `[AppContent] render` : rendu (peut apparaître plusieurs fois)
- `[wc] loading compat` : chargement WalletConnect (uniquement à l'ouverture de Paramètres)
- `[wc] SignClient.init` : init SignClient

Si les logs s'arrêtent à un endroit précis, le crash survient juste après.
