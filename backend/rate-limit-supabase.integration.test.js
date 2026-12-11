import assert from "node:assert/strict";
import test from "node:test";
import { bearer, startBackend } from "./server-fixture.mjs";

// Live check for RATE_LIMIT_STORE=supabase. It needs a real Supabase project
// with migrations/002_api_rate_limits.sql applied. Without explicit opt-in it
// skips, so normal CI and local runs never touch an external service.
const enabled = process.env.RUN_SUPABASE_INTEGRATION === "1" &&
  Boolean(process.env.SUPABASE_URL) &&
  Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

test("two backend instances share one Supabase rate limit", { skip: !enabled && "set RUN_SUPABASE_INTEGRATION=1 with Supabase credentials" }, async t => {
  const token = "5".repeat(64);
  const windowKey = "quantum-it-" + Date.now();
  const common = {
    GROQ_API_KEY: "test-placeholder",
    APP_ACCESS_TOKENS: token,
    RATE_LIMIT_STORE: "supabase",
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    // The backend in this test runs behind the local test client only.
    TRUST_PROXY_HEADERS: "true",
    TRUSTED_PROXY_IPS: "127.0.0.1",
    API_MAX_REQUESTS_PER_MINUTE: "2",
    API_MAX_EXPENSIVE_REQUESTS_PER_MINUTE: "2"
  };
  const first = await startBackend(t, common);
  const second = await startBackend(t, common);
  const call = (instance) => fetch(instance.base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": windowKey, ...bearer(token) },
    body: JSON.stringify({})
  });

  // Instance A and instance B alternate; the third request must be rejected.
  const statuses = [(await call(first)).status, (await call(second)).status, (await call(first)).status];
  assert.deepEqual(statuses.slice(0, 2), [400, 400], "both instances should allow the first two requests");
  assert.equal(statuses[2], 429, "the shared counter must reject the third request across instances");

  // A different client key is unaffected.
  const other = await fetch(second.base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": windowKey + "-other", ...bearer(token) },
    body: JSON.stringify({})
  });
  assert.equal(other.status, 400);
});
