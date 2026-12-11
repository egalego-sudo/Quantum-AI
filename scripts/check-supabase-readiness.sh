#!/usr/bin/env bash
# Safe readiness check for the live Supabase rate-limit verification.
# It never prints a key and never needs the network unless --live is given.
#   ./scripts/check-supabase-readiness.sh
#   ./scripts/check-supabase-readiness.sh --live
# Exit 0: configuration is valid. Exit 3: a credential or setting is missing.
# A valid configuration is not a live PASS; only --live runs the real test.
set -Eeuo pipefail

LIVE=0
for arg in "$@"; do
  case "$arg" in
    --live) LIVE=1 ;;
    --help|-h) echo "Usage: $0 [--live]"; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BLOCKERS=0
pass() { echo "PASS     $1"; }
fail() { echo "FAIL     $1"; BLOCKERS=$((BLOCKERS + 1)); }
blocked() { echo "BLOCKED  $1"; BLOCKERS=$((BLOCKERS + 1)); }

MODE="${RATE_LIMIT_STORE:-}"
URL="${SUPABASE_URL:-}"
KEY="${SUPABASE_SERVICE_ROLE_KEY:-}"

if [[ "$MODE" == "supabase" ]]; then
  pass "RATE_LIMIT_STORE=supabase"
else
  blocked "RATE_LIMIT_STORE is '${MODE:-unset}'; set it to supabase for the shared limiter"
fi

if [[ -z "$URL" ]]; then
  blocked "SUPABASE_URL is not set"
elif [[ ! "$URL" =~ ^https://[A-Za-z0-9.-]+\.supabase\.co/?$ ]]; then
  fail "SUPABASE_URL must be an https://<project>.supabase.co URL"
else
  pass "SUPABASE_URL has the expected project URL shape"
fi

if [[ -z "$KEY" ]]; then
  blocked "SUPABASE_SERVICE_ROLE_KEY is not set"
elif [[ "$KEY" != *.*.* ]]; then
  fail "SUPABASE_SERVICE_ROLE_KEY is not a JWT-shaped service-role key"
else
  pass "SUPABASE_SERVICE_ROLE_KEY is present (value not shown)"
  # Read only the role claim. The signature and the key stay unprinted.
  PAYLOAD_SEG="$(printf '%s' "$KEY" | cut -d. -f2)"
  case $(( ${#PAYLOAD_SEG} % 4 )) in
    2) PAYLOAD_SEG="${PAYLOAD_SEG}==" ;;
    3) PAYLOAD_SEG="${PAYLOAD_SEG}=" ;;
  esac
  PAYLOAD_JSON="$(printf '%s' "$PAYLOAD_SEG" | tr '_-' '/+' | base64 -d 2>/dev/null || true)"
  KEY_ROLE="$(sed -n 's/.*"role"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' <<< "$PAYLOAD_JSON")"
  if [[ "$KEY_ROLE" == "service_role" ]]; then
    pass "the key role claim is service_role"
  elif [[ -n "$KEY_ROLE" ]]; then
    fail "the key role claim is '$KEY_ROLE', not service_role; the shared limiter needs the service-role key"
  else
    fail "the key payload has no readable role claim"
  fi
fi

MIGRATION="$ROOT/backend/migrations/002_api_rate_limits.sql"
if grep -q "create or replace function public.quantum_rate_limit_hit" "$MIGRATION" 2>/dev/null; then
  pass "migration 002 defines quantum_rate_limit_hit(text, timestamptz, integer)"
else
  fail "migration 002 is missing the rate-limit function"
fi

echo "-----"
if [[ "$BLOCKERS" -ne 0 ]]; then
  echo "Live Supabase verification is BLOCKED: $BLOCKERS missing or invalid item(s)."
  echo "The offline tests already run without credentials: node --test backend/rate-limit-supabase-local.test.js"
  exit 3
fi

echo "PASS  Live Supabase configuration looks valid."
if [[ "$LIVE" -eq 1 ]]; then
  echo "Running the opt-in live test against the configured project..."
  RUN_SUPABASE_INTEGRATION=1 node --test "$ROOT/backend/rate-limit-supabase.integration.test.js"
  echo "PASS  Live Supabase shared-limit test completed."
else
  echo "No live call was made. Run with --live to execute the real integration test."
fi
