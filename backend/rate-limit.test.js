import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyRequest,
  createRateLimiter,
  createRateLimitStoreFromEnv,
  createRouteRateLimiter,
  createSupabaseRateLimitStore
} from "./rate-limit.js";

test("blocks requests above the limit inside one window", async () => {
  let clock = 1_000;
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => clock });
  assert.equal(await limiter.isLimited("1.2.3.4"), false);
  assert.equal(await limiter.isLimited("1.2.3.4"), false);
  assert.equal(await limiter.isLimited("1.2.3.4"), true);
  clock += 60_000;
  assert.equal(await limiter.isLimited("1.2.3.4"), false, "a new window must reset the counter");
});

test("keeps separate counters per client", async () => {
  const limiter = createRateLimiter({ limit: 1, now: () => 5_000 });
  assert.equal(await limiter.isLimited("a"), false);
  assert.equal(await limiter.isLimited("a"), true);
  assert.equal(await limiter.isLimited("b"), false);
});

test("a shared store enforces one limit across two instances", async () => {
  const counters = new Map();
  const sharedStore = {
    async hit(key) {
      const next = (counters.get(key) || 0) + 1;
      counters.set(key, next);
      return next;
    }
  };
  const first = createRateLimiter({ limit: 2, sharedStore });
  const second = createRateLimiter({ limit: 2, sharedStore });
  assert.equal(await first.isLimited("client"), false);
  assert.equal(await second.isLimited("client"), false);
  assert.equal(await first.isLimited("client"), true, "the second instance must see the shared count");
});

test("a failing shared store falls back to the local counter", async () => {
  const sharedStore = { async hit() { throw new Error("store offline"); } };
  const limiter = createRateLimiter({ limit: 1, sharedStore });
  assert.equal(await limiter.isLimited("client"), false);
  assert.equal(await limiter.isLimited("client"), true);
});

test("the local counter stays bounded", async () => {
  const limiter = createRateLimiter({ limit: 5, maxClients: 3, now: () => 1 });
  for (const key of ["a", "b", "c", "d", "e"]) await limiter.isLimited(key);
  assert.ok(limiter.trackedClients() <= 3, "tracked clients must stay bounded");
});

test("Supabase store posts the bounded counter RPC", async () => {
  const calls = [];
  const store = createSupabaseRateLimitStore({
    url: "https://project.supabase.co/",
    serviceRoleKey: "service-role-key",
    windowMs: 60_000,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return { ok: true, status: 200, json: async () => 7 };
    }
  });
  assert.equal(await store.hit("1.2.3.4", 120_000), 7);
  assert.equal(calls[0].url, "https://project.supabase.co/rest/v1/rpc/quantum_rate_limit_hit");
  assert.match(calls[0].options.body, /"p_key":"1\.2\.3\.4"/);
  assert.match(calls[0].options.body, /"p_window_start":"1970-01-01T00:02:00\.000Z"/);
  assert.equal(calls[0].options.headers.authorization, "Bearer service-role-key");
});

test("Supabase store rejects an invalid count", async () => {
  const store = createSupabaseRateLimitStore({
    url: "https://project.supabase.co",
    serviceRoleKey: "service-role-key",
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ unexpected: "value" }) })
  });
  await assert.rejects(() => store.hit("client", 1), /invalid count/);
});

test("a route limiter keeps separate quotas for auth and default traffic", async () => {
  const limiter = createRouteRateLimiter({ limits: { auth: 1, default: 3 }, now: () => 1_000 });
  assert.equal(await limiter.isLimited("auth", "ip"), false);
  assert.equal(await limiter.isLimited("auth", "ip"), true);
  assert.equal(await limiter.isLimited("default", "ip"), false);
  assert.equal(await limiter.isLimited("unknown-class", "ip"), false);
});

test("shared-store keys carry the route class", async () => {
  const keys = [];
  const sharedStore = { async hit(key) { keys.push(key); return 1; } };
  const limiter = createRouteRateLimiter({ limits: { auth: 5, default: 5 }, sharedStore });
  await limiter.isLimited("auth", "1.2.3.4");
  await limiter.isLimited("default", "1.2.3.4");
  assert.deepEqual(keys, ["auth:1.2.3.4", "default:1.2.3.4"]);
});

test("concurrent requests cannot exceed the limit", async () => {
  const limiter = createRateLimiter({ limit: 5, now: () => 42 });
  const results = await Promise.all(Array.from({ length: 50 }, () => limiter.isLimited("client")));
  assert.equal(results.filter(limited => limited === false).length, 5);
  assert.equal(results.filter(Boolean).length, 45);
});

test("shared failures are counted while the local limit still applies", async () => {
  const sharedStore = { async hit() { throw new Error("offline"); } };
  const limiter = createRouteRateLimiter({ limits: { default: 1 }, sharedStore });
  assert.equal(await limiter.isLimited("default", "a"), false);
  assert.equal(await limiter.isLimited("default", "a"), true);
  assert.ok(limiter.sharedFailures() >= 2);
  assert.equal(limiter.degraded(), true, "a failed shared store must report degraded protection");
});

test("a shared-store outage is reported once per limiter, not silently", async () => {
  let reports = 0;
  const sharedStore = { async hit() { throw new Error("offline"); } };
  const limiter = createRouteRateLimiter({
    limits: { auth: 5, default: 5 },
    sharedStore,
    onSharedFailure: () => { reports += 1; }
  });
  await limiter.isLimited("auth", "a");
  await limiter.isLimited("default", "a");
  await limiter.isLimited("auth", "a");
  assert.equal(reports, 1, "the outage must be logged once, not for every request");
  assert.equal(limiter.degraded(), true);
});

test("a shared store that returns a non-number is treated as a failure", async () => {
  let reports = 0;
  const sharedStore = { async hit() { return "unexpected"; } };
  const limiter = createRateLimiter({ limit: 1, sharedStore, onSharedFailure: () => { reports += 1; } });
  assert.equal(await limiter.isLimited("client"), false);
  assert.equal(await limiter.isLimited("client"), true, "the local counter must still apply");
  assert.equal(reports, 1);
  assert.equal(limiter.degraded(), true);
});

test("a healthy limiter is not degraded", async () => {
  const sharedStore = { async hit() { return 1; } };
  const limiter = createRateLimiter({ limit: 5, sharedStore });
  await limiter.isLimited("client");
  assert.equal(limiter.degraded(), false);
});

test("request classes match the documented routes", () => {
  assert.equal(classifyRequest("/v1/auth/login"), "auth");
  assert.equal(classifyRequest("/v1/generate"), "expensive");
  assert.equal(classifyRequest("/v1/research"), "expensive");
  assert.equal(classifyRequest("/v1/agent/plan"), "task");
  assert.equal(classifyRequest("/v1/memory"), "task");
  assert.equal(classifyRequest("/health"), "default");
});

test("the store from env is opt-in and fails back to memory", () => {
  assert.deepEqual(createRateLimitStoreFromEnv({}), { mode: "memory", store: null });
  assert.equal(createRateLimitStoreFromEnv({ RATE_LIMIT_STORE: "supabase" }).mode, "memory");
  assert.equal(createRateLimitStoreFromEnv({
    RATE_LIMIT_STORE: "supabase",
    SUPABASE_URL: "https://project.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-key"
  }).mode, "supabase");
});

test("Supabase rate-limit store refuses insecure or credential-bearing endpoints",()=>{assert.equal(createSupabaseRateLimitStore({url:"http://project.supabase.co",serviceRoleKey:"test-key"}),null);assert.equal(createSupabaseRateLimitStore({url:"https://user:pass@project.supabase.co",serviceRoleKey:"test-key"}),null);assert.equal(createSupabaseRateLimitStore({url:"https://project.supabase.co/path",serviceRoleKey:"test-key"}),null);});

test("loopback HTTP is opt-in and only available in explicit test mode",()=>{const base={RATE_LIMIT_STORE:"supabase",SUPABASE_URL:"http://127.0.0.1:54321",SUPABASE_SERVICE_ROLE_KEY:"test-only"};assert.equal(createRateLimitStoreFromEnv(base).mode,"memory");assert.equal(createRateLimitStoreFromEnv({...base,NODE_ENV:"production",RATE_LIMIT_ALLOW_INSECURE_LOCALHOST:"true"}).mode,"memory");const testStore=createRateLimitStoreFromEnv({...base,NODE_ENV:"test",RATE_LIMIT_ALLOW_INSECURE_LOCALHOST:"true"});assert.equal(testStore.mode,"supabase");});
