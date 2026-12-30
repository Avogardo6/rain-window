#!/bin/bash
# Generate an independent release identity only once. Refuse to overwrite it.
set -euo pipefail
: "${JAVA_HOME:?Set JAVA_HOME to JDK 17}"
: "${RAIN_KEYS:?Choose a new private directory outside the checkout}"
umask 077
repo=$(cd "$(dirname "$0")/.." && pwd -P)
mkdir -p "$(dirname "$RAIN_KEYS")"
parent=$(cd "$(dirname "$RAIN_KEYS")" && pwd -P)
case "$parent/" in
  "$repo/"*) echo 'Choose a directory outside the repository.' >&2; exit 1;;
esac
mkdir "$RAIN_KEYS"
openssl rand -hex 32 > "$RAIN_KEYS/signing.pass"
"$JAVA_HOME/bin/keytool" -genkeypair -keystore "$RAIN_KEYS/rain-window.p12" \
  -storetype PKCS12 -alias rainwindow -keyalg RSA -keysize 3072 -validity 10000 \
  -dname "CN=Rain Window" -storepass:file "$RAIN_KEYS/signing.pass" \
  -keypass:file "$RAIN_KEYS/signing.pass"
