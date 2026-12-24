#!/bin/sh
set -eu
cd "$(dirname "$0")/../mobile"
keys="${PILOT_SIGNING_DIR:-$HOME/.cowork-pilot-signing}"
test -f "$keys/reception.p12" && test -f "$keys/password" || {
  echo "Clé de signature absente dans $keys" >&2
  exit 1
}
EXPO_PUBLIC_API_URL="${EXPO_PUBLIC_API_URL:-https://cowork-pilot.vercel.app}"
export CI=1 NODE_ENV=production EXPO_PUBLIC_API_URL
npx --no-install expo prebuild -p android --no-install
(cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a --max-workers=3)
apk=android/app/build/outputs/apk/release
apksigner sign --ks "$keys/reception.p12" --ks-key-alias reception \
  --ks-pass "file:$keys/password" --v4-signing-enabled false \
  --out "$apk/cowork-pilot.apk" "$apk/app-release.apk"
apksigner verify --print-certs "$apk/cowork-pilot.apk"
cp "$apk/cowork-pilot.apk" ../public/cowork-pilot.apk
