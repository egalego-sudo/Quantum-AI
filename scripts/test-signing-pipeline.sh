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
TOTAL=0

check() {
  local name="$1" expected="$2" actual="$3"
  TOTAL=$((TOTAL + 1))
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

# shellcheck source=scripts/apk-cert-format.sh
source "$ROOT/scripts/apk-cert-format.sh"
HEX="$(printf 'ab%.0s' {1..32})"
UPPER_HEX="$(printf '%s' "$HEX" | tr 'a-f' 'A-F')"
check "parses the classic Signer #1 certificate line" "$HEX" \
  "$(printf 'Signer #1 certificate SHA-256 digest: %s\n' "$UPPER_HEX" | apk_signer_cert_sha256)"
check "parses the newer V2 Signer certificate line" "$HEX" \
  "$(printf 'V2 Signer: certificate SHA-256 digest: %s\n' "$UPPER_HEX" | apk_signer_cert_sha256)"
check "ignores an unrelated public-key digest line" "" \
  "$(printf 'V2 Signer: public key SHA-256 digest: %s\n' "$UPPER_HEX" | apk_signer_cert_sha256)"

# A PATH without gh, but with the tools the script needs.
mkdir -p "$TMP/bin-no-gh"
for tool in bash env find sort tail sed head tr mkdir rm java keytool dirname basename uname grep cut; do
  src="$(command -v "$tool" 2>/dev/null || true)"
  [[ -n "$src" ]] && ln -s "$src" "$TMP/bin-no-gh/$tool"
done

# A fake GitHub CLI that covers the release-list and download paths.
mkdir -p "$TMP/bin-gh"
cat > "$TMP/bin-gh/gh" <<'FAKE'
#!/usr/bin/env bash
set -Eeuo pipefail
if [[ "$1" == "release" && "$2" == "list" ]]; then
  if [[ "${FAKE_GH_MODE:-}" == "empty" ]]; then
    echo ""
  else
    echo "astra-build-999"
  fi
  exit 0
fi
if [[ "$1" == "release" && "$2" == "download" ]]; then
  if [[ "${FAKE_GH_MODE:-}" == "download-fail" ]]; then
    echo "download failed" >&2
    exit 1
  fi
  dir=""
  previous=""
  for arg in "$@"; do
    [[ "$previous" == "--dir" ]] && dir="$arg"
    previous="$arg"
  done
  [[ -n "$dir" ]] && mkdir -p "$dir"
  exit 0
fi
exit 0
FAKE
chmod +x "$TMP/bin-gh/gh"

check "correct certificate and package pass" 0 \
  "$(status_of "$ROOT/scripts/verify-apk-signature.sh" "$TMP/alpha.apk" "$TMP/alpha.pem" com.bittupandit.astraquantumai)"
check "a different signer is rejected" 1 \
  "$(status_of "$ROOT/scripts/verify-apk-signature.sh" "$TMP/beta.apk" "$TMP/alpha.pem" com.bittupandit.astraquantumai)"
check "an unsigned APK is rejected" 1 \
  "$(status_of "$ROOT/scripts/verify-apk-signature.sh" "$APK" "$TMP/alpha.pem" com.bittupandit.astraquantumai)"
check "a wrong package ID is rejected" 1 \
  "$(status_of "$ROOT/scripts/verify-apk-signature.sh" "$TMP/alpha.apk" "$TMP/alpha.pem" com.example.otherapp)"

check "the same certificate and package keep continuity" 0 \
  "$(status_of "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk" "$TMP/alpha.apk")"
check "a certificate change breaks continuity" 1 \
  "$(status_of "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk" "$TMP/beta.apk")"
check "an unsigned baseline now fails closed" 1 \
  "$(status_of "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk" "$APK")"
check "a missing previous APK fails closed" 2 \
  "$(status_of "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk" "$TMP/missing.apk")"
printf 'not an apk\n' > "$TMP/invalid.apk"
check "an invalid previous APK fails closed" 1 \
  "$(status_of "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk" "$TMP/invalid.apk")"

check "missing GitHub CLI fails closed" 2 \
  "$(status_of env PATH="$TMP/bin-no-gh" "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk")"
check "a failed release download fails closed" 2 \
  "$(status_of env PATH="$TMP/bin-gh:$PATH" FAKE_GH_MODE=download-fail "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk")"
check "a release with no APK asset fails closed" 1 \
  "$(status_of env PATH="$TMP/bin-gh:$PATH" FAKE_GH_MODE=no-apk "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk")"
check "a readable empty release list is a first release" 0 \
  "$(status_of env PATH="$TMP/bin-gh:$PATH" FAKE_GH_MODE=empty "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk")"
check "QUANTUM_FIRST_RELEASE=true passes without gh" 0 \
  "$(status_of env PATH="$TMP/bin-no-gh" QUANTUM_FIRST_RELEASE=true "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk")"
check "the first-release flag cannot skip an existing release" 1 \
  "$(status_of env PATH="$TMP/bin-gh:$PATH" QUANTUM_FIRST_RELEASE=true "$ROOT/scripts/verify-signing-continuity.sh" "$TMP/alpha.apk")"

echo "-----"
if [[ "$FAILED" -ne 0 ]]; then echo "Signing pipeline test failed: $FAILED case(s)." >&2; exit 1; fi
echo "PASS Signing pipeline: $TOTAL cases verified with throwaway keys."
