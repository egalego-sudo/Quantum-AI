#!/usr/bin/env bash
# Independent KVM runner check for the QUANTUM AI emulator job.
# It answers one question: can this host boot the Android 15 x86_64 AVD?
#   ./tools/kvm-runner-check.sh            # this machine
#   ./tools/kvm-runner-check.sh user@host  # a remote runner over ssh
# Exit 0: ready. Exit 3: missing resources (listed). Exit 2: ssh failed.
set -Eeuo pipefail

TARGET="${1:-}"
BLOCKERS=0
pass() { echo "PASS     $1"; }
blocked() { echo "BLOCKED  $1"; BLOCKERS=$((BLOCKERS + 1)); }

REMOTE_SCRIPT=$(cat <<'REMOTE'
set -u
missing=0
pass() { echo "PASS     $1"; }
blocked() { echo "BLOCKED  $1"; missing=$((missing + 1)); }
[[ "$(uname -m)" == "x86_64" ]] && pass "x86_64 host" || blocked "host is not x86_64"
[[ -r /dev/kvm && -w /dev/kvm ]] && pass "/dev/kvm is readable and writable" || blocked "/dev/kvm is missing or not accessible"
command -v adb >/dev/null 2>&1 && pass "adb present" || blocked "adb is not on PATH"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[[ -n "$SDK" && -x "$SDK/emulator/emulator" ]] && pass "emulator binary present" || blocked "no emulator binary under ANDROID_HOME"
[[ -n "$SDK" && -d "$SDK/system-images/android-35/google_apis/x86_64" ]] && pass "API 35 x86_64 image present" || blocked "system-images;android-35;google_apis;x86_64 is missing"
mem_kb="$(awk '/MemTotal/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)"
[[ "${mem_kb:-0}" -ge 6000000 ]] && pass "at least 6 GB total RAM" || blocked "less than 6 GB RAM"
disk_kb="$(df -Pk . | awk 'NR==2 {print $4}')"
[[ "${disk_kb:-0}" -ge 8000000 ]] && pass "at least 8 GB free disk" || blocked "less than 8 GB free disk"
command -v java >/dev/null 2>&1 && pass "java present" || blocked "java is not on PATH"
exit "$missing"
REMOTE
)

if [[ -n "$TARGET" ]]; then
  command -v ssh >/dev/null 2>&1 || { echo "ssh is not installed." >&2; exit 2; }
  echo "Checking remote runner $TARGET ..."
  set +e
  ssh -o BatchMode=yes -o ConnectTimeout=10 "$TARGET" "$REMOTE_SCRIPT"
  status=$?
  set -e
  case "$status" in
    0) echo "-----"; echo "PASS  Remote runner is ready for the emulator job."; exit 0 ;;
    2) echo "-----"; echo "BLOCKED  ssh authentication to $TARGET failed. Use a key, not a password."; exit 2 ;;
    *) echo "-----"; echo "BLOCKED  Remote runner is missing $status resource(s)."; exit 3 ;;
  esac
fi

# Local mode.
[[ "$(uname -m)" == "x86_64" ]] && pass "x86_64 host" || blocked "host is not x86_64"
[[ -r /dev/kvm && -w /dev/kvm ]] && pass "/dev/kvm is readable and writable" || blocked "/dev/kvm is missing or not accessible"
command -v adb >/dev/null 2>&1 && pass "adb present" || blocked "adb is not on PATH"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[[ -n "$SDK" && -x "$SDK/emulator/emulator" ]] && pass "emulator binary present" || blocked "no emulator binary under ANDROID_HOME"
[[ -n "$SDK" && -d "$SDK/system-images/android-35/google_apis/x86_64" ]] && pass "API 35 x86_64 image present" || blocked "system-images;android-35;google_apis;x86_64 is missing"
MEM_KB="$(awk '/MemTotal/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)"
[[ "${MEM_KB:-0}" -ge 6000000 ]] && pass "at least 6 GB total RAM" || blocked "less than 6 GB RAM"
DISK_KB="$(df -Pk . | awk 'NR==2 {print $4}')"
[[ "${DISK_KB:-0}" -ge 8000000 ]] && pass "at least 8 GB free disk" || blocked "less than 8 GB free disk"
command -v java >/dev/null 2>&1 && pass "java present" || blocked "java is not on PATH"

echo "-----"
if [[ "$BLOCKERS" -ne 0 ]]; then
  echo "Emulator execution is BLOCKED on this host: $BLOCKERS missing resource(s)."
  echo "Use a KVM-enabled runner, then run: bash .github/scripts/run-emulator-tests.sh"
  exit 3
fi
echo "PASS  Host is ready for the emulator job."
