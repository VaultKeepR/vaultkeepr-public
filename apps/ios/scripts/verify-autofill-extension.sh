

set -e
cd "$(dirname "$0")/.."
DERIVED="$HOME/Library/Developer/Xcode/DerivedData"
PROJECT="VaultKeepR"

echo "=== Vérification extension AutoFill ==="


APP=$(find "$DERIVED" -name "VaultKeepR.app" -path "*Release-iphoneos*" 2>/dev/null | head -1)
if [ -z "$APP" ]; then
  APP=$(find "$DERIVED" -name "VaultKeepR.app" 2>/dev/null | head -1)
fi

if [ -z "$APP" ]; then
  echo "Aucun VaultKeepR.app trouvé dans DerivedData."
  echo "Lance un build Release d'abord: npx expo run:ios --configuration Release --device"
  exit 1
fi

echo "App trouvée: $APP"
echo ""


EXT="$APP/PlugIns/VaultKeeperCredentialProvider.appex"
if [ -d "$EXT" ]; then
  echo "OK Extension présente: PlugIns/VaultKeeperCredentialProvider.appex"
else
  echo "ERREUR Extension absente!"
  ls -la "$APP/PlugIns/" 2>/dev/null || echo "Dossier PlugIns vide ou absent"
  exit 1
fi


PLIST="$EXT/Info.plist"
if [ -f "$PLIST" ]; then
  echo "OK Info.plist présent"
  echo ""
  echo "--- NSExtension ---"
  /usr/libexec/PlistBuddy -c "Print :NSExtension" "$PLIST" 2>/dev/null || echo "(erreur lecture)"
  echo ""
  echo "--- NSExtensionAttributes ---"
  /usr/libexec/PlistBuddy -c "Print :NSExtension:NSExtensionAttributes" "$PLIST" 2>/dev/null || echo "(absent ou erreur)"
else
  echo "ERREUR Info.plist absent dans l'extension"
  exit 1
fi

echo ""
echo "=== Vérification terminée ==="
