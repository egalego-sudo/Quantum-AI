#!/usr/bin/env bash
# Manual-device smoke checks for QUANTUM AI. Run with one device connected:
#   ./scripts/device-qa-smoke.sh app/build/outputs/apk/debug/app-debug.apk
# Options: --check-only  validate tools and APK without touching a device
# It never uninstalls the app and never needs credentials.
set -Eeuo pipefail

APK="app/build/outputs/apk/debug/app-debug.apk"
CHECK_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --check-only) CHECK_ONLY=1 ;;
    --help|-h) echo "Usage: $0 [apk] [--check-only]"; exit 0 ;;
    *) APK="$arg" ;;
  esac
done

ADB="${ADB:-adb}"
PACKAGE="com.bittupandit.astraquantumai"
ARTIFACTS="${QA_ARTIFACTS:-qa-artifacts}"
FAILURES=0

pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAILURES=$((FAILURES + 1)); }

command -v "$ADB" >/dev/null || { echo "$ADB is not installed. Install Android platform-tools." >&2; exit 2; }
[[ -s "$APK" ]] || { echo "APK not found: $APK" >&2; exit 2; }

ANDROID_SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
APK_VERSION_NAME=""
AAPT="$(find "${ANDROID_SDK_ROOT:-/nonexistent}/build-tools" -type f -name aapt 2>/dev/null | sort -V | tail -n 1 || true)"
if [[ -x "$AAPT" ]]; then
  apk_badging="$("$AAPT" dump badging "$APK" 2>/dev/null || true)"
  apk_package="$(sed -n "s/^package: name='\\([^']*\\)'.*/\\1/p" <<< "$apk_badging" | head -n 1)"
  APK_VERSION_NAME="$(sed -n "s/.* versionName='\\([^']*\\)'.*/\\1/p" <<< "$apk_badging" | head -n 1)"
  if [[ "$apk_package" == "$PACKAGE" ]]; then
    pass "APK package is $PACKAGE"
  else
    echo "APK package is '$apk_package', expected '$PACKAGE'. This is not a QUANTUM AI APK." >&2
    exit 2
  fi
else
  echo "aapt not found; skipping package check."
fi

if [[ "$CHECK_ONLY" -eq 1 ]]; then
  echo "$ADB: $("$ADB" version | head -n 1)"
  "$ADB" devices -l
  echo "CHECK OK: tools and APK are ready."
  exit 0
fi

mkdir -p "$ARTIFACTS"

mapfile -t devices < <("$ADB" devices | awk 'NR>1 && $2=="device" {print $1}')
if [[ "${#devices[@]}" -ne 1 ]]; then
  echo "Connect exactly one unlocked device with USB debugging enabled. Found: ${#devices[@]}" >&2
  "$ADB" devices -l >&2
  exit 2
fi
SERIAL="${devices[0]}"
echo "Device: $SERIAL ($("$ADB" -s "$SERIAL" shell getprop ro.product.model | tr -d '\r'), Android $("$ADB" -s "$SERIAL" shell getprop ro.build.version.release | tr -d '\r'))"

install_output="$("$ADB" -s "$SERIAL" install -r -d "$APK" 2>&1 || true)"
if grep -q "^Success" <<< "$install_output"; then
  pass "APK installs over the existing app"
elif grep -q "INSTALL_FAILED_UPDATE_INCOMPATIBLE" <<< "$install_output"; then
  fail "install rejected: the installed app has a different signing certificate. Uninstall the old debug build first."
else
  fail "APK install: $(head -n 2 <<< "$install_output" | tr '\n' ' ')"
fi

installed_version="$("$ADB" -s "$SERIAL" shell dumpsys package "$PACKAGE" | sed -n 's/^ *versionName=//p' | head -n 1 | tr -d '\r')"
if [[ -n "$installed_version" ]]; then pass "package $PACKAGE installed (versionName=$installed_version)"; else fail "package not found after install"; fi

if [[ -n "$APK_VERSION_NAME" && -n "$installed_version" ]]; then
  if [[ "$APK_VERSION_NAME" == "$installed_version" ]]; then
    pass "installed versionName $installed_version matches the APK"
  else
    fail "installed versionName $installed_version does not match APK $APK_VERSION_NAME"
  fi
fi

"$ADB" -s "$SERIAL" logcat -c || true
"$ADB" -s "$SERIAL" shell am force-stop "$PACKAGE" || true
if "$ADB" -s "$SERIAL" shell am start -W -n "$PACKAGE/.MainActivity" | grep -q "Status: ok"; then
  pass "MainActivity starts"
else
  fail "MainActivity start"
fi
sleep 5

if "$ADB" -s "$SERIAL" shell dumpsys activity activities | grep -q "$PACKAGE/.MainActivity"; then
  pass "MainActivity is the foreground activity"
else
  fail "MainActivity is not foreground"
fi

screenshot="$ARTIFACTS/screen-main.png"
"$ADB" -s "$SERIAL" exec-out screencap -p > "$screenshot" || true
if [[ -s "$screenshot" ]]; then pass "screenshot saved to $screenshot"; else fail "screenshot"; fi

crash_lines="$("$ADB" -s "$SERIAL" logcat -d -b crash | grep -c "$PACKAGE" || true)"
if [[ "$crash_lines" -eq 0 ]]; then pass "no crash entries for $PACKAGE"; else fail "crash buffer has $crash_lines entries (see $ARTIFACTS/logcat.txt)"; fi
"$ADB" -s "$SERIAL" logcat -d -v threadtime > "$ARTIFACTS/logcat.txt" || true

APK_SHA256="$(sha256sum "$APK" | awk '{print $1}')"
DEVICE_API="$("$ADB" -s "$SERIAL" shell getprop ro.build.version.sdk | tr -d '\r')"
{
  echo "QUANTUM AI device smoke report"
  date -u
  echo "Serial: $SERIAL"
  echo "Device model: $("$ADB" -s "$SERIAL" shell getprop ro.product.model | tr -d '\r')"
  echo "Android API: $DEVICE_API"
  echo "APK: $APK"
  echo "APK SHA-256: $APK_SHA256"
  echo "APK versionName: $APK_VERSION_NAME"
  echo "Installed versionName: $installed_version"
  echo "Failures: $FAILURES"
} | tee "$ARTIFACTS/smoke-report.txt"

if [[ "$FAILURES" -ne 0 ]]; then
  echo "Smoke checks failed. Manual checklist: docs/DEVICE-QA-CHECKLIST.md" >&2
  exit 1
fi
echo "Smoke checks passed. Continue with docs/DEVICE-QA-CHECKLIST.md for voice, files, memory and updates."
