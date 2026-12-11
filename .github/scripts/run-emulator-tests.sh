#!/usr/bin/env bash
set -Eeuo pipefail

ADB_DEVICE="${ANDROID_SERIAL:-emulator-5554}"
DIAG_DIR="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"

# Preserve host-side evidence even when ADB never reaches the "device" state.
# This complements guest logcat/dumpsys and the workflow's always-upload artifact.
capture_host_diagnostics() {
  local exit_code=$?
  if [[ "$exit_code" -ne 0 ]]; then
    mkdir -p "$DIAG_DIR"
    {
      echo "===== Emulator host diagnostics (exit=$exit_code) ====="
      date -u
      echo "===== ADB devices ====="
      adb devices -l 2>&1 || true
      echo "===== Emulator / QEMU / ADB processes ====="
      pgrep -alf 'emulator|qemu|adb' 2>&1 || true
      echo "===== Android AVD inventory ====="
      ls -la "$HOME/.android/avd" 2>&1 || true
      echo "===== Relevant host processes ====="
      ps -eo pid,ppid,stat,%cpu,%mem,args 2>&1 | grep -E '[e]mulator|[q]emu|[a]db' || true
    } >> "$DIAG_DIR/quantum-emulator-processes.txt"
    if [[ "$(adb -s "$ADB_DEVICE" get-state 2>/dev/null || true)" == "device" ]]; then
      adb -s "$ADB_DEVICE" logcat -d -v threadtime         > "$DIAG_DIR/quantum-emulator-logcat.txt" 2>&1 || true
      adb -s "$ADB_DEVICE" shell dumpsys activity processes         >> "$DIAG_DIR/quantum-emulator-processes.txt" 2>&1 || true
    fi
    echo "Host and guest diagnostics captured under $DIAG_DIR."
  fi
  return "$exit_code"
}
trap capture_host_diagnostics EXIT

# Start the ADB server explicitly. The emulator process can appear before
# Android's adbd has completed its first boot and authenticated transport.
adb start-server

device_state=""
for attempt in $(seq 1 90); do
  device_state="$(adb -s "$ADB_DEVICE" get-state 2>/dev/null || true)"
  if [[ "$device_state" == "device" ]]; then
    break
  fi
  echo "Waiting for $ADB_DEVICE to become ready (attempt $attempt/90; state=${device_state:-not connected})"
  sleep 2
done

if [[ "$device_state" != "device" ]]; then
  echo "Emulator did not become ready on ADB after 180 seconds." >&2
  adb devices -l >&2 || true
  exit 1
fi

boot_completed=""
for attempt in $(seq 1 90); do
  boot_completed="$(adb -s "$ADB_DEVICE" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)"
  if [[ "$boot_completed" == "1" ]]; then
    break
  fi
  echo "Waiting for Android boot completion (attempt $attempt/90)"
  sleep 2
done

if [[ "$boot_completed" != "1" ]]; then
  echo "Emulator did not report sys.boot_completed=1 after 180 seconds." >&2
  adb devices -l >&2 || true
  adb -s "$ADB_DEVICE" shell getprop >&2 || true
  exit 1
fi

echo "Emulator ready: ADB state=$device_state, sys.boot_completed=$boot_completed"

# Allow Android package manager and system services a short settling period
# after sys.boot_completed before installing/running instrumentation APKs.
sleep 10

# Animations slow Compose assertions and cause flaky waits on slow runners.
for setting in window_animation_scale transition_animation_scale animator_duration_scale; do
  adb -s "$ADB_DEVICE" shell settings put global "$setting" 0 || true
done
adb -s "$ADB_DEVICE" shell wm dismiss-keyguard || true
adb -s "$ADB_DEVICE" shell input keyevent 82 || true

test_status=0
for attempt in 1 2 3; do
  if ./gradlew --no-daemon connectedDebugAndroidTest --stacktrace; then
    test_status=0
    break
  else
    test_status=$?
  fi

  if [[ "$attempt" -lt 3 ]]; then
    echo "Android instrumentation run failed (attempt $attempt/3); retrying in 45 seconds."
    sleep 45
  fi
done

# A green Gradle run with zero executed tests hides a broken test setup.
if [[ "$test_status" -eq 0 ]]; then
  tests_run="$(find app/build/outputs/androidTest-results -name 'TEST-*.xml' -print0 2>/dev/null     | xargs -0 -r grep -ho 'tests="[0-9]*"' 2>/dev/null     | sed 's/[^0-9]//g' | awk '{total += $1} END {print total + 0}')"
  if [[ "${tests_run:-0}" -eq 0 ]]; then
    echo "Instrumentation reported success but produced no test results. Treating this as a failure." >&2
    test_status=1
  else
    echo "Instrumentation executed $tests_run test case(s)."
  fi
fi

if [[ "$test_status" -ne 0 ]]; then
  echo "===== Android instrumentation failure logcat ====="
  adb -s "$ADB_DEVICE" logcat -d -v threadtime > "$DIAG_DIR/quantum-emulator-logcat.txt" || true
  adb -s "$ADB_DEVICE" logcat -d -v threadtime -s AndroidRuntime:E ActivityManager:E Instrumentation:E TestRunner:E '*:S' || true
  adb -s "$ADB_DEVICE" shell dumpsys activity processes > "$DIAG_DIR/quantum-emulator-processes.txt" || true
  echo "Diagnostic files saved under $DIAG_DIR for artifact upload."
fi

exit "$test_status"
