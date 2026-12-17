import assert from "node:assert/strict";
import test from "node:test";
import { bearer, startBackend } from "./server-fixture.mjs";
import { startFakeSupabase } from "./testing/fake-supabase.mjs";
import { createSupabaseRateLimitStore } from "./rate-limit.js";

// Offline acceptance test for the shared rate limiter. It runs the real HTTP
// client, the real backend and the real limiter against a local server with the
// documented RPC contract, so no Supabase account or network is needed.
// The live-project test stays separate and still requires explicit opt-in.

test("Supabase store sends the documented RPC request and reads the count", async t => {
  const fake = await startFakeSupabase({ serviceRoleKey: "test-role-key" });
  t.after(() => fake.close());
  const store = createSupabaseRateLimitStore({
    url: fake.url + "/",
    serviceRoleKey: "test-role-key",
    windowMs: 60_000,
    allowInsecureLocalhost: true
  });
  const first = await store.hit("1.2.3.4:default", Date.UTC(2026, 11, 11, 10, 0, 30));
  const second = await store.hit("1.2.3.4:default", Date.UTC(2026, 11, 11, 10, 0, 45));
  assert.equal(first, 1);
  assert.equal(second, 2);
  const [call] = fake.calls();
  assert.equal(fake.calls().length, 2);
  assert.equal(call.key, "1.2.3.4:default");
  assert.equal(call.windowMs, 60_000);
  assert.equal(call.windowStart, "2026-12-11T10:00:00.000Z", "the window start must be floored to the window size");
});

test("Supabase store rejects a bad service-role key instead of trusting a count", async t => {
  const fake = await startFakeSupabase({ serviceRoleKey: "right-key" });
  t.after(() => fake.close());
  const store = createSupabaseRateLimitStore({ url: fake.url, serviceRoleKey: "wrong-key", allowInsecureLocalhost: true });
  await assert.rejects(() => store.hit("k", Date.now()), /HTTP 401/);
});

test("two backend instances share one Supabase limit with no live project", async t => {
  const fake = await startFakeSupabase({ serviceRoleKey: "local-service-role-key" });
  t.after(() => fake.close());
  const token = "7".repeat(64);
  const clientKey = "198.51.100.7";
  const common = {
    GROQ_API_KEY: "test-placeholder",
    APP_ACCESS_TOKENS: token,
    RATE_LIMIT_STORE: "supabase",
    NODE_ENV: "test",
    RATE_LIMIT_ALLOW_INSECURE_LOCALHOST: "true",
    SUPABASE_URL: fake.url,
    SUPABASE_SERVICE_ROLE_KEY: "local-service-role-key",
    // The test backend sits behind a local proxy; trust the header only from it.
    TRUST_PROXY_HEADERS: "true",
    TRUSTED_PROXY_IPS: "127.0.0.1",
    API_MAX_REQUESTS_PER_MINUTE: "2",
    API_MAX_EXPENSIVE_REQUESTS_PER_MINUTE: "2"
  };
  const first = await startBackend(t, common);
  const second = await startBackend(t, common);
  const call = instance => fetch(instance.base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": clientKey, ...bearer(token) },
    body: JSON.stringify({})
  });

  const statuses = [(await call(first)).status, (await call(second)).status, (await call(first)).status];
  assert.deepEqual(statuses.slice(0, 2), [400, 400], "both instances should allow the first two requests");
  assert.equal(statuses[2], 429, "the shared counter must reject the third request across instances");
  assert.ok(fake.calls().some(entry => entry.key.startsWith("expensive:")), "the shared store must receive the request-class key");

  const other = await fetch(second.base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10", ...bearer(token) },
    body: JSON.stringify({})
  });
  assert.equal(other.status, 400, "a different client key must keep its own quota");
});

test("a dead shared store falls back to the local limiter", async t => {
  const port = 9; // discard port: nothing listens here
  const token = "8".repeat(64);
  const clientKey = "192.0.2.44";
  const backend = await startBackend(t, {
    GROQ_API_KEY: "test-placeholder",
    APP_ACCESS_TOKENS: token,
    RATE_LIMIT_STORE: "supabase",
    NODE_ENV: "test",
    RATE_LIMIT_ALLOW_INSECURE_LOCALHOST: "true",
    SUPABASE_URL: "http://127.0.0.1:" + port,
    SUPABASE_SERVICE_ROLE_KEY: "unused",
    TRUST_PROXY_HEADERS: "true",
    TRUSTED_PROXY_IPS: "127.0.0.1",
    API_MAX_REQUESTS_PER_MINUTE: "2",
    API_MAX_EXPENSIVE_REQUESTS_PER_MINUTE: "2"
  });
  const call = () => fetch(backend.base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": clientKey, ...bearer(token) },
    body: JSON.stringify({})
  });
  const statuses = [(await call()).status, (await call()).status, (await call()).status];
  assert.deepEqual(statuses, [400, 400, 429], "the local counter must still enforce the limit when the store is down");
});
