#!/usr/bin/env bash
set -euo pipefail

: "\${GITHUB_ACTIONS:?This integration test must run inside GitHub Actions.}"
: "\${QUANTUM_AI_ENV:?The test environment must be explicit.}"
: "\${DATABASE_URL:?A disposable test database URL is required.}"

test "$GITHUB_ACTIONS" = "true"
test "$QUANTUM_AI_ENV" = "test"
test "$DATABASE_URL" = "postgresql://quantum_ai_test:quantum_ai_test_only@localhost:5432/quantum_ai_test"
test "$(psql "$DATABASE_URL" -Atqc 'select current_database()')" = "quantum_ai_test"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
create table public.user_memory_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  namespace text not null default 'default',
  entry_key text not null,
  content jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}'::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
SQL

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/phase2/migrations/003_memory_pins.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/phase2/migrations/004_memory_pin_limit.sql

user_a="11111111-1111-4111-8111-111111111111"
user_b="22222222-2222-4222-8222-222222222222"

# Commit 19 initial pins so the following two independent sessions race for slot 20.
for i in $(seq 1 19); do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c \
    "insert into public.user_memory_entries (user_id, entry_key, pinned) values ('$user_a', 'seed-$i', true)" >/dev/null
done

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c \
  "insert into public.user_memory_entries (user_id, entry_key, pinned) values ('$user_a', 'concurrent-a', true)" \
  >"$tmp/a.log" 2>&1 &
pid_a=$!
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c \
  "insert into public.user_memory_entries (user_id, entry_key, pinned) values ('$user_a', 'concurrent-b', true)" \
  >"$tmp/b.log" 2>&1 &
pid_b=$!

set +e
wait "$pid_a"; status_a=$?
wait "$pid_b"; status_b=$?
set -e

if [ "$status_a" -eq 0 ] && [ "$status_b" -eq 0 ]; then
  echo "Both concurrent pin requests succeeded; the per-user cap was exceeded." >&2
  exit 1
fi
if [ "$status_a" -ne 0 ] && [ "$status_b" -ne 0 ]; then
  echo "Both concurrent pin requests failed; expected exactly one success." >&2
  cat "$tmp/a.log" "$tmp/b.log" >&2
  exit 1
fi
if [ "$status_a" -ne 0 ]; then
  grep -q "PIN_LIMIT_REACHED" "$tmp/a.log"
else
  grep -q "PIN_LIMIT_REACHED" "$tmp/b.log"
fi

count_a="$(psql "$DATABASE_URL" -Atqc "select count(*) from public.user_memory_entries where user_id='$user_a' and pinned")"
test "$count_a" = "20"

# A 21st pin must fail specifically with SQLSTATE 54000.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<SQL
DO \$test\$
BEGIN
  BEGIN
    INSERT INTO public.user_memory_entries (user_id, entry_key, pinned)
    VALUES ('$user_a', 'must-be-rejected', true);
    RAISE EXCEPTION 'Expected the 21st pin to be rejected.';
  EXCEPTION WHEN SQLSTATE '54000' THEN
    NULL;
  END;
END
\$test\$;
SQL

# Unpinning clears pinned_at and frees a slot.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c \
  "update public.user_memory_entries set pinned=false where user_id='$user_a' and entry_key='seed-1'" >/dev/null
null_pin_time="$(psql "$DATABASE_URL" -Atqc "select (pinned_at is null)::text from public.user_memory_entries where user_id='$user_a' and entry_key='seed-1'")"
test "$null_pin_time" = "true"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c \
  "insert into public.user_memory_entries (user_id, entry_key, pinned) values ('$user_a', 'replacement', true)" >/dev/null

# A different user receives an independent limit.
for i in $(seq 1 20); do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c \
    "insert into public.user_memory_entries (user_id, entry_key, pinned) values ('$user_b', 'user-b-$i', true)" >/dev/null
done

count_a="$(psql "$DATABASE_URL" -Atqc "select count(*) from public.user_memory_entries where user_id='$user_a' and pinned")"
count_b="$(psql "$DATABASE_URL" -Atqc "select count(*) from public.user_memory_entries where user_id='$user_b' and pinned")"
test "$count_a" = "20"
test "$count_b" = "20"

echo "PASS: migrations 003/004, SQLSTATE 54000, 20-pin cap, concurrent serialization, unpin timestamp, and per-user isolation."
