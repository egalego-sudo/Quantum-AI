#!/usr/bin/env bash
# Verifies a signed QUANTUM AI release APK before any release job can use it.
# The signer certificate must match the certificate embedded in the app, so a
# wrong or rotated keystore cannot silently ship an update that devices reject.
set -Eeuo pipefail

APK="${1:-}"
TRUSTED_PEM="${2:-app/src/main/assets/update_signer.pem}"
EXPECTED_PACKAGE="${3:-com.bittupandit.astraquantumai}"

if [[ -z "$APK" || ! -s "$APK" ]]; then
  echo "::error::Signed APK path is missing or empty." >&2
  exit 1
fi
if [[ ! -s "$TRUSTED_PEM" ]]; then
  echo "::error::Trusted update certificate $TRUSTED_PEM is missing." >&2
  exit 1
fi

ANDROID_SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
APKSIGNER="$(find "$ANDROID_SDK_ROOT/build-tools" -type f -name apksigner | sort -V | tail -n 1)"
AAPT="$(find "$ANDROID_SDK_ROOT/build-tools" -type f -name aapt | sort -V | tail -n 1)"
test -x "$APKSIGNER"
test -x "$AAPT"

verify_output="$("$APKSIGNER" verify --verbose --print-certs "$APK")"
echo "$verify_output"

signer_count="$(printf '%s\n' "$verify_output" | sed -n 's/^Number of signers: //p' | head -n 1)"
if [[ -z "$signer_count" ]]; then
  signer_count="$(printf '%s\n' "$verify_output" | grep -c 'certificate DN:')"
fi
if [[ "$signer_count" -ne 1 ]]; then
  echo "::error::Expected exactly one APK signer, found $signer_count." >&2
  exit 1
fi

# apksigner versions differ: older versions print "Signer #1 certificate",
# while current Android build-tools print "V2 Signer: certificate".
apk_cert="$(printf '%s\n' "$verify_output" | sed -n -E 's/^(Signer #1 certificate SHA-256 digest:|V[0-9]+ Signer: certificate SHA-256 digest:) //p' | head -n 1 | tr 'A-F' 'a-f')"
trusted_cert="$(openssl x509 -in "$TRUSTED_PEM" -outform DER | sha256sum | cut -d' ' -f1)"
if [[ -z "$apk_cert" || "$apk_cert" != "$trusted_cert" ]]; then
  echo "::error::APK signer certificate does not match the trusted update certificate." >&2
  echo "APK signer:     ${apk_cert:-missing}" >&2
  echo "Trusted signer: $trusted_cert" >&2
  exit 1
fi
echo "Signer certificate matches the trusted update certificate ($trusted_cert)."

badging="$("$AAPT" dump badging "$APK")"
apk_package="$(printf '%s\n' "$badging" | sed -n "s/^package: name='\\([^']*\\)'.*/\\1/p" | head -n 1)"
if [[ "$apk_package" != "$EXPECTED_PACKAGE" ]]; then
  echo "::error::Unexpected package ID '$apk_package'; expected '$EXPECTED_PACKAGE'." >&2
  exit 1
fi
icon_path="$(printf '%s\n' "$badging" | sed -n "s/^application-icon-160:'\\([^']*\\)'.*/\\1/p" | head -n 1)"
if [[ -z "$icon_path" ]]; then
  echo "::error::Signed APK exposes no launcher icon." >&2
  exit 1
fi
if ! unzip -l "$APK" | grep -F "$icon_path" > /dev/null; then
  echo "::error::Declared launcher icon $icon_path is missing from the APK." >&2
  exit 1
fi

echo "PASS Signed APK: package=$apk_package, single signer, trusted certificate, launcher icon present."
