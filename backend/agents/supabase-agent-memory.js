import { AgentController } from "./agent-engine.js";

function mapEntry(entry) {
  return {
    id: entry.id,
    key: entry.entry_key,
    namespace: entry.namespace,
    value: entry.content,
    tags: Array.isArray(entry.tags) ? entry.tags : [],
    updatedAt: entry.updated_at || entry.created_at || ""
  };
}

/**
 * Async persistent-memory adapter for AgentController.
 * The host must inject the authenticated account ID and a live consent check.
 * Agent handlers using this adapter must await remember/forget operations.
 */
export function createSupabaseAgentMemory({ client, userId, hasConsent } = {}) {
  if (!client || typeof client.save !== "function" || typeof client.get !== "function" ||
      typeof client.search !== "function" || typeof client.remove !== "function") {
    throw new TypeError("A configured Supabase memory client is required.");
  }
  if (typeof userId !== "string" || !userId.trim()) throw new TypeError("Authenticated userId is required.");
  if (typeof hasConsent !== "function") throw new TypeError("A host consent provider is required.");

  async function assertConsent() {
    if (await hasConsent(userId) !== true) {
      const error = new Error("Explicit cloud-memory opt-in is required for agent memory writes.");
      error.statusCode = 403;
      throw error;
    }
  }

  const searchMemory = async ({ namespace = "agents", query = "", limit = 10 } = {}) => {
    const rows = await client.search(userId, { namespace, query, limit });
    return rows.map(mapEntry);
  };

  return Object.freeze({
    persistent: true,
    async remember({ key, value, namespace = "agents", tags = [] } = {}) {
      await assertConsent();
      const row = await client.save(userId, { key, value, namespace, tags, consent: true });
      return row ? mapEntry(row) : null;
    },
    async recall({ key, namespace = "agents" } = {}) {
      const row = await client.get(userId, { key, namespace });
      return row ? mapEntry(row) : null;
    },
    async search(options = {}) {
      return await searchMemory(options);
    },
    async searchText(options = {}) {
      return await searchMemory(options);
    },
    async forget({ key, namespace = "agents" } = {}) {
      await assertConsent();
      const row = await client.get(userId, { key, namespace });
      return row ? client.remove(userId, row.id) : false;
    },
    async snapshot({ namespace = "agents", limit = 20 } = {}) {
      return await searchMemory({ namespace, limit });
    }
  });
}

/** Creates an AgentController whose memory is bound to one authenticated user. */
export function createSupabaseBackedAgentController({
  client, userId, hasConsent, ...controllerOptions
} = {}) {
  const memory = createSupabaseAgentMemory({ client, userId, hasConsent });
  return new AgentController({ ...controllerOptions, memory });
}
