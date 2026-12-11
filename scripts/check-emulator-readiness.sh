#!/usr/bin/env bash
# Local emulator readiness check for QUANTUM AI. It needs no network.
#   ./scripts/check-emulator-readiness.sh
# Exit 0: the host can boot an AVD and run the instrumentation job.
# Exit 3: a host prerequisite is missing, so the emulator job is BLOCKED here.
# This script never starts a server, an emulator or an installation.
set -Eeuo pipefail

BLOCKERS=0
pass() { echo "PASS     $1"; }
blocked() { echo "BLOCKED  $1"; BLOCKERS=$((BLOCKERS + 1)); }

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -n "$SDK" && -d "$SDK" ]]; then
  pass "ANDROID_HOME is $SDK"
else
  blocked "ANDROID_HOME is not set to an existing Android SDK"
fi

ADB="$(command -v adb || true)"
if [[ -z "$ADB" && -n "$SDK" && -x "$SDK/platform-tools/adb" ]]; then
  ADB="$SDK/platform-tools/adb"
fi
if [[ -n "$ADB" ]]; then
  pass "adb found: $("$ADB" version | head -n 1)"
else
  blocked "adb (Android platform-tools) was not found on PATH or in \$ANDROID_HOME/platform-tools"
fi

if [[ -n "$SDK" && -x "$SDK/emulator/emulator" ]]; then
  pass "emulator binary found at $SDK/emulator/emulator"
else
  blocked "Android emulator package is not installed under \$ANDROID_HOME/emulator"
fi

if [[ -e /dev/kvm ]]; then
  pass "/dev/kvm is present, hardware acceleration is possible"
else
  blocked "/dev/kvm is missing, so an x86_64 AVD cannot boot with acceleration"
fi

if [[ -n "$SDK" && -d "$SDK/system-images" ]]; then
  pass "system images present: $(find "$SDK/system-images" -maxdepth 2 -mindepth 2 -type d 2>/dev/null | wc -l) package(s)"
else
  blocked "no Android system image is installed"
fi

if [[ -n "$ADB" ]]; then
  DEVICES="$("$ADB" devices | awk 'NR>1 && $2=="device" {print $1}' | wc -l)"
  if [[ "$DEVICES" -gt 0 ]]; then
    pass "$DEVICES emulator or device(s) already connected"
  else
    echo "INFO     no device is connected; start the AVD with emulator -avd <name> or let CI boot it"
  fi
fi

echo "-----"
if [[ "$BLOCKERS" -ne 0 ]]; then
  echo "Emulator run is BLOCKED on this host: $BLOCKERS missing prerequisite(s)."
  echo "The GitHub Actions android-emulator job provides these on ubuntu-latest with KVM."
  exit 3
fi
echo "PASS  Emulator host prerequisites are ready."
echo "Then run: bash .github/scripts/run-emulator-tests.sh"
