#!/usr/bin/env bash
# Tests the live-verification readiness scripts. Uses no network, no real
# credentials and throwaway keystores in a temp directory.
#   ./scripts/test-verification-readiness.sh
set -Eeuo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAILED=0

check() {
  local name="$1" expected="$2" actual="$3"
  if [[ "$expected" == "$actual" ]]; then echo "PASS  $name"; else echo "FAIL  $name (expected $expected, got $actual)"; FAILED=$((FAILED + 1)); fi
}
status_of() {
  local rc=0
  "$@" >/dev/null 2>&1 || rc=$?
  echo "$rc"
}
with_env() {
  # Runs a command with only the listed variables, so a real shell secret cannot
  # leak into the test result.
  local cmd="$1"; shift
  env -i PATH="$PATH" HOME="$HOME" "$@" bash -c "$cmd"
}

# A fake key with a real JWT shape. It is unsigned filler, not a credential.
b64url() { printf '%s' "$1" | base64 | tr '+/' '-_' | tr -d '=\n'; }
FAKE_HEADER="$(b64url '{"alg":"HS256","typ":"JWT"}')"
FAKE_SERVICE_PAYLOAD="$(b64url '{"role":"service_role","iss":"supabase"}')"
FAKE_ANON_PAYLOAD="$(b64url '{"role":"anon","iss":"supabase"}')"
FAKE_SERVICE_KEY="$FAKE_HEADER.$FAKE_SERVICE_PAYLOAD.c2ln"
FAKE_ANON_KEY="$FAKE_HEADER.$FAKE_ANON_PAYLOAD.c2ln"

# Supabase: missing credentials must block, never pass.
check "Supabase without credentials is blocked" 3 \
  "$(status_of env -u SUPABASE_URL -u SUPABASE_SERVICE_ROLE_KEY -u RATE_LIMIT_STORE bash "$ROOT/scripts/check-supabase-readiness.sh")"
check "Supabase with a malformed URL fails" 3 \
  "$(status_of with_env "bash $ROOT/scripts/check-supabase-readiness.sh" RATE_LIMIT_STORE=supabase SUPABASE_URL=http://localhost SUPABASE_SERVICE_ROLE_KEY="$FAKE_SERVICE_KEY")"
check "Supabase with a service_role key passes without a live call" 0 \
  "$(status_of with_env "bash $ROOT/scripts/check-supabase-readiness.sh" RATE_LIMIT_STORE=supabase SUPABASE_URL=https://example-test.supabase.co SUPABASE_SERVICE_ROLE_KEY="$FAKE_SERVICE_KEY")"
check "Supabase rejects an anon key" 3 \
  "$(status_of with_env "bash $ROOT/scripts/check-supabase-readiness.sh" RATE_LIMIT_STORE=supabase SUPABASE_URL=https://example-test.supabase.co SUPABASE_SERVICE_ROLE_KEY="$FAKE_ANON_KEY")"

supabase_out="$(with_env "bash $ROOT/scripts/check-supabase-readiness.sh" RATE_LIMIT_STORE=supabase SUPABASE_URL=https://example-test.supabase.co SUPABASE_SERVICE_ROLE_KEY="$FAKE_SERVICE_KEY" 2>&1 || true)"
check "Supabase script never echoes the key" no "$(grep -qF "$FAKE_SERVICE_KEY" <<< "$supabase_out" && echo yes || echo no)"
check "Supabase script says no live call was made" yes "$(grep -q 'No live call was made' <<< "$supabase_out" && echo yes || echo no)"

# Signing: missing secrets must block.
check "signing without secrets is blocked" 3 \
  "$(status_of env -u ASTRA_KEYSTORE_BASE64 -u ASTRA_KEYSTORE_PASSWORD -u ASTRA_KEY_PASSWORD bash "$ROOT/scripts/check-signing-readiness.sh")"

KEYTOOL="$(command -v keytool || true)"
if [[ -z "$KEYTOOL" && -n "${JAVA_HOME:-}" ]]; then
  KEYTOOL="$(find "$JAVA_HOME" -type f -name keytool 2>/dev/null | head -n 1 || true)"
fi
if [[ -n "$KEYTOOL" ]]; then
  make_key() {
    local name="$1" dn="$2"
    "$KEYTOOL" -genkeypair -noprompt -keystore "$TMP/$name.jks" -storetype JKS \
      -alias "$name" -keyalg RSA -keysize 2048 -validity 2 \
      -storepass testpass -keypass testpass -dname "$dn" >/dev/null 2>&1
    base64 < "$TMP/$name.jks" | tr -d '\n'
  }
  B64="$(make_key release 'CN=QUANTUM AI readiness test, O=QUANTUM AI, C=IN')"
  signing_out="$(ASTRA_KEYSTORE_BASE64="$B64" ASTRA_KEYSTORE_PASSWORD=testpass ASTRA_KEY_PASSWORD=testpass \
    bash "$ROOT/scripts/check-signing-readiness.sh" 2>&1)"
  signing_status=0
  ASTRA_KEYSTORE_BASE64="$B64" ASTRA_KEYSTORE_PASSWORD=testpass ASTRA_KEY_PASSWORD=testpass \
    bash "$ROOT/scripts/check-signing-readiness.sh" >/dev/null 2>&1 || signing_status=$?
  check "a usable keystore passes and prints a fingerprint" 0 "$signing_status"
  check "the fingerprint line is present" yes "$(grep -q 'certificate SHA-256 fingerprint: [0-9A-F]' <<< "$signing_out" && echo yes || echo no)"
  check "the script never prints a password" no "$(grep -q 'testpass' <<< "$signing_out" && echo yes || echo no)"

  DEBUG_B64="$(make_key debug 'CN=Android Debug, O=Android, C=US')"
  debug_status=0
  ASTRA_KEYSTORE_BASE64="$DEBUG_B64" ASTRA_KEYSTORE_PASSWORD=testpass ASTRA_KEY_PASSWORD=testpass \
    bash "$ROOT/scripts/check-signing-readiness.sh" > "$TMP/debug.out" 2>&1 || debug_status=$?
  check "the Android debug certificate is rejected for production" 1 "$debug_status"
  check "the debug rejection names the debug key" yes "$(grep -q 'must never sign a production release' "$TMP/debug.out" && echo yes || echo no)"
else
  echo "SKIP  keytool is not available; keystore checks were not run."
fi

echo "-----"
if [[ "$FAILED" -ne 0 ]]; then echo "Readiness script test failed: $FAILED case(s)." >&2; exit 1; fi
echo "PASS Readiness scripts: blocked states, role claim, safe output and debug-key rejection verified."
