



set -e
HERMES_VERSION="0.14.1"
TARBALL="/tmp/hermes-ios-${HERMES_VERSION}-hermes-ios-debug.tar.gz"
URL="https://repo1.maven.org/maven2/com/facebook/hermes/hermes-ios/${HERMES_VERSION}/hermes-ios-${HERMES_VERSION}-hermes-ios-debug.tar.gz"

if [ ! -f "$TARBALL" ]; then
  echo "Téléchargement de Hermes ${HERMES_VERSION} vers $TARBALL..."
  curl -L -o "$TARBALL" "$URL"
fi

echo "pod install avec HERMES_ENGINE_TARBALL_PATH=$TARBALL"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
IOS_DIR="$SCRIPT_DIR/../ios"
cd "$IOS_DIR"
export HERMES_ENGINE_TARBALL_PATH="$TARBALL"
pod install --repo-update "$@"
