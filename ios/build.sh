#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
derived="${DERIVED_DATA:-$PWD/artifacts/DerivedData}"
test -f dist/index.html || { echo "Run npm run build first." >&2; exit 1; }
xcodegen generate --spec ios/project.yml
destination=generic/platform=iOS
if [[ -n "${DEVICE:-}" ]]; then destination="platform=iOS,id=$DEVICE"; fi
env -u XCODE_XCCONFIG_FILE xcodebuild \
  -project ios/SatzTatze.xcodeproj -scheme SatzTatze -configuration Debug \
  -destination "$destination" -derivedDataPath "$derived" \
  -allowProvisioningUpdates DEVELOPMENT_TEAM=RY935S6RFA CODE_SIGN_STYLE=Automatic build
app="$derived/Build/Products/Debug-iphoneos/SatzTatze.app"
codesign --verify --deep --strict --verbose=2 "$app"
sig=$(codesign -dv --verbose=4 "$app" 2>&1)
echo "$sig" | grep -E '^(Identifier|TeamIdentifier|Authority)='
grep -qx 'TeamIdentifier=RY935S6RFA' <<< "$sig" || { echo "Unexpected signing team." >&2; exit 1; }
printf 'Verified %s\n' "$app"
