const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
}

function plainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail(400, label + " must be an object.");
  }
  return value;
}

function withoutClientIdentity(value) {
  const input = plainObject(value ?? {}, "options");
  const output = Object.create(null);
  for (const [key, item] of Object.entries(input)) {
    if (key === "user_id" || key === "userId" || key === "__proto__" || key === "constructor" || key === "prototype") continue;
    output[key] = item;
  }
  return output;
}

export function createMemoryService({ auth, memory, pins } = {}) {
  if (!auth || typeof auth.authenticate !== "function") {
    throw new TypeError("An authentication service with authenticate(token) is required.");
  }
  if (!memory || typeof memory.save !== "function" ||
      typeof memory.search !== "function" || typeof memory.remove !== "function") {
    throw new TypeError("A memory adapter with save, search and remove methods is required.");
  }

  async function authenticatedUserId(token) {
    if (typeof token !== "string" || !token.trim()) fail(401, "Authentication required.");
    const identity = await auth.authenticate(token);
    const userId = typeof identity === "string"
      ? identity
      : identity?.id ?? identity?.user?.id ?? identity?.userId;
    if (typeof userId !== "string" || !UUID.test(userId)) fail(401, "Authentication required.");
    return userId;
  }

  return Object.freeze({
    async save(token, body) {
      const userId = await authenticatedUserId(token);
      return memory.save(userId, withoutClientIdentity(body));
    },
    async search(token, options = {}) {
      const userId = await authenticatedUserId(token);
      return memory.search(userId, withoutClientIdentity(options));
    },
    async remove(token, id) {
      const userId = await authenticatedUserId(token);
      return memory.remove(userId, id);
    },
    async pin(token, id) {
      const userId = await authenticatedUserId(token);
      if (!pins || typeof pins.pin !== "function") fail(503, "Memory pins are not configured.");
      return pins.pin(userId, id);
    },
    async unpin(token, id) {
      const userId = await authenticatedUserId(token);
      if (!pins || typeof pins.unpin !== "function") fail(503, "Memory pins are not configured.");
      return pins.unpin(userId, id);
    },
    async listPinned(token, options = {}) {
      const userId = await authenticatedUserId(token);
      if (!pins || typeof pins.listPinned !== "function") fail(503, "Memory pins are not configured.");
      return pins.listPinned(userId, withoutClientIdentity(options));
    },
    async get(token, id) {
      const userId = await authenticatedUserId(token);
      if (!pins || typeof pins.get !== "function") fail(503, "Memory pins are not configured.");
      return pins.get(userId, id);
    }
  });
}
