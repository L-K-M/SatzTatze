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
for bundle in "$app" "$app/PlugIns/Share.appex"; do
  codesign -dv --verbose=4 "$bundle" 2>&1 | grep -x 'TeamIdentifier=RY935S6RFA'
  codesign -d --entitlements :- "$bundle" 2>/dev/null | python3 -c 'import plistlib,sys; data=plistlib.loads(sys.stdin.buffer.read()); sys.exit(0 if "group.ch.lkmc.satztatze" in data["com.apple.security.application-groups"] else 1)'
done
printf 'Verified %s\n' "$app"
