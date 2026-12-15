import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createSupabaseMemory } from "./supabase-memory.js";

const enabled = process.env.RUN_SUPABASE_MEMORY_INTEGRATION === "1" &&
  Boolean(process.env.SUPABASE_URL) &&
  Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(process.env.SUPABASE_TEST_USER_ID || "");

test("real Supabase memory round-trips one opt-in user-scoped record", {
  skip: !enabled && "requires explicit RUN_SUPABASE_MEMORY_INTEGRATION=1 and a dedicated SUPABASE_TEST_USER_ID"
}, async () => {
  const client = createSupabaseMemory({
    url: process.env.SUPABASE_URL,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY
  });
  const userId = process.env.SUPABASE_TEST_USER_ID;
  const key = "ci-memory-" + randomUUID();
  const value = { suite: "supabase-memory-integration", marker: randomUUID() };
  let savedId = null;
  try {
    const saved = await client.save(userId, { key, namespace: "ci-integration", value, tags: ["ci"], consent: true });
    assert.ok(saved?.id);
    savedId = saved.id;
    assert.equal(saved.user_id, userId);
    const exact = await client.get(userId, { key, namespace: "ci-integration" });
    assert.equal(exact.id, saved.id);
    assert.deepEqual(exact.content, value);
    const found = await client.search(userId, { namespace: "ci-integration", query: value.marker, limit: 5 });
    assert.ok(found.some(row => row.id === saved.id));
    assert.equal(await client.remove(userId, saved.id), true);
    savedId = null;
    assert.equal(await client.get(userId, { key, namespace: "ci-integration" }), null);
  } finally {
    if (savedId) await client.remove(userId, savedId);
  }
});
