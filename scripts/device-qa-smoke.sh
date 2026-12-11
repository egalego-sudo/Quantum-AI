#!/usr/bin/env bash
# Manual-device smoke checks for QUANTUM AI. Run with one device connected:
#   ./scripts/device-qa-smoke.sh app/build/outputs/apk/debug/app-debug.apk
# It never uninstalls the app and never needs credentials.
set -Eeuo pipefail

APK="${1:-app/build/outputs/apk/debug/app-debug.apk}"
PACKAGE="com.bittupandit.astraquantumai"
ARTIFACTS="${QA_ARTIFACTS:-qa-artifacts}"
FAILURES=0

pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAILURES=$((FAILURES + 1)); }

command -v adb >/dev/null || { echo "adb is not installed. Install Android platform-tools." >&2; exit 2; }
[[ -s "$APK" ]] || { echo "APK not found: $APK" >&2; exit 2; }
mkdir -p "$ARTIFACTS"

mapfile -t devices < <(adb devices | awk 'NR>1 && $2=="device" {print $1}')
if [[ "${#devices[@]}" -ne 1 ]]; then
  echo "Connect exactly one unlocked device with USB debugging enabled. Found: ${#devices[@]}" >&2
  adb devices -l >&2
  exit 2
fi
SERIAL="${devices[0]}"
echo "Device: $SERIAL ($(adb -s "$SERIAL" shell getprop ro.product.model | tr -d '\r'), Android $(adb -s "$SERIAL" shell getprop ro.build.version.release | tr -d '\r'))"

if adb -s "$SERIAL" install -r -d "$APK" >/dev/null; then pass "APK installs over the existing app"; else fail "APK install"; fi

installed_version="$(adb -s "$SERIAL" shell dumpsys package "$PACKAGE" | sed -n 's/^ *versionName=//p' | head -n 1 | tr -d '\r')"
[[ -n "$installed_version" ]] && pass "package $PACKAGE installed (versionName=$installed_version)" || fail "package not found after install"

adb -s "$SERIAL" logcat -c || true
adb -s "$SERIAL" shell am force-stop "$PACKAGE" || true
if adb -s "$SERIAL" shell am start -W -n "$PACKAGE/.MainActivity" | grep -q "Status: ok"; then
  pass "MainActivity starts"
else
  fail "MainActivity start"
fi
sleep 5

if adb -s "$SERIAL" shell dumpsys activity activities | grep -q "$PACKAGE/.MainActivity"; then
  pass "MainActivity is the foreground activity"
else
  fail "MainActivity is not foreground"
fi

screenshot="$ARTIFACTS/screen-main.png"
adb -s "$SERIAL" exec-out screencap -p > "$screenshot"
[[ -s "$screenshot" ]] && pass "screenshot saved to $screenshot" || fail "screenshot"

crash_lines="$(adb -s "$SERIAL" logcat -d -b crash | grep -c "$PACKAGE" || true)"
if [[ "$crash_lines" -eq 0 ]]; then pass "no crash entries for $PACKAGE"; else fail "crash buffer has $crash_lines entries (see $ARTIFACTS/logcat.txt)"; fi
adb -s "$SERIAL" logcat -d -v threadtime > "$ARTIFACTS/logcat.txt" || true

{
  echo "QUANTUM AI device smoke report"
  date -u
  echo "Serial: $SERIAL"
  echo "APK: $APK"
  echo "versionName: $installed_version"
  echo "Failures: $FAILURES"
} | tee "$ARTIFACTS/smoke-report.txt"

if [[ "$FAILURES" -ne 0 ]]; then
  echo "Smoke checks failed. Manual checklist: docs/DEVICE-QA-CHECKLIST.md" >&2
  exit 1
fi
echo "Smoke checks passed. Continue with docs/DEVICE-QA-CHECKLIST.md for voice, files, memory and updates."
