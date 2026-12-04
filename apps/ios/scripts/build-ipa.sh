
set -e
cd "$(dirname "$0")/.."
ROOT="$PWD"
IOS="$ROOT/ios"
BUILD_DIR="$ROOT/build"
ARCHIVE_PATH="$BUILD_DIR/App.xcarchive"
EXPORT_PATH="$BUILD_DIR/ipa"


NEED_POD_INSTALL=
if [ ! -d "$IOS" ]; then
  echo "→ Prebuild (génération du projet natif iOS)..."
  npx expo prebuild --platform ios --no-install
  NEED_POD_INSTALL=1
fi


PODFILE_PROPS="$IOS/Podfile.properties.json"
if [ -f "$PODFILE_PROPS" ]; then
  if ! grep -q '"ios.buildReactNativeFromSource": "true"' "$PODFILE_PROPS"; then
    node -e "
      const fs = require('fs');
      const p = process.argv[1];
      const j = JSON.parse(fs.readFileSync(p, 'utf8'));
      j['ios.buildReactNativeFromSource'] = 'true';
      fs.writeFileSync(p, JSON.stringify(j, null, 2));
    " "$PODFILE_PROPS"
    echo "→ Podfile.properties.json mis à jour (build React Native depuis les sources)."
    NEED_POD_INSTALL=1
  fi
fi



HERMES_PODSPEC=$(node -e "const r=require.resolve('react-native/package.json'); console.log(r.replace('/package.json','')+'/sdks/hermes-engine/hermes-engine.podspec')")
if [ -f "$HERMES_PODSPEC" ] && ! grep -q "force_encoding('UTF-8')" "$HERMES_PODSPEC"; then
  sed -i '' 's/__dir__]).strip$/__dir__]).strip.force_encoding('\''UTF-8'\'')/' "$HERMES_PODSPEC"
  echo "→ Correctif encodage UTF-8 appliqué à hermes-engine.podspec"
  NEED_POD_INSTALL=1
fi
WORKSPACE_COUNT=$(find "$IOS" -maxdepth 1 -name "*.xcworkspace" ! -name "Pods*" 2>/dev/null | wc -l)
if [ -n "$NEED_POD_INSTALL" ] || [ "$WORKSPACE_COUNT" -eq 0 ]; then
  echo "→ Installation des pods..."
  (cd "$IOS" && export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 && pod install --repo-update)
fi


WORKSPACE=$(find "$IOS" -maxdepth 1 -name "*.xcworkspace" ! -name "Pods*" -print -quit)
if [ -z "$WORKSPACE" ]; then
  echo "Erreur: aucun .xcworkspace trouvé dans $IOS"
  exit 1
fi
WORKSPACE_NAME=$(basename "$WORKSPACE" .xcworkspace)
echo "→ Workspace: $WORKSPACE_NAME"


SCHEME="${SCHEME:-$WORKSPACE_NAME}"
echo "→ Scheme: $SCHEME"


if [ -z "$DEVELOPMENT_TEAM" ]; then
  echo "Erreur: définir l’équipe de signature (Development Team ID)."
  echo "  Exemple: DEVELOPMENT_TEAM=6GAF4G43F8 npm run ipa"
  echo "  (ID trouvable dans Apple Developer → Membership)"
  exit 1
fi
export DEVELOPMENT_TEAM
echo "→ Équipe de signature: $DEVELOPMENT_TEAM"


mkdir -p "$BUILD_DIR"

DERIVED_DATA="$BUILD_DIR/DerivedData"
mkdir -p "$DERIVED_DATA"
echo "→ Archive (xcodebuild)..."
xcodebuild -workspace "$WORKSPACE" \
  -scheme "$SCHEME" \
  -configuration Release \
  -archivePath "$ARCHIVE_PATH" \
  -destination "generic/platform=iOS" \
  -derivedDataPath "$DERIVED_DATA" \
  -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$DEVELOPMENT_TEAM" \
  DEBUG_INFORMATION_FORMAT=dwarf-with-dsym \
  DEPLOYMENT_POSTPROCESSING=YES \
  STRIP_INSTALLED_PRODUCT=YES \
  STRIP_STYLE=all \
  COPY_PHASE_STRIP=YES \
  DEAD_CODE_STRIPPING=YES \
  archive



EXPORT_OPTS="$ROOT/scripts/ExportOptions.plist"
if [ ! -f "$EXPORT_OPTS" ]; then
  echo "Erreur: $EXPORT_OPTS manquant"
  exit 1
fi
echo "→ Export IPA..."
rm -rf "$EXPORT_PATH"
xcodebuild -exportArchive \
  -archivePath "$ARCHIVE_PATH" \
  -exportPath "$EXPORT_PATH" \
  -exportOptionsPlist "$EXPORT_OPTS"

IPA=$(find "$EXPORT_PATH" -name "*.ipa" -print -quit)
if [ -n "$IPA" ]; then
  echo ""
  echo "✓ IPA créé : $IPA"
  echo "  Tu peux l’envoyer avec Transporter vers App Store Connect."
else
  echo "Erreur: aucun .ipa trouvé dans $EXPORT_PATH"
  exit 1
fi
