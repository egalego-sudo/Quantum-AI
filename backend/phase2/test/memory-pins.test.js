import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createMemoryPins } from "../src/memory-pins.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ENTRY_ID = "22222222-2222-4222-8222-222222222222";

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

test("memory pins rejects HTTPS URLs with paths, queries, or fragments", async () => {
  for (const url of ["https://quantum-test.invalid/path", "https://quantum-test.invalid?x=1", "https://quantum-test.invalid#fragment", "https://user:pass@quantum-test.invalid"]) {
    const client = createMemoryPins({ url, serviceRoleKey: "test-only", fetchImpl: async () => { throw new Error("must not fetch"); } });
    await assert.rejects(client.get(USER_ID, ENTRY_ID), error => error.statusCode === 503);
  }
});

test("database-enforced pin-limit SQLSTATE maps to HTTP 429", async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const parsed = new URL(url);
    calls.push({ url: parsed, method: options.method ?? "GET" });

    if (options.method === "PATCH") {
      return jsonResponse({
        code: "54000",
        message: "A user may pin at most 20 memory entries.",
        details: "PIN_LIMIT_REACHED"
      }, 400);
    }

    if (parsed.searchParams.get("select") === "id,pinned") {
      return jsonResponse([{ id: ENTRY_ID, pinned: false }]);
    }
    if (parsed.searchParams.get("pinned") === "eq.true") {
      return jsonResponse([]);
    }
    throw new Error("Unexpected fake PostgREST request.");
  };

  const pins = createMemoryPins({
    url: "https://quantum-test.invalid",
    serviceRoleKey: "test-only-not-a-real-secret",
    fetchImpl,
    retries: 0
  });

  await assert.rejects(
    pins.pin(USER_ID, ENTRY_ID),
    error => error.statusCode === 429 && error.message === "Pinned limit reached."
  );

  assert.equal(calls.length, 3);
  assert.ok(calls.every(call =>
    call.url.searchParams.get("user_id") === "eq." + USER_ID
  ));
  assert.equal(calls[2].method, "PATCH");
});

test("pin client refuses non-HTTPS endpoints before making a request", async () => {
  let calls = 0;
  const pins = createMemoryPins({
    url: "http://quantum-test.invalid",
    serviceRoleKey: "test-only-not-a-real-secret",
    fetchImpl: async () => { calls++; return jsonResponse([]); },
    retries: 0
  });
  await assert.rejects(pins.get(USER_ID, ENTRY_ID), error => error.statusCode === 503);
  assert.equal(calls, 0);
});

test("pin-limit migration is additive and uses a per-user transaction lock", async () => {
  const sql = await readFile(
    new URL("../migrations/004_memory_pin_limit.sql", import.meta.url),
    "utf8"
  );

  assert.match(sql, /pg_advisory_xact_lock/);
  assert.ok(sql.includes("pinned_count >= 20"));
  assert.ok(sql.includes("using errcode = '54000'"));
  assert.match(sql, /before insert or update of pinned, user_id/i);
  assert.doesNotMatch(sql, /\b(drop\s+table|truncate\s+|delete\s+from)\b/i);
});
