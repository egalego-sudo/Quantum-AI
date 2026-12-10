import assert from "node:assert/strict";
import test from "node:test";
import {
  createRateLimiter,
  createRateLimitStoreFromEnv,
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

test("the store from env is opt-in and fails back to memory", () => {
  assert.deepEqual(createRateLimitStoreFromEnv({}), { mode: "memory", store: null });
  assert.equal(createRateLimitStoreFromEnv({ RATE_LIMIT_STORE: "supabase" }).mode, "memory");
  assert.equal(createRateLimitStoreFromEnv({
    RATE_LIMIT_STORE: "supabase",
    SUPABASE_URL: "https://project.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-key"
  }).mode, "supabase");
});
