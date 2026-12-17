import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { searchAll } from "../src/memory-search.js";
import { createMemoryService } from "../src/memory-service.js";
import { lintSql } from "../src/sql-lint.js";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const ENTRY = "33333333-3333-4333-8333-333333333333";

function response(rows, status = 200) {
  return new Response(JSON.stringify(rows), { status, headers: { "content-type": "application/json" } });
}

test("memory search paginates with a hard user scope and optional namespace", async () => {
  const calls = [];
  const fetchImpl = async url => {
    const parsed = new URL(url);
    calls.push(parsed);
    const offset = Number(parsed.searchParams.get("offset"));
    if (offset === 0) return response(Array.from({ length: 2 }, (_, i) => ({
      id: ENTRY, user_id: USER_A, namespace: "work", entry_key: "alpha-" + i,
      content: { text: "alpha notes" }, tags: ["alpha"], updated_at: "2026-12-16T00:00:00Z"
    })));
    return response([{
      id: "44444444-4444-4444-8444-444444444444", user_id: USER_A,
      namespace: "work", entry_key: "project-alpha", content: { text: "details" },
      tags: ["alpha"], updated_at: "2026-12-15T00:00:00Z"
    }]);
  };
  const rows = await searchAll({
    url: "https://quantum-test.invalid",
    serviceRoleKey: "test-only-key",
    fetchImpl
  }, USER_A, { namespace: "work", query: "alpha", pageSize: 2, maxPages: 3, limit: 10 });
  assert.equal(rows.length, 3);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(url => url.searchParams.get("user_id") === "eq." + USER_A));
  assert.ok(calls.every(url => url.searchParams.get("namespace") === "eq.work"));
});

test("memory search rejects HTTPS URLs with embedded paths, query, or fragment", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return response([]); };
  for (const url of ["https://quantum-test.invalid/attacker", "https://quantum-test.invalid?x=1", "https://quantum-test.invalid#fragment", "https://user:pass@quantum-test.invalid"]) {
    await assert.rejects(searchAll({ url, serviceRoleKey: "test", fetchImpl }, USER_A), error => error.statusCode === 503);
  }
  assert.equal(calls, 0);
});

test("memory search rejects invalid identity and non-HTTPS endpoints before fetch", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return response([]); };
  await assert.rejects(
    searchAll({ url: "https://quantum-test.invalid", serviceRoleKey: "test", fetchImpl }, "not-a-uuid"),
    error => error.statusCode === 401
  );
  await assert.rejects(
    searchAll({ url: "http://quantum-test.invalid", serviceRoleKey: "test", fetchImpl }, USER_A),
    error => error.statusCode === 503
  );
  assert.equal(calls, 0);
});

test("memory service ignores forged user identity and uses authenticated identity", async () => {
  const calls = [];
  const service = createMemoryService({
    auth: { authenticate: async token => token === "valid" ? { id: USER_A } : null },
    memory: {
      save: async (userId, body) => { calls.push({ method: "save", userId, body }); return true; },
      search: async (userId, options) => { calls.push({ method: "search", userId, options }); return []; },
      remove: async (userId, id) => { calls.push({ method: "remove", userId, id }); return true; }
    },
    pins: {
      pin: async (userId, id) => { calls.push({ method: "pin", userId, id }); return true; },
      unpin: async (userId, id) => { calls.push({ method: "unpin", userId, id }); return true; },
      listPinned: async (userId, options) => { calls.push({ method: "listPinned", userId, options }); return []; },
      get: async (userId, id) => { calls.push({ method: "get", userId, id }); return null; }
    }
  });

  await service.save("valid", { key: "k", value: "v", user_id: USER_B, userId: USER_B });
  await service.search("valid", { query: "q", user_id: USER_B, userId: USER_B });
  await service.pin("valid", ENTRY);
  assert.equal(calls[0].userId, USER_A);
  assert.equal("user_id" in calls[0].body, false);
  assert.equal("userId" in calls[0].body, false);
  assert.equal(calls[1].userId, USER_A);
  assert.equal("user_id" in calls[1].options, false);
  assert.equal("userId" in calls[1].options, false);
  assert.equal(calls[2].userId, USER_A);
});

test("memory service fails closed when authentication is absent or invalid", async () => {
  const service = createMemoryService({
    auth: { authenticate: async () => null },
    memory: { save: async () => true, search: async () => [], remove: async () => true }
  });
  await assert.rejects(service.search("", {}), error => error.statusCode === 401);
  await assert.rejects(service.search("invalid", {}), error => error.statusCode === 401);
});

test("SQL lint detects destructive statements but ignores comments and quoted text", () => {
  assert.equal(lintSql("select 'drop table users' as note; -- delete from users\nselect 1;").ok, true);
  assert.equal(lintSql("drop table public.users;").ok, false);
  assert.equal(lintSql("truncate public.user_memory_entries;").ok, false);
  assert.equal(lintSql("delete from public.user_memory_entries;").ok, false);
  assert.equal(lintSql("select (1 + 2;").ok, false);
});

test("Phase 2 pin migrations contain no destructive row operations", async () => {
  const first = await readFile(new URL("../../phase2/migrations/003_memory_pins.sql", import.meta.url), "utf8");
  const second = await readFile(new URL("../../phase2/migrations/004_memory_pin_limit.sql", import.meta.url), "utf8");
  assert.equal(lintSql(first).ok, true);
  assert.equal(lintSql(second).ok, true);
});


test("memory service discards prototype-polluting client option keys", async () => {
 let captured;
 const service = createMemoryService({
  auth: { authenticate: async () => ({ id: USER_A }) },
  memory: {
   save: async (_userId, body) => { captured = body; return true; },
   search: async () => [], remove: async () => true
  }
 });
 const malicious = JSON.parse('{"key":"safe","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"prototype":{"polluted":true}}');
 await service.save("valid", malicious);
 assert.equal(Object.getPrototypeOf(captured), null);
 assert.equal(Object.hasOwn(captured, "__proto__"), false);
 assert.equal(Object.hasOwn(captured, "constructor"), false);
 assert.equal(Object.hasOwn(captured, "prototype"), false);
 assert.equal({}.polluted, undefined);
});
