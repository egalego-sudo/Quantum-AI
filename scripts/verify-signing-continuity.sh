#!/usr/bin/env bash
# Confirms that a new signed APK uses the same signing certificate as the last
# published QUANTUM AI release, so devices can install it as an update.
#   verify-signing-continuity.sh <new.apk> [previous.apk]
# Without a previous APK it downloads the latest "astra-build-*" release asset
# through the GitHub CLI. A missing baseline skips the check; a mismatch fails.
set -Eeuo pipefail

NEW_APK="${1:-}"
PREVIOUS_APK="${2:-}"
REPOSITORY="${GITHUB_REPOSITORY:-egalego-sudo/Quantum-AI}"

[[ -s "$NEW_APK" ]] || { echo "::error::New APK is missing: ${NEW_APK:-<none>}" >&2; exit 2; }

ANDROID_SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
APKSIGNER="$(find "$ANDROID_SDK_ROOT/build-tools" -type f -name apksigner | sort -V | tail -n 1)"
[[ -x "$APKSIGNER" ]] || { echo "::error::apksigner not found under $ANDROID_SDK_ROOT" >&2; exit 2; }

cert_of() {
  "$APKSIGNER" verify --print-certs "$1" 2>/dev/null \
    | sed -n 's/^Signer #1 certificate SHA-256 digest: //p' \
    | head -n 1 | tr 'A-F' 'a-f'
}

NEW_CERT="$(cert_of "$NEW_APK" || true)"
[[ -n "$NEW_CERT" ]] || { echo "::error::The new APK has no readable signer certificate." >&2; exit 1; }
echo "New APK signer: $NEW_CERT"

if [[ -z "$PREVIOUS_APK" ]]; then
  if ! command -v gh >/dev/null 2>&1; then
    echo "SKIP Signing continuity: gh is unavailable and no previous APK was supplied."
    exit 0
  fi
  TAG="$(gh release list --repo "$REPOSITORY" --limit 50 --json tagName \
    --jq '[.[] | .tagName | select(startswith("astra-build-"))] | first' 2>/dev/null || true)"
  if [[ -z "$TAG" || "$TAG" == "null" ]]; then
    echo "SKIP Signing continuity: no published astra-build release exists yet."
    exit 0
  fi
  DOWNLOAD_DIR="${RUNNER_TEMP:-/tmp}/previous-release"
  rm -rf "$DOWNLOAD_DIR"
  mkdir -p "$DOWNLOAD_DIR"
  if ! gh release download "$TAG" --repo "$REPOSITORY" --pattern '*apk' --dir "$DOWNLOAD_DIR" >/dev/null 2>&1; then
    echo "SKIP Signing continuity: previous release $TAG assets could not be downloaded."
    exit 0
  fi
  PREVIOUS_APK="$(find "$DOWNLOAD_DIR" -maxdepth 1 -type f -name '*.apk' -print -quit)"
  if [[ -z "$PREVIOUS_APK" ]]; then
    echo "SKIP Signing continuity: previous release $TAG has no APK asset."
    exit 0
  fi
  echo "Comparing with published release $TAG."
fi

[[ -s "$PREVIOUS_APK" ]] || { echo "::error::Previous APK is missing: $PREVIOUS_APK" >&2; exit 2; }
PREVIOUS_CERT="$(cert_of "$PREVIOUS_APK" || true)"
if [[ -z "$PREVIOUS_CERT" ]]; then
  echo "SKIP Signing continuity: the previous APK is unsigned; no baseline to compare."
  exit 0
fi
echo "Previous APK signer: $PREVIOUS_CERT"

if [[ "$NEW_CERT" != "$PREVIOUS_CERT" ]]; then
  echo "::error::Signing certificate changed. Existing devices cannot install this update." >&2
  echo "New:      $NEW_CERT" >&2
  echo "Previous: $PREVIOUS_CERT" >&2
  exit 1
fi

echo "PASS Signing continuity: the new APK uses the same certificate as the previous release."
