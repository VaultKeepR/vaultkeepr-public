# Maestro E2E (VaultKeepR Android)

Flows Maestro pour l'app Android (`xyz.vaultkeepr.app`). Mêmes scénarios que `apps/ios/.maestro/` (composants lock et textes i18n identiques). Vérifiés sur émulateur (`vk-e2e`, image `android-35 google_apis_playstore arm64-v8a`, APK 1.8.8).

## Prérequis

- Maestro CLI (mobile.dev) : `brew install mobile-dev-inc/tap/maestro`
- Émulateur Android démarré ou appareil branché (visible dans `adb devices`)
- App installée : `npm run android` (débogage), `npm run android:release`, ou APK existant :

```
adb install -r apps/android/vaultkeepr-android-1.8.8.apk
```

## Lancer

```
npm run e2e                      # depuis apps/android — tous les flows, séquentiellement
npx maestro test .maestro/flows/01-create-vault.yaml   # un seul flow
MAESTRO_UDID=emulator-5554 npm run e2e                 # si plusieurs appareils connectés
```

## Flows

- `01-create-vault.yaml` — état vierge : création du coffre via mot de maître, fin sur le modal « Back up your vault ».
- `02-unlock-vault.yaml` — dépend de 01 (coffre existant) : relance l'app, déverrouille, fin sur le même modal.

## Notes

- Sur Android les nœuds Text ne sont pas fusionnés comme sur iOS : le premier `tapOn: "Master password"` touche le titre (déplie la carte), `index: 1` touche le hint du champ.
- Mot de passe de test : `VaultE2e-2026!`.
- Textes i18n anglais (les deux apps utilisent `@vaultkeepr/i18n`).

## Émulateur local (vk-e2e)

L'image système était incomplète sur cette machine ; réinstallation si besoin :

```
export JAVA_HOME=/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home
rm -rf ~/Library/Android/sdk/system-images/<incomplete-dir>   # sinon sdkmanager voit package.xml et ne réinstalle pas
yes | /opt/homebrew/share/android-commandlinetools/cmdline-tools/latest/bin/sdkmanager \
  --sdk_root=$HOME/Library/Android/sdk "system-images;android-35;google_apis_playstore;arm64-v8a"
```

`avdmanager` de ce cmdline-tools rejette le nouveau format de dépôt (« Package path is not valid ») : l'AVD `vk-e2e` est créé manuellement (`~/.android/avd/vk-e2e.avd/config.ini` avec `hw.cpu.arch=arm64` et `image.sysdir.1` pointant l'image). Boot : `emulator -avd vk-e2e -no-snapshot -no-audio -no-boot-anim`.
