#!/bin/bash
# Build a local Apple Silicon application and a read-only installation image.
set -euo pipefail
cd "$(dirname "$0")/.."
node build.mjs
node tests/offline.cjs
mkdir -p build/mac/cache dist
stage=$(mktemp -d "$PWD/build/mac/package.XXXXXXXX")
app="$stage/image/雨窗.app"
contents="$app/Contents"
dmg="$PWD/dist/雨窗-1.0.0.dmg"
mkdir -p "$contents"/{MacOS,Resources} "$stage/RainWindow.iconset"
cp macos/Info.plist "$contents/"
plutil -lint "$contents/Info.plist"
cp 雨窗.html "$contents/Resources/index.html"
cp LICENSE NOTICE.md licenses/three-globe.txt "$contents/Resources/"
flags=(-swift-version 6 -target arm64-apple-macos14.0 -module-cache-path build/mac/cache)
swift -module-cache-path build/mac/cache macos/Icon.swift "$stage/RainWindow.iconset"
iconutil -c icns "$stage/RainWindow.iconset" -o "$contents/Resources/RainWindow.icns"
swiftc "${flags[@]}" -D VERIFY macos/main.swift macos/Verify.swift -o "$contents/MacOS/RainWindow"
"$contents/MacOS/RainWindow"
swiftc "${flags[@]}" -O macos/main.swift -o "$contents/MacOS/RainWindow"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --deep "$app"
ln -s /Applications "$stage/image/Applications"
hdiutil create -format UDZO -fs HFS+ -volname "雨窗" -srcfolder "$stage/image" "$stage/RainWindow.dmg"
hdiutil verify "$stage/RainWindow.dmg"
cp "$stage/RainWindow.dmg" "$dmg"
shasum -a 256 "$dmg"
