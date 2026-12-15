import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseAgentMemory, createSupabaseBackedAgentController } from "./supabase-agent-memory.js";

function makeClient() {
  const rows = new Map();
  const keyOf = (user, namespace, key) => [user, namespace, key].join(":");
  return {
    rows,
    async save(userId, entry) {
      const id = keyOf(userId, entry.namespace, entry.key);
      const row = { id, user_id: userId, namespace: entry.namespace, entry_key: entry.key, content: structuredClone(entry.value), tags: entry.tags, updated_at: "2026-12-15T00:00:00Z" };
      rows.set(id, row);
      return structuredClone(row);
    },
    async get(userId, { key, namespace }) {
      const row = rows.get(keyOf(userId, namespace, key));
      return row ? structuredClone(row) : null;
    },
    async search(userId, { namespace, query = "", limit = 10 }) {
      return [...rows.values()].filter(row => row.user_id === userId && row.namespace === namespace &&
        (!query || JSON.stringify(row.content).toLowerCase().includes(query.toLowerCase())))
        .slice(0, limit).map(row => structuredClone(row));
    },
    async remove(userId, id) {
      const row = rows.get(id);
      if (!row || row.user_id !== userId) return false;
      rows.delete(id);
      return true;
    }
  };
}

test("agent memory persists and retrieves only within the authenticated account namespace", async () => {
  const client = makeClient();
  const memory = createSupabaseAgentMemory({ client, userId: "user-a", hasConsent: async () => true });
  const saved = await memory.remember({ key: "project", namespace: "work", value: { name: "QUANTUM AI" }, tags: ["project"] });
  assert.equal(saved.key, "project");
  assert.deepEqual((await memory.recall({ key: "project", namespace: "work" })).value, { name: "QUANTUM AI" });
  assert.equal((await memory.search({ namespace: "work", query: "quantum" })).length, 1);
  const otherUser = createSupabaseAgentMemory({ client, userId: "user-b", hasConsent: async () => true });
  assert.equal(await otherUser.recall({ key: "project", namespace: "work" }), null);
  assert.equal(await memory.forget({ key: "project", namespace: "work" }), true);
  assert.equal(await memory.recall({ key: "project", namespace: "work" }), null);
});

test("agent memory writes fail closed when explicit cloud-memory consent is absent", async () => {
  let writes = 0;
  const client = makeClient();
  const guarded = { ...client, save: async (...args) => { writes++; return client.save(...args); } };
  const memory = createSupabaseAgentMemory({ client: guarded, userId: "user-a", hasConsent: async () => false });
  await assert.rejects(memory.remember({ key: "private", value: "secret" }), error => error.statusCode === 403);
  await assert.rejects(memory.forget({ key: "private" }), error => error.statusCode === 403);
  assert.equal(writes, 0);
});

test("agent memory requires a server-supplied identity and consent provider", () => {
  const client = makeClient();
  assert.throws(() => createSupabaseAgentMemory({ client, hasConsent: async () => true }), /userId/);
  assert.throws(() => createSupabaseAgentMemory({ client, userId: "user-a" }), /consent provider/);
});

test("AgentController can run against consent-gated persistent user memory", async () => {
  const client = makeClient();
  const controller = createSupabaseBackedAgentController({
    client, userId: "user-agent", hasConsent: async () => true
  });
  controller.registerAgent("memory_worker", async ({ task }, context) => {
    await context.memory.remember({ key: task.id, namespace: "agent_tasks", value: task.description });
    return (await context.memory.recall({ key: task.id, namespace: "agent_tasks" })).value;
  }, { capabilities: ["memory"] });
  const result = await controller.run([{
    id: "persistent-task", agent: "memory_worker", description: "stored in Supabase adapter",
    requiredCapabilities: ["memory"]
  }]);
  assert.equal(result.summary.completed, 1);
  assert.equal(result.tasks[0].result, "stored in Supabase adapter");
});
