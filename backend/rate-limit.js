// Shared request limiter for QUANTUM AI.
//
// The per-process counter is always present. When a shared store is configured
// (RATE_LIMIT_STORE=supabase), every hit is counted through PostgreSQL so
// several backend instances enforce one limit. A store error falls back to the
// local counter instead of blocking traffic.

export function createRateLimiter({
  limit,
  windowMs = 60_000,
  maxClients = 10_000,
  sharedStore = null,
  now = Date.now
} = {}) {
  const safeLimit = Math.min(1_000, Math.max(1, Math.floor(Number(limit) || 20)));
  const local = new Map();

  function prune(currentTime) {
    for (const [key, timestamps] of local) {
      if (!timestamps.length || currentTime - timestamps[timestamps.length - 1] >= windowMs) local.delete(key);
      if (local.size <= maxClients) break;
    }
    while (local.size > maxClients) local.delete(local.keys().next().value);
  }

  function countLocal(key, currentTime) {
    const recent = (local.get(key) || []).filter(timestamp => currentTime - timestamp < windowMs);
    recent.push(currentTime);
    local.set(key, recent);
    if (local.size > maxClients) prune(currentTime);
    return recent.length;
  }

  async function hitsFor(key, currentTime) {
    if (sharedStore) {
      try {
        const shared = await sharedStore.hit(key, currentTime);
        if (Number.isFinite(shared)) return shared;
      } catch {
        // A shared-store outage must not take the API down.
      }
    }
    return countLocal(key, currentTime);
  }

  return {
    limit: safeLimit,
    windowMs,
    trackedClients: () => local.size,
    async isLimited(key) {
      const currentTime = now();
      return (await hitsFor(key, currentTime)) > safeLimit;
    }
  };
}

export function createSupabaseRateLimitStore({
  url,
  serviceRoleKey,
  windowMs = 60_000,
  fetchImpl = fetch,
  timeoutMs = 3_000
} = {}) {
  if (!url || !serviceRoleKey) return null;
  const endpoint = String(url).replace(/\/+$/, "") + "/rest/v1/rpc/quantum_rate_limit_hit";
  return {
    async hit(key, currentTime) {
      const windowStart = new Date(Math.floor(currentTime / windowMs) * windowMs).toISOString();
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          apikey: serviceRoleKey,
          authorization: "Bearer " + serviceRoleKey
        },
        body: JSON.stringify({
          p_key: String(key).slice(0, 200),
          p_window_start: windowStart,
          p_window_ms: windowMs
        }),
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!response.ok) throw new Error("Shared rate-limit store returned HTTP " + response.status);
      const payload = await response.json();
      const value = Array.isArray(payload)
        ? (payload[0] && typeof payload[0] === "object" ? Object.values(payload[0])[0] : payload[0])
        : payload;
      const count = Number(value);
      if (!Number.isFinite(count)) throw new Error("Shared rate-limit store returned an invalid count");
      return count;
    }
  };
}

export function createRateLimitStoreFromEnv(env = process.env, options = {}) {
  const mode = String(env.RATE_LIMIT_STORE || "").trim().toLowerCase();
  if (mode !== "supabase") return { mode: "memory", store: null };
  const store = createSupabaseRateLimitStore({
    url: env.SUPABASE_URL,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    windowMs: options.windowMs || 60_000
  });
  if (!store) {
    console.warn("RATE_LIMIT_STORE=supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY; using the per-process limiter.");
    return { mode: "memory", store: null };
  }
  return { mode: "supabase", store };
}
