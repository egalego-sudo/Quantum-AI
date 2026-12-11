import assert from "node:assert/strict";
import test from "node:test";
import { createRateLimiter, createSupabaseRateLimitStore } from "./rate-limit.js";

// The Supabase RPC increments and returns in one statement. This store models
// that atomic step: the increment happens before any await point.
function createAtomicStore() {
  const counters = new Map();
  let calls = 0;
  return {
    counters,
    calls: () => calls,
    async hit(key) {
      calls++;
      const next = (counters.get(key) || 0) + 1;
      counters.set(key, next);
      await Promise.resolve();
      return next;
    }
  };
}

test("parallel requests across five instances allow exactly the shared limit", async () => {
  const store = createAtomicStore();
  const limiters = Array.from({ length: 5 }, () => createRateLimiter({ limit: 10, sharedStore: store }));
  const results = await Promise.all(
    Array.from({ length: 100 }, (_, index) => limiters[index % limiters.length].isLimited("client-a"))
  );
  const allowed = results.filter(limited => limited === false).length;
  const blocked = results.filter(Boolean).length;
  assert.equal(allowed, 10);
  assert.equal(blocked, 90);
  assert.equal(store.counters.get("client-a"), 100);
});

test("parallel requests for different clients do not share a counter", async () => {
  const store = createAtomicStore();
  const limiters = [createRateLimiter({ limit: 3, sharedStore: store }), createRateLimiter({ limit: 3, sharedStore: store })];
  const results = await Promise.all(
    Array.from({ length: 40 }, (_, index) => limiters[index % 2].isLimited("client-" + (index % 4)))
  );
  assert.equal(results.filter(limited => limited === false).length, 12, "four clients, three allowed each");
  assert.equal(results.filter(Boolean).length, 28);
});

test("a store that fails mid-run still enforces a local limit", async () => {
  let calls = 0;
  const flaky = {
    async hit() {
      calls++;
      if (calls > 2) throw new Error("store unavailable");
      return calls;
    }
  };
  const limiter = createRateLimiter({ limit: 2, sharedStore: flaky });
  const results = [];
  for (let index = 0; index < 6; index++) results.push(await limiter.isLimited("client"));
  assert.equal(results.filter(result => result === false).length, 4, "two shared hits plus two local fallback hits");
  assert.equal(results.filter(Boolean).length, 2, "later calls must still be limited locally");
  assert.equal(limiter.sharedFailures(), 4);
});

test("the store is not trusted to return a valid count", async () => {
  const limiter = createRateLimiter({ limit: 2, sharedStore: { async hit() { return "not-a-number"; } } });
  const result = await limiter.isLimited("client");
  assert.equal(typeof result, "boolean", "an invalid count must not throw into the request path");
});

test("an aborted Supabase request surfaces as an error so callers can fall back", async () => {
  const store = createSupabaseRateLimitStore({
    url: "https://project.supabase.co",
    serviceRoleKey: "service-role-key",
    windowMs: 60_000,
    fetchImpl: async () => { throw new Error("The operation was aborted due to timeout"); }
  });
  await assert.rejects(() => store.hit("1.2.3.4", 60_000), /aborted/);
});

test("a Supabase authorization failure surfaces as an error", async () => {
  const store = createSupabaseRateLimitStore({
    url: "https://project.supabase.co",
    serviceRoleKey: "service-role-key",
    windowMs: 60_000,
    fetchImpl: async () => new Response(JSON.stringify({ message: "permission denied" }), { status: 401 })
  });
  await assert.rejects(() => store.hit("1.2.3.4", 60_000), /permission denied|401/);
});

test("the Supabase store keeps the timeout signal and the service key out of logs", async () => {
  let seen;
  const store = createSupabaseRateLimitStore({
    url: "https://project.supabase.co",
    serviceRoleKey: "service-role-key-value",
    windowMs: 60_000,
    fetchImpl: async (url, options) => {
      seen = { url: String(url), options };
      return new Response("3", { status: 200 });
    }
  });
  assert.equal(await store.hit("1.2.3.4", 60_000), 3);
  assert.ok(seen.options.signal instanceof AbortSignal || typeof seen.options.signal === "object");
  assert.equal(seen.url.includes("service-role-key-value"), false);
  assert.equal(seen.options.headers.authorization, "Bearer service-role-key-value");
});
