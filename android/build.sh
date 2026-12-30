#!/bin/bash
# Release-only build. No signing material belongs in the checkout.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK}"
: "${JAVA_HOME:?Set JAVA_HOME to JDK 17}"
: "${RAIN_KEYS:?Set RAIN_KEYS to a private directory outside the repository}"
export PATH="$JAVA_HOME/bin:$PATH"
tools="$ANDROID_HOME/build-tools/36.0.0"
platform="$ANDROID_HOME/platforms/android-36/android.jar"
work="$PWD/build/android"
output="$PWD/dist/雨窗-1.0.0.apk"
mkdir -p "$work" dist
stage=$(mktemp -d "$work/compile.XXXXXXXX")
mkdir -p "$stage"/{assets,classes,dex}
node build.mjs
node tests/offline.cjs
cp 雨窗.html "$stage/assets/index.html"
"$tools/aapt2" compile --dir android/res -o "$stage/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest android/AndroidManifest.xml \
  -A "$stage/assets" -o "$stage/base.apk" "$stage/resources.zip"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform:$tools/core-lambda-stubs.jar" \
  -d "$stage/classes" android/src/io/github/avogardo6/rainwindow/MainActivity.java
jar cf "$stage/code.jar" -C "$stage/classes" .
"$tools/d8" --release --min-api 26 --lib "$platform" --output "$stage/dex" "$stage/code.jar"
(cd "$stage/dex" && zip -q ../base.apk classes.dex)
"$tools/zipalign" -f 4 "$stage/base.apk" "$stage/aligned.apk"
"$tools/apksigner" sign --ks "$RAIN_KEYS/rain-window.p12" --ks-key-alias rainwindow \
  --ks-pass "file:$RAIN_KEYS/signing.pass" \
  --v4-signing-enabled false --out "$stage/release.apk" "$stage/aligned.apk"
apk="$stage/release.apk"
"$tools/zipalign" -c 4 "$apk"
"$tools/apksigner" verify --verbose --print-certs "$apk"
"$tools/aapt2" dump badging "$apk" > "$stage/badging.txt"
grep -E '^(package|minSdkVersion|targetSdkVersion|launchable-activity):' "$stage/badging.txt"
grep -q "^launchable-activity: name='io.github.avogardo6.rainwindow.MainActivity'" "$stage/badging.txt"
if grep -Eq '^uses-permission|^application-debuggable' "$stage/badging.txt"; then exit 1; fi
unzip -p "$apk" assets/index.html | cmp - 雨窗.html
cp "$apk" "$output"
shasum -a 256 "$output"
