import assert from "node:assert/strict";
import test from "node:test";
import { bearer, startBackend } from "./server-fixture.mjs";

const LEGACY = "1".repeat(64);
const CURRENT = "2".repeat(64);
const NEXT = "3".repeat(64);
const PLACEHOLDER_KEY = "test-placeholder";

async function postGenerate(base, token) {
  return fetch(base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(token) },
    body: JSON.stringify({})
  });
}

test("legacy and modern tokens both authenticate during the migration window", async t => {
  const { base, logs } = await startBackend(t, {
    GROQ_API_KEY: PLACEHOLDER_KEY,
    APP_ACCESS_TOKEN: LEGACY,
    APP_ACCESS_TOKENS: CURRENT + "," + NEXT,
    ALLOW_LEGACY_APP_TOKEN: "true"
  });
  for (const token of [LEGACY, CURRENT, NEXT]) {
    const response = await postGenerate(base, token);
    assert.equal(response.status, 400, "a valid token must reach input validation");
  }
  const rejected = await postGenerate(base, "9".repeat(64));
  assert.equal(rejected.status, 401);
  const body = await rejected.text();
  assert.equal(body.includes(LEGACY) || body.includes(CURRENT) || body.includes(NEXT), false,
    "an error body must not echo configured tokens");
  const output = logs();
  assert.equal(output.includes(LEGACY) || output.includes(CURRENT) || output.includes(NEXT), false,
    "logs must not contain token values");
});

test("an expired legacy token stops working while modern tokens continue", async t => {
  const { base } = await startBackend(t, {
    GROQ_API_KEY: PLACEHOLDER_KEY,
    APP_ACCESS_TOKEN: LEGACY,
    APP_ACCESS_TOKENS: CURRENT,
    APP_ACCESS_TOKEN_EXPIRES_AT: "2020-01-01T00:00:00Z"
  });
  assert.equal((await postGenerate(base, LEGACY)).status, 401);
  assert.equal((await postGenerate(base, CURRENT)).status, 400);
});

test("ALLOW_LEGACY_APP_TOKEN=false disables the legacy token immediately", async t => {
  const { base } = await startBackend(t, {
    GROQ_API_KEY: PLACEHOLDER_KEY,
    APP_ACCESS_TOKEN: LEGACY,
    APP_ACCESS_TOKENS: CURRENT,
    ALLOW_LEGACY_APP_TOKEN: "false"
  });
  assert.equal((await postGenerate(base, LEGACY)).status, 401);
  assert.equal((await postGenerate(base, CURRENT)).status, 400);
});

test("a malformed legacy expiry disables the legacy token instead of keeping it active", async t => {
  const { base } = await startBackend(t, {
    GROQ_API_KEY: PLACEHOLDER_KEY,
    APP_ACCESS_TOKEN: LEGACY,
    APP_ACCESS_TOKENS: CURRENT,
    APP_ACCESS_TOKEN_EXPIRES_AT: "not-a-date"
  });
  assert.equal((await postGenerate(base, LEGACY)).status, 401, "an invalid expiry must fail closed");
  assert.equal((await postGenerate(base, CURRENT)).status, 400, "modern tokens must keep working");
});

test("a rotated-away token is rejected and the replacement still works", async t => {
  const { base } = await startBackend(t, {
    GROQ_API_KEY: PLACEHOLDER_KEY,
    APP_ACCESS_TOKENS: NEXT,
    ALLOW_LEGACY_APP_TOKEN: "false"
  });
  assert.equal((await postGenerate(base, CURRENT)).status, 401);
  assert.equal((await postGenerate(base, NEXT)).status, 400);
});

test("auth and expensive routes keep separate quotas on one client", async t => {
  const { base } = await startBackend(t, {
    GROQ_API_KEY: PLACEHOLDER_KEY,
    APP_ACCESS_TOKENS: CURRENT,
    API_MAX_AUTH_REQUESTS_PER_MINUTE: "2",
    API_MAX_EXPENSIVE_REQUESTS_PER_MINUTE: "4",
    API_MAX_REQUESTS_PER_MINUTE: "4"
  });
  const auth = () => fetch(base + "/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "user@example.com", password: "long-enough-password" })
  });
  assert.equal((await auth()).status, 503, "Supabase is not configured in this test");
  assert.equal((await auth()).status, 503);
  assert.equal((await auth()).status, 429, "the third auth request exceeds the auth quota");
  // The expensive route still has its own remaining quota.
  assert.equal((await postGenerate(base, CURRENT)).status, 400);
});
