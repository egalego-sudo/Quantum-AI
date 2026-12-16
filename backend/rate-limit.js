// Shared request limiter for QUANTUM AI.
//
// The per-process counter is always present. When a shared store is configured
// (RATE_LIMIT_STORE=supabase), every hit is counted through PostgreSQL so
// several backend instances enforce one limit. A store error falls back to the
// local counter instead of disabling protection or blocking traffic.

export function classifyRequest(pathname) {
  const path = String(pathname || "");
  if (path.startsWith("/v1/auth/")) return "auth";
  if (path === "/v1/generate" || path === "/v1/analyze" || path === "/v1/research") return "expensive";
  if (path.startsWith("/v1/agent/") || path.startsWith("/v1/quantum/") || path.startsWith("/v1/memory")) return "task";
  return "default";
}

export function createRateLimiter({
  limit,
  windowMs = 60_000,
  maxClients = 10_000,
  sharedStore = null,
  onSharedFailure = null,
  now = Date.now
} = {}) {
  const safeLimit = Math.min(1_000, Math.max(1, Math.floor(Number(limit) || 20)));
  const local = new Map();
  let sharedFailures = 0;

  function recordSharedFailure() {
    sharedFailures += 1;
    // Report the first failure only, so an outage does not flood the log. The
    // local counter still enforces this process's limit during the outage.
    if (sharedFailures === 1 && typeof onSharedFailure === "function") {
      onSharedFailure();
    }
  }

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
        recordSharedFailure();
      } catch {
        // A shared-store outage must not take the API down or remove the limit.
        recordSharedFailure();
      }
    }
    return countLocal(key, currentTime);
  }

  return {
    limit: safeLimit,
    windowMs,
    trackedClients: () => local.size,
    sharedFailures: () => sharedFailures,
    degraded: () => sharedFailures > 0,
    async isLimited(key) {
      const currentTime = now();
      return (await hitsFor(key, currentTime)) > safeLimit;
    }
  };
}

// One limiter per request class. The shared-store key carries the class name, so
// auth, model and task traffic never consume each other's quota.
export function createRouteRateLimiter({
  limits = {},
  windowMs = 60_000,
  maxClients = 10_000,
  sharedStore = null,
  onSharedFailure = null,
  now = Date.now
} = {}) {
  const limiters = new Map();
  let failureReported = false;
  const reportFailure = typeof onSharedFailure === "function"
    ? () => {
        if (failureReported) return;
        failureReported = true;
        onSharedFailure();
      }
    : null;
  for (const [name, limit] of Object.entries(limits)) {
    limiters.set(name, createRateLimiter({
      limit,
      windowMs,
      maxClients,
      now,
      onSharedFailure: reportFailure,
      sharedStore: sharedStore ? { hit: (key, at) => sharedStore.hit(name + ":" + key, at) } : null
    }));
  }
  const fallback = limiters.get("default") || [...limiters.values()][0] || null;
  return {
    limits: { ...limits },
    classes: () => [...limiters.keys()],
    sharedFailures: () => [...limiters.values()].reduce((total, limiter) => total + limiter.sharedFailures(), 0),
    degraded: () => [...limiters.values()].some(limiter => limiter.degraded()),
    async isLimited(routeClass, clientKey) {
      const limiter = limiters.get(routeClass) || fallback;
      if (!limiter) return false;
      return limiter.isLimited(clientKey);
    }
  };
}

export function createSupabaseRateLimitStore({
  url,
  serviceRoleKey,
  windowMs = 60_000,
  fetchImpl = fetch,
  timeoutMs = 3_000,
  allowInsecureLocalhost = false
} = {}) {
  if (!url || !serviceRoleKey) return null;
  let parsed;
  try { parsed = new URL(String(url)); } catch { return null; }
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
  const secureTransport = parsed.protocol === "https:" ||
    (allowInsecureLocalhost === true && parsed.protocol === "http:" && loopback);
  if (!secureTransport || parsed.username || parsed.password ||
      (parsed.pathname !== "" && parsed.pathname !== "/") || parsed.search || parsed.hash) return null;
  const endpoint = parsed.origin + "/rest/v1/rpc/quantum_rate_limit_hit";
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
    windowMs: options.windowMs || 60_000,
    allowInsecureLocalhost: env.NODE_ENV === "test" && env.RATE_LIMIT_ALLOW_INSECURE_LOCALHOST === "true"
  });
  if (!store) {
    console.warn("RATE_LIMIT_STORE=supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY; using the per-process limiter.");
    return { mode: "memory", store: null };
  }
  return { mode: "supabase", store };
}
