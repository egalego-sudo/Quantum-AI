#!/usr/bin/env bash
# Tests the device QA script itself with a fake adb, so its checks are proven
# before anyone plugs in a phone.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAILED=0
check() {
  local name="$1" expected="$2" actual="$3"
  if [[ "$expected" == "$actual" ]]; then echo "PASS  $name"; else echo "FAIL  $name (expected $expected, got $actual)"; FAILED=$((FAILED + 1)); fi
}

APK="$ROOT/app/build/outputs/apk/debug/app-debug.apk"
[[ -s "$APK" ]] || { echo "SKIP device QA script test: $APK is missing."; exit 0; }

make_stub() {
  local dir="$1" crash="$2"
  mkdir -p "$dir"
  cat > "$dir/adb" <<STUB
#!/usr/bin/env bash
case "\$*" in
  version*) echo "Android Debug Bridge version 1.0.41" ;;
  "devices -l") echo "List of devices attached"; echo "emulator-5554 device product:sdk model:Pixel_8" ;;
  devices) echo "List of devices attached"; echo "emulator-5554	device" ;;
  *"getprop ro.product.model"*) echo "Pixel 8" ;;
  *"getprop ro.build.version.release"*) echo "15" ;;
  *install*) echo "Success" ;;
  *"dumpsys package"*) echo "    versionName=2.5.6" ;;
  *"am start"*) echo "Status: ok" ;;
  *"dumpsys activity activities"*) echo "topResumedActivity=ActivityRecord{1 u0 com.bittupandit.astraquantumai/.MainActivity}" ;;
  *screencap*) printf '\\211PNG\\r\\n\\032\\n' ;;
  *"logcat -d -b crash"*) [[ "$crash" == "1" ]] && echo "FATAL EXCEPTION: main com.bittupandit.astraquantumai" || true ;;
  *"logcat"*) echo "I/QUANTUM: test log" ;;
  *) true ;;
esac
STUB
  chmod +x "$dir/adb"
}

make_stub "$TMP/good" 0
good_status=0
QA_ARTIFACTS="$TMP/good-artifacts" ADB="$TMP/good/adb" "$ROOT/scripts/device-qa-smoke.sh" "$APK" > "$TMP/good.out" 2>&1 || good_status=$?
check "a healthy device reports success" 0 "$good_status"
check "the report file is written" exists "$( [[ -s "$TMP/good-artifacts/smoke-report.txt" ]] && echo exists || echo missing )"
check "no failure lines on a healthy device" 0 "$(grep -c '^FAIL' "$TMP/good.out" || true)"
EXPECTED_PASS=6
AAPT_TEST="$(find "${ANDROID_HOME:-/nonexistent}/build-tools" -type f -name aapt 2>/dev/null | sort -V | tail -n 1 || true)"
if [[ -n "$AAPT_TEST" ]]; then EXPECTED_PASS=8; fi
check "install, launch, foreground and crash checks run" "$EXPECTED_PASS" "$(grep -c '^PASS' "$TMP/good.out" || true)"
if [[ -n "$AAPT_TEST" ]]; then
  check "report records APK SHA-256 and version match" yes "$(grep -q 'APK SHA-256: [0-9a-f]\{64\}' "$TMP/good-artifacts/smoke-report.txt" && grep -q 'matches the APK' "$TMP/good.out" && echo yes || echo no)"
else
  check "report records the APK SHA-256" yes "$(grep -q 'APK SHA-256: [0-9a-f]\{64\}' "$TMP/good-artifacts/smoke-report.txt" && echo yes || echo no)"
fi

make_stub "$TMP/crash" 1
crash_status=0
QA_ARTIFACTS="$TMP/crash-artifacts" ADB="$TMP/crash/adb" "$ROOT/scripts/device-qa-smoke.sh" "$APK" > "$TMP/crash.out" 2>&1 || crash_status=$?
check "a crash makes the script fail" 1 "$crash_status"
check "the failure names the crash buffer" yes "$(grep -q 'crash buffer' "$TMP/crash.out" && echo yes || echo no)"

check_status=0
ADB="$TMP/good/adb" "$ROOT/scripts/device-qa-smoke.sh" "$APK" --check-only > "$TMP/check.out" 2>&1 || check_status=$?
check "check-only mode validates tools and APK" 0 "$check_status"

echo "-----"
if [[ "$FAILED" -ne 0 ]]; then echo "Device QA script test failed: $FAILED case(s)." >&2; exit 1; fi
echo "PASS Device QA script: fake-device flows verified."
