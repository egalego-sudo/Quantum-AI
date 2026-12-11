#!/usr/bin/env bash
# Safe readiness check for a production-signed release.
# It reads the same secret names as the workflow and never prints a password,
# a keystore, or a private key. It never creates a certificate.
#   ./scripts/check-signing-readiness.sh [new.apk] [previous-release.apk]
# Exit 0: credentials are present and usable. Exit 3: a secret is missing.
# A usable keystore is not a continuity PASS unless a previous APK is compared.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NEW_APK="${1:-}"
PREVIOUS_APK="${2:-}"
BLOCKERS=0
pass() { echo "PASS     $1"; }
fail() { echo "FAIL     $1"; BLOCKERS=$((BLOCKERS + 1)); }
blocked() { echo "BLOCKED  $1"; BLOCKERS=$((BLOCKERS + 1)); }

KEYSTORE_B64="${ASTRA_KEYSTORE_BASE64:-}"
STORE_PASS="${ASTRA_KEYSTORE_PASSWORD:-}"
KEY_PASS="${ASTRA_KEY_PASSWORD:-}"

for name in ASTRA_KEYSTORE_BASE64 ASTRA_KEYSTORE_PASSWORD ASTRA_KEY_PASSWORD; do
  if [[ -n "${!name:-}" ]]; then
    pass "$name is set (value not shown)"
  else
    blocked "$name is not set"
  fi
done

if [[ "$BLOCKERS" -ne 0 ]]; then
  echo "-----"
  echo "Production signing is BLOCKED: $BLOCKERS missing secret(s)."
  echo "Add them in GitHub repository Settings > Secrets and variables > Actions."
  echo "Never commit a keystore. Never reuse a temporary test certificate for production."
  exit 3
fi

KEYTOOL="$(command -v keytool || true)"
if [[ -z "$KEYTOOL" && -n "${JAVA_HOME:-}" ]]; then
  KEYTOOL="$(find "$JAVA_HOME" -type f -name keytool 2>/dev/null | head -n 1 || true)"
fi
if [[ -z "$KEYTOOL" ]]; then
  blocked "keytool is not available"
  echo "-----"
  echo "Production signing is BLOCKED: keytool is missing."
  exit 3
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
umask 077
echo "$KEYSTORE_B64" | base64 --decode > "$TMP/keystore.jks"

if "$KEYTOOL" -list -v -keystore "$TMP/keystore.jks" -storepass "$STORE_PASS" > "$TMP/list.txt" 2>"$TMP/list.err"; then
  pass "the keystore password unlocks the keystore"
else
  fail "the keystore password does not unlock this keystore"
  echo "-----"
  echo "Production signing is BLOCKED by an invalid keystore password."
  exit 3
fi

ALIAS="$(sed -n 's/^Alias name: //p' "$TMP/list.txt" | head -n 1)"
FINGERPRINT="$(sed -n 's/^[[:space:]]*SHA256: //p' "$TMP/list.txt" | head -n 1 | tr -d ' ')"
OWNER="$(sed -n 's/^Owner: //p' "$TMP/list.txt" | head -n 1)"
if [[ -n "$ALIAS" ]]; then
  pass "signing alias is $ALIAS"
else
  fail "no signing alias found in the keystore"
fi
if [[ "$OWNER" == *"CN=Android Debug"* ]]; then
  fail "the certificate is the Android debug key; it must never sign a production release"
else
  pass "the certificate is not the Android debug key"
fi
if [[ -n "$FINGERPRINT" ]]; then
  pass "certificate SHA-256 fingerprint: $FINGERPRINT"
else
  fail "certificate SHA-256 fingerprint was not found"
fi

if [[ -n "$KEY_PASS" ]]; then
  pass "ASTRA_KEY_PASSWORD is present (value not shown)"
fi

if [[ -n "$NEW_APK" ]]; then
  if [[ -s "$NEW_APK" ]]; then
    if bash "$ROOT/scripts/verify-signing-continuity.sh" "$NEW_APK" $([[ -n "$PREVIOUS_APK" ]] && printf '%s' "$PREVIOUS_APK"); then
      pass "continuity check passed for $NEW_APK"
    else
      fail "continuity check failed for $NEW_APK"
    fi
  else
    fail "new APK not found: $NEW_APK"
  fi
else
  echo "INFO     no APK given; certificate continuity is not checked."
fi

echo "-----"
if [[ "$BLOCKERS" -ne 0 ]]; then
  echo "Production signing checks failed: $BLOCKERS problem(s)." >&2
  exit 1
fi
echo "PASS  Production signing credentials are usable."
echo "Next: run the Android release workflow with build_signed_apk=true and record the"
echo "APK SHA-256 plus the certificate fingerprint above in the release notes."
