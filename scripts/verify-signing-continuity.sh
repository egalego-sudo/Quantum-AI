#!/usr/bin/env bash
# Confirms that a new signed QUANTUM AI APK uses the same signing certificate
# and package ID as the last published QUANTUM AI release, so devices can
# install it as an update.
#
#   verify-signing-continuity.sh <new.apk> [previous.apk]
#
# Without a previous APK it downloads the latest "astra-build-*" release asset
# through the GitHub CLI. The check fails closed: if a previous release exists
# and its APK cannot be retrieved or inspected, this script fails. A genuine
# first release passes only when the release list is readable and empty, or
# when QUANTUM_FIRST_RELEASE=true is set explicitly.
set -Eeuo pipefail

NEW_APK="${1:-}"
PREVIOUS_APK="${2:-}"
REPOSITORY="${GITHUB_REPOSITORY:-egalego-sudo/Quantum-AI}"
FIRST_RELEASE="${QUANTUM_FIRST_RELEASE:-false}"
EXPECTED_PACKAGE="${EXPECTED_PACKAGE:-com.bittupandit.astraquantumai}"

fail() {
  local message="$1" code="${2:-1}"
  echo "::error::$message" >&2
  exit "$code"
}

[[ -n "$NEW_APK" && -s "$NEW_APK" ]] || fail "New APK is missing: ${NEW_APK:-<none>}" 2

ANDROID_SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
APKSIGNER="$(find "$ANDROID_SDK_ROOT/build-tools" -type f -name apksigner 2>/dev/null | sort -V | tail -n 1)"
AAPT="$(find "$ANDROID_SDK_ROOT/build-tools" -type f -name aapt 2>/dev/null | sort -V | tail -n 1)"
[[ -x "$APKSIGNER" ]] || fail "apksigner not found under ${ANDROID_SDK_ROOT:-<ANDROID_HOME unset>}" 2
[[ -x "$AAPT" ]] || fail "aapt not found under ${ANDROID_SDK_ROOT:-<ANDROID_HOME unset>}" 2

cert_of() {
  # Support both legacy and current apksigner certificate-output formats.
  "$APKSIGNER" verify --print-certs "$1" 2>/dev/null \
    | sed -n -E 's/^(Signer #1 certificate SHA-256 digest:|V[0-9]+ Signer: certificate SHA-256 digest:) //p' \
    | head -n 1 | tr 'A-F' 'a-f'
}

package_of() {
  "$AAPT" dump badging "$1" 2>/dev/null \
    | sed -n "s/^package: name='\\([^']*\\)'.*/\\1/p" \
    | head -n 1
}

NEW_CERT="$(cert_of "$NEW_APK" || true)"
[[ -n "$NEW_CERT" ]] || fail "The new APK has no readable signer certificate."
NEW_PACKAGE="$(package_of "$NEW_APK" || true)"
[[ -n "$NEW_PACKAGE" ]] || fail "The new APK package ID could not be read."
[[ "$NEW_PACKAGE" == "$EXPECTED_PACKAGE" ]] || fail "Unexpected new APK package ID '$NEW_PACKAGE'; expected '$EXPECTED_PACKAGE'."
echo "New APK: package=$NEW_PACKAGE signer=$NEW_CERT"

if [[ -z "$PREVIOUS_APK" ]]; then
  if ! command -v gh >/dev/null 2>&1; then
    if [[ "$FIRST_RELEASE" == "true" ]]; then
      echo "WARN Signing continuity: gh is unavailable; QUANTUM_FIRST_RELEASE=true asserts a first release."
      echo "PASS Signing continuity: operator-declared first release; no prior APK was inspected."
      exit 0
    fi
    fail "GitHub CLI (gh) is unavailable and no previous APK was supplied; continuity cannot be verified." 2
  fi
  TAG="$(gh release list --repo "$REPOSITORY" --limit 50 --json tagName \
    --jq '[.[] | .tagName | select(startswith("astra-build-"))] | first' 2>/dev/null)" \
    || fail "The published release list could not be read; continuity cannot be verified." 2
  if [[ -z "$TAG" || "$TAG" == "null" ]]; then
    echo "PASS Signing continuity: the release list is readable and no previous astra-build release exists (first signed release)."
    echo "Record the new certificate fingerprint and package ID as the continuity baseline."
    exit 0
  fi
  if [[ "$FIRST_RELEASE" == "true" ]]; then
    fail "QUANTUM_FIRST_RELEASE=true cannot skip an existing release ($TAG)."
  fi
  DOWNLOAD_DIR="${RUNNER_TEMP:-/tmp}/previous-release"
  rm -rf "$DOWNLOAD_DIR"
  mkdir -p "$DOWNLOAD_DIR"
  if ! gh release download "$TAG" --repo "$REPOSITORY" --pattern '*apk' --dir "$DOWNLOAD_DIR" >/dev/null 2>&1; then
    fail "Previous release $TAG assets could not be downloaded; continuity cannot be verified." 2
  fi
  PREVIOUS_APK="$(find "$DOWNLOAD_DIR" -maxdepth 1 -type f -name '*.apk' -print -quit)"
  if [[ -z "$PREVIOUS_APK" ]]; then
    fail "Previous release $TAG has no APK asset; continuity cannot be verified."
  fi
  echo "Comparing with published release $TAG."
fi

[[ -s "$PREVIOUS_APK" ]] || fail "Previous APK is missing: $PREVIOUS_APK" 2
PREVIOUS_CERT="$(cert_of "$PREVIOUS_APK" || true)"
[[ -n "$PREVIOUS_CERT" ]] || fail "The previous APK has no readable signer certificate; continuity cannot be verified."
PREVIOUS_PACKAGE="$(package_of "$PREVIOUS_APK" || true)"
[[ -n "$PREVIOUS_PACKAGE" ]] || fail "The previous APK package ID could not be read; continuity cannot be verified."
echo "Previous APK: package=$PREVIOUS_PACKAGE signer=$PREVIOUS_CERT"

if [[ "$NEW_PACKAGE" != "$PREVIOUS_PACKAGE" ]]; then
  fail "Package ID changed. Existing devices cannot install this update."
fi

if [[ "$NEW_CERT" != "$PREVIOUS_CERT" ]]; then
  echo "::error::Signing certificate changed. Existing devices cannot install this update." >&2
  echo "New:      $NEW_CERT" >&2
  echo "Previous: $PREVIOUS_CERT" >&2
  exit 1
fi

echo "PASS Signing continuity: the new APK keeps package $NEW_PACKAGE and certificate $NEW_CERT."
