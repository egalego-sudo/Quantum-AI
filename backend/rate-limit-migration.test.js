import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("./migrations/002_api_rate_limits.sql", import.meta.url), "utf8");
const client = await readFile(new URL("./rate-limit.js", import.meta.url), "utf8");

test("the migration creates the counter table and the atomic upsert function", () => {
  assert.match(sql, /create table if not exists public\.api_rate_limit_counters/i);
  assert.match(sql, /primary key \(client_key, window_start\)/i);
  assert.match(sql, /create or replace function public\.quantum_rate_limit_hit/i);
  assert.match(sql, /insert into public\.api_rate_limit_counters[\s\S]*on conflict \(client_key, window_start\)[\s\S]*do update set hits = public\.api_rate_limit_counters\.hits \+ 1/i,
    "the increment must be one atomic upsert");
  assert.match(sql, /returning hits into current_hits/i);
  assert.match(sql, /return current_hits/i);
});

test("the migration bounds inputs and removes old windows", () => {
  assert.match(sql, /length\(p_key\) > 200/i);
  assert.match(sql, /p_window_ms < 1000 or p_window_ms > 3600000/i);
  assert.match(sql, /delete from public\.api_rate_limit_counters/i);
});

test("the function is restricted to the service role", () => {
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = public/i);
  assert.match(sql, /revoke all on function public\.quantum_rate_limit_hit[^;]*from public/i);
  assert.match(sql, /revoke all on table public\.api_rate_limit_counters from anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.quantum_rate_limit_hit[^;]*to service_role/i);
});

test("the backend client calls the same function and sends no secret in the body", () => {
  assert.match(client, /\/rest\/v1\/rpc\/quantum_rate_limit_hit/);
  assert.match(client, /p_key: String\(key\)\.slice\(0, 200\)/);
  assert.match(client, /p_window_start/);
  assert.match(client, /p_window_ms/);
  const bodyLine = client.split("\n").find(line => line.includes("body: JSON.stringify"));
  assert.ok(bodyLine);
  assert.doesNotMatch(client, /p_key:[^}]*serviceRoleKey/);
});

test("the migration file contains no credentials", () => {
  assert.doesNotMatch(sql, /(apikey|bearer|service_role_key|password)\s*=\s*['"][^'"]+['"]/i);
});
