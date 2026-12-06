import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const migrationPath = fileURLToPath(new URL("./migrations/001_user_profiles.sql", import.meta.url));

test("Supabase migration keeps account profiles bound to Auth users and server-controlled roles", async () => {
  const sql = (await readFile(migrationPath, "utf8")).toLowerCase();
  assert.match(sql, /id uuid primary key references auth\.users\(id\) on delete cascade/);
  assert.match(sql, /role text not null default 'user' check \(role in \('user', 'admin'\)\)/);
  assert.match(sql, /alter table public\.user_profiles enable row level security/);
  assert.match(sql, /using \(auth\.uid\(\) = id\)/);
  assert.match(sql, /revoke all on public\.user_profiles from anon, authenticated/);
  assert.match(sql, /grant select on public\.user_profiles to authenticated/);
  assert.match(sql, /grant all on public\.user_profiles to service_role/);
  assert.doesNotMatch(sql, /grant (?:insert|update|delete|all) on public\.user_profiles to authenticated/);
});

test("Supabase cloud memory is account-scoped, bounded, and unavailable to direct client table access", async () => {
  const sql = (await readFile(migrationPath, "utf8")).toLowerCase();
  assert.match(sql, /user_id uuid not null references public\.user_profiles\(id\) on delete cascade/);
  assert.match(sql, /unique \(user_id, namespace, entry_key\)/);
  assert.match(sql, /using \(auth\.uid\(\) = user_id\)/);
  assert.match(sql, /with check \(auth\.uid\(\) = user_id\)/);
  assert.match(sql, /revoke all on public\.user_memory_entries from anon, authenticated/);
  assert.match(sql, /grant all on public\.user_memory_entries to service_role/);
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /existing_count >= 100/);
  assert.match(sql, /pg_column_size\(new\.content\) > 32768/);
  assert.match(sql, /cardinality\(new\.tags\) > 20/);
});
