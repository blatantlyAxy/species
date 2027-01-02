#!/usr/bin/env bash
# Builds the iPhone Xcode project zip of a copy of the game for Akshay's own iPhone (free Apple ID, Personal Team).
# Usage: scripts/ios-test-zip.sh <stage: test|dev> <out-dir>
# Run from a checkout of the branch to build (test for the test copy). The zip holds ios/ and the three Capacitor
# plugins it needs, with Package.swift pointing at them by a path inside the zip.
# 2.10.7: a zip once shipped with Package.swift pointing at the build machine's own node_modules (a symlinked
# node_modules resolved to its real path), and Xcode said "Missing package product 'CapApp-SPM'". The paths are now
# rewritten and checked before zipping.
set -euo pipefail
STAGE="${1:?stage}"; OUT="${2:?out dir}"
VER=$(node -p "require('./package.json').version")
SPECIES_STAGE="$STAGE" npm run build:app
npx cap sync ios
NAME="mayfly-ios-$VER"; WORK=$(mktemp -d); DEST="$WORK/$NAME"
mkdir -p "$DEST/node_modules/@capacitor"
cp -R ios "$DEST/"
for p in app haptics preferences; do cp -RL "node_modules/@capacitor/$p" "$DEST/node_modules/@capacitor/"; done
PBX="$DEST/ios/App/App.xcodeproj/project.pbxproj"
sed -i.bak 's/PRODUCT_BUNDLE_IDENTIFIER = dev.startswithakshay.species;/PRODUCT_BUNDLE_IDENTIFIER = dev.startswithakshay.species.personal;/' "$PBX" && rm "$PBX.bak"
PKG="$DEST/ios/App/CapApp-SPM/Package.swift"
sed -i.bak -E 's#path: "[^"]*node_modules/@capacitor/([a-z-]+)"#path: "../../../node_modules/@capacitor/\1"#' "$PKG" && rm "$PKG.bak"
# nothing in the zip may point outside it
if grep -rnE "/home/|/Users/|(\.\./){4}" --include=*.swift --include=*.pbxproj --include=*.xcconfig --include=*.json "$DEST/ios"; then
  echo "ios-test-zip: a path points outside the zip (above); not zipping" >&2; exit 1
fi
for p in app haptics preferences; do grep -q "path: \"../../../node_modules/@capacitor/$p\"" "$PKG" || { echo "ios-test-zip: $p path wrong in Package.swift" >&2; exit 1; }; done
UP=$(echo "$STAGE" | tr a-z A-Z)
[ -f scripts/ios-install.txt ] && sed -e "s/{VERSION}/$VER/g" -e "s/test copy/$STAGE copy/g" -e "s/the TEST label/the $UP label/g" -e "s/count as test/count as $STAGE/g" scripts/ios-install.txt > "$DEST/HOW-TO-INSTALL.txt"
mkdir -p "$OUT"; (cd "$WORK" && zip -qr "$OUT/mayfly-ios-$STAGE-$VER.zip" "$NAME")
echo "wrote $OUT/mayfly-ios-$STAGE-$VER.zip"
