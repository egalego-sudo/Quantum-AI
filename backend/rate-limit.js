import { createHash, randomUUID } from "node:crypto";

const WINDOW_MS = 60_000;
const MAX_LOCAL_KEYS = 20_000;
const SLIDING_WINDOW_SCRIPT = [
  "redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1] - ARGV[2])",
  "local count = redis.call('ZCARD', KEYS[1])",
  "if count >= tonumber(ARGV[3]) then return 0 end",
  "redis.call('ZADD', KEYS[1], ARGV[1], ARGV[4])",
  "redis.call('PEXPIRE', KEYS[1], ARGV[2])",
  "return 1"
].join("\n");

export class RateLimitStoreError extends Error {
  constructor(message = "Shared rate-limit store is unavailable.") {
    super(message);
    this.name = "RateLimitStoreError";
    this.statusCode = 503;
  }
}

function digestKey(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export function rateLimitProfile(pathname, defaultLimit = 20) {
  if (pathname === "/v1/research") return { name: "research", ipLimit: 4, userLimit: 8 };
  if (pathname === "/v1/quantum/demo") return { name: "quantum-submit", ipLimit: 2, userLimit: 3 };
  if (pathname.startsWith("/v1/quantum/")) return { name: "quantum-read", ipLimit: 12, userLimit: 24 };
  if (pathname.startsWith("/v1/agent/")) return { name: "agent", ipLimit: 30, userLimit: 40 };
  if (pathname.startsWith("/v1/auth/")) return { name: "auth", ipLimit: 8, userLimit: 8 };
  if (pathname.startsWith("/v1/memory")) return { name: "memory", ipLimit: 20, userLimit: 30 };
  if (pathname === "/v1/generate" || pathname === "/v1/analyze") {
    return { name: "generation", ipLimit: defaultLimit, userLimit: Math.min(60, defaultLimit * 3) };
  }
  return { name: "default", ipLimit: defaultLimit, userLimit: Math.min(60, defaultLimit * 3) };
}

export function createRateLimiter({
  redisUrl = "",
  redisToken = "",
  fetchImpl = globalThis.fetch,
  clock = () => Date.now(),
  id = randomUUID,
  maxLocalKeys = MAX_LOCAL_KEYS
} = {}) {
  const endpoint = String(redisUrl).trim().replace(/\/+$/, "");
  const token = String(redisToken).trim();
  const distributed = Boolean(endpoint || token);
  if (distributed && (!endpoint || !token || !/^https:\/\//i.test(endpoint))) {
    throw new Error("Configure both RATE_LIMIT_REDIS_REST_URL (HTTPS) and RATE_LIMIT_REDIS_REST_TOKEN.");
  }
  if (distributed && typeof fetchImpl !== "function") {
    throw new Error("Fetch is required for the shared rate-limit store.");
  }
  const localWindows = new Map();

  async function consume({ key, limit, windowMs = WINDOW_MS }) {
    const safeLimit = Math.max(1, Math.floor(Number(limit) || 1));
    const safeWindow = Math.max(1_000, Math.floor(Number(windowMs) || WINDOW_MS));
    const storageKey = "quantum:rate-limit:" + digestKey(key);

    if (distributed) {
      let response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: { authorization: "Bearer " + token, "content-type": "application/json" },
          body: JSON.stringify(["EVAL", SLIDING_WINDOW_SCRIPT, "1", storageKey, String(clock()), String(safeWindow), String(safeLimit), String(id())]),
          redirect: "error",
          signal: AbortSignal.timeout(5_000)
        });
      } catch {
        throw new RateLimitStoreError();
      }
      if (!response.ok) throw new RateLimitStoreError();
      let payload;
      try { payload = await response.json(); } catch { throw new RateLimitStoreError(); }
      if (payload?.error || ![0, 1].includes(Number(payload?.result))) throw new RateLimitStoreError();
      return { allowed: Number(payload.result) === 1, backend: "shared" };
    }

    const now = clock();
    const recent = (localWindows.get(storageKey) || []).filter(timestamp => now - timestamp < safeWindow);
    if (recent.length >= safeLimit) {
      localWindows.set(storageKey, recent);
      return { allowed: false, backend: "process-local" };
    }
    recent.push(now);
    localWindows.set(storageKey, recent);
    if (localWindows.size > maxLocalKeys) {
      for (const [storedKey, timestamps] of localWindows) {
        if (!timestamps.length || now - timestamps[timestamps.length - 1] >= safeWindow) localWindows.delete(storedKey);
        if (localWindows.size <= maxLocalKeys) break;
      }
      while (localWindows.size > maxLocalKeys) localWindows.delete(localWindows.keys().next().value);
    }
    return { allowed: true, backend: "process-local" };
  }
  return Object.freeze({ consume, mode: distributed ? "shared" : "process-local" });
}
