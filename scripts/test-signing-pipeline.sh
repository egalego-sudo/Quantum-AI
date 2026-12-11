#!/usr/bin/env bash
# Proves the signing scripts work, using throwaway keys in a temp directory.
# No production keystore is read or written.
#   ./scripts/test-signing-pipeline.sh [unsigned-release.apk]
set -Eeuo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APK="${1:-$ROOT/app/build/outputs/apk/release/app-release-unsigned.apk}"
ANDROID_SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
APKSIGNER="$(find "$ANDROID_SDK_ROOT/build-tools" -type f -name apksigner | sort -V | tail -n 1)"
KEYTOOL="$(command -v keytool || find "${JAVA_HOME:-/usr/lib/jvm}" -type f -name keytool 2>/dev/null | head -n 1)"
PASS="android"

[[ -s "$APK" ]] || { echo "SKIP signing pipeline test: $APK is missing. Build it first."; exit 0; }
[[ -x "$APKSIGNER" && -n "$KEYTOOL" ]] || { echo "SKIP signing pipeline test: apksigner or keytool is missing."; exit 2; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAILED=0

check() {
  local name="$1" expected="$2" actual="$3"
  if [[ "$expected" == "$actual" ]]; then echo "PASS  $name"; else echo "FAIL  $name (expected $expected, got $actual)"; FAILED=$((FAILED + 1)); fi
}

status_of() {
  local rc=0
  "$@" >/dev/null 2>&1 || rc=$?
  echo "$rc"
}

make_key() {
  local name="$1"
  "$KEYTOOL" -genkeypair -noprompt -keystore "$TMP/$name.jks" -storetype JKS \
    -alias "$name" -keyalg RSA -keysize 2048 -validity 365 \
    -storepass "$PASS" -keypass "$PASS" \
    -dname "CN=QUANTUM AI $name, O=QUANTUM AI, C=IN" >/dev/null 2>&1
  "$KEYTOOL" -exportcert -rfc -keystore "$TMP/$name.jks" -alias "$name" -storepass "$PASS" > "$TMP/$name.pem"
  "$APKSIGNER" sign --ks "$TMP/$name.jks" --ks-pass "pass:$PASS" --key-pass "pass:$PASS" \
    --min-sdk-version 26 --out "$TMP/$name.apk" "$APK" >/dev/null
}

make_key alpha
make_key beta

check "correct certificate and package pass" 0 \
  "$(status_of "$ROOT/scripts/verify-apk-signature.sh" "$TMP/alpha.apk" "$TMP/alpha.pem" com.bittupandit.astraquantumai)"
check "a different signer is rejected" 1 \
  "$(status_of "$ROOT/scripts/verify-apk-signature.sh" "$TMP/beta.apk" "$TMP/alpha.pem" com.bittupandit.astraquantumai)"
check "an unsigned APK is rejected" 1 \
  "$(status_of "$ROOT/scripts/verify-apk-signature.sh" "$APK" "$TMP/alpha.pem" com.bittupandit.astraquantumai)"
check "a wrong package ID is rejected" 1 \
  "$(status_of "$ROOT/scripts/verify-apk-signature.sh" "$TMP/alpha.apk" "$TMP/alpha.pem" com.example.otherapp)"
check "the same certificate keeps continuity" 0 \
  "$(status_of "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk" "$TMP/alpha.apk")"
check "a certificate change breaks continuity" 1 \
  "$(status_of "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk" "$TMP/beta.apk")"
check "an unsigned baseline is skipped" 0 \
  "$(status_of "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk" "$APK")"

echo "-----"
if [[ "$FAILED" -ne 0 ]]; then echo "Signing pipeline test failed: $FAILED case(s)." >&2; exit 1; fi
echo "PASS Signing pipeline: 7 cases verified with throwaway keys."
