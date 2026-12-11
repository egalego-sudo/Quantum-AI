#!/usr/bin/env bash
# Independent production-signing step for QUANTUM AI.
# Signs an unsigned release APK, verifies it and checks certificate continuity.
# It never prints a password and never creates a production keystore.
#
#   ./tools/sign-release.sh --apk app-release-unsigned.apk \
#     --keystore /secure/upload.jks --alias quantum [--previous prev.apk] [--out signed.apk]
#
#   ./tools/sign-release.sh --self-test
#
# Passwords come from ASTRA_KEYSTORE_PASSWORD and ASTRA_KEY_PASSWORD.
# Exit 0: signed and verified. Exit 3: missing input. Exit 1: a check failed.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APK=""; KEYSTORE=""; ALIAS=""; PREVIOUS=""; OUT=""; SELF_TEST=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --apk) APK="${2:-}"; shift 2 ;;
    --keystore) KEYSTORE="${2:-}"; shift 2 ;;
    --alias) ALIAS="${2:-}"; shift 2 ;;
    --previous) PREVIOUS="${2:-}"; shift 2 ;;
    --out) OUT="${2:-}"; shift 2 ;;
    --self-test) SELF_TEST=1; shift ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
APKSIGNER="$(find "${SDK:-/nonexistent}/build-tools" -type f -name apksigner 2>/dev/null | sort -V | tail -n 1 || true)"
AAPT="$(find "${SDK:-/nonexistent}/build-tools" -type f -name aapt 2>/dev/null | sort -V | tail -n 1 || true)"
KEYTOOL="$(command -v keytool || true)"
FAILED=0
pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAILED=$((FAILED + 1)); }

if [[ "$SELF_TEST" -eq 1 ]]; then
  [[ -n "$APKSIGNER" && -n "$KEYTOOL" ]] || { echo "SKIP  apksigner or keytool is missing."; exit 3; }
  APK="${APK:-$ROOT/app/build/outputs/apk/release/app-release-unsigned.apk}"
  [[ -s "$APK" ]] || { echo "SKIP  unsigned release APK is missing: $APK"; exit 3; }
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
  "${KEYTOOL}" -genkeypair -noprompt -keystore "$TMP/good.jks" -storetype JKS -alias good \
    -keyalg RSA -keysize 2048 -validity 2 -storepass selfpass -keypass selfpass \
    -dname "CN=QUANTUM AI self-test, O=QUANTUM AI, C=IN" >/dev/null 2>&1
  "${KEYTOOL}" -genkeypair -noprompt -keystore "$TMP/debug.jks" -storetype JKS -alias debug \
    -keyalg RSA -keysize 2048 -validity 2 -storepass selfpass -keypass selfpass \
    -dname "CN=Android Debug, O=Android, C=US" >/dev/null 2>&1
  good_status=0
  ASTRA_KEYSTORE_PASSWORD=selfpass ASTRA_KEY_PASSWORD=selfpass \
    "$0" --apk "$APK" --keystore "$TMP/good.jks" --alias good --out "$TMP/signed.apk" >"$TMP/good.out" 2>&1 || good_status=$?
  if [[ "$good_status" -eq 0 ]] && "$APKSIGNER" verify "$TMP/signed.apk" >/dev/null 2>&1; then
    pass "a non-debug key signs and the result verifies"
  else
    fail "the self-test signing step failed"
  fi
  debug_status=0
  ASTRA_KEYSTORE_PASSWORD=selfpass ASTRA_KEY_PASSWORD=selfpass \
    "$0" --apk "$APK" --keystore "$TMP/debug.jks" --alias debug --out "$TMP/debug.apk" >"$TMP/debug.out" 2>&1 || debug_status=$?
  if [[ "$debug_status" -eq 1 ]] && grep -q "debug" "$TMP/debug.out"; then
    pass "the Android debug certificate is refused"
  else
    fail "the debug certificate was not refused"
  fi
  grep -q "selfpass" "$TMP/good.out" && fail "a password appeared in the output" || pass "no password appears in the output"
  echo "-----"
  [[ "$FAILED" -eq 0 ]] && { echo "PASS  Signing tool self-test complete."; exit 0; }
  echo "FAIL  Signing tool self-test failed." >&2; exit 1
fi

[[ -s "$APK" ]] || { echo "BLOCKED  unsigned APK not found: ${APK:-<none>}"; exit 3; }
[[ -s "$KEYSTORE" ]] || { echo "BLOCKED  keystore not found: ${KEYSTORE:-<none>}. A production keystore is required."; exit 3; }
[[ -n "$ALIAS" ]] || { echo "BLOCKED  --alias is required."; exit 3; }
[[ -n "${ASTRA_KEYSTORE_PASSWORD:-}" && -n "${ASTRA_KEY_PASSWORD:-}" ]] || {
  echo "BLOCKED  ASTRA_KEYSTORE_PASSWORD and ASTRA_KEY_PASSWORD are required in the environment."; exit 3; }
[[ -n "$APKSIGNER" && -n "$AAPT" ]] || { echo "BLOCKED  apksigner or aapt not found under ANDROID_HOME."; exit 3; }
OUT="${OUT:-${APK%.apk}-release-signed.apk}"

OWNER="$("$KEYTOOL" -list -v -keystore "$KEYSTORE" -alias "$ALIAS" -storepass "$ASTRA_KEYSTORE_PASSWORD" 2>/dev/null | sed -n 's/^Owner: //p' | head -n 1 || true)"
if [[ -z "$OWNER" ]]; then fail "the keystore or alias could not be opened"; fi
if [[ "$OWNER" == *"CN=Android Debug"* ]]; then fail "the certificate is the Android debug key"; fi

if [[ "$FAILED" -eq 0 ]]; then
  "$APKSIGNER" sign --ks "$KEYSTORE" --ks-key-alias "$ALIAS" \
    --ks-pass "env:ASTRA_KEYSTORE_PASSWORD" --key-pass "env:ASTRA_KEY_PASSWORD" \
    --min-sdk-version 24 --out "$OUT" "$APK" >/dev/null
  if "$APKSIGNER" verify "$OUT" >/dev/null 2>&1; then pass "signed APK verifies"; else fail "signed APK does not verify"; fi
  FINGERPRINT="$("$APKSIGNER" verify --print-certs "$OUT" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p' | head -n 1 | tr 'A-F' 'a-f')"
  [[ -n "$FINGERPRINT" ]] && pass "signer certificate SHA-256: $FINGERPRINT" || fail "no signer fingerprint"
  PACKAGE="$("$AAPT" dump badging "$OUT" | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -n 1)"
  [[ "$PACKAGE" == "com.bittupandit.astraquantumai" ]] && pass "package ID is unchanged" || fail "unexpected package ID: $PACKAGE"
  VERSION="$("$AAPT" dump badging "$OUT" | sed -n "s/.*versionCode='\([^']*\)'.*/\1/p" | head -n 1)"
  pass "versionCode $VERSION"
  if [[ -n "$PREVIOUS" ]]; then
    if bash "$ROOT/scripts/verify-signing-continuity.sh" "$OUT" "$PREVIOUS"; then
      pass "continuity with the previous release holds"
    else
      fail "certificate continuity with the previous release failed"
    fi
  else
    echo "INFO  no previous APK given; continuity is not checked."
  fi
  echo "INFO  APK SHA-256: $(sha256sum "$OUT" | awk '{print $1}')"
fi

echo "-----"
if [[ "$FAILED" -ne 0 ]]; then echo "Release signing failed: $FAILED problem(s)." >&2; exit 1; fi
echo "PASS  Release APK is signed and verified. Install/update testing is still required."
