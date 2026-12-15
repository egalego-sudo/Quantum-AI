import test from "node:test";
import assert from "node:assert/strict";
import { bearer, startBackend } from "./server-fixture.mjs";
import { assertSandboxTestEnvironment } from "./test-environment-safety.js";

const enabled = process.env.QUANTUM_LIVE_PROVIDER_TESTS === "1" &&
  Boolean(process.env.GROQ_API_KEY) &&
  process.env.NODE_ENV === "test" &&
  process.env.QUANTUM_TEST_ENV === "sandbox" &&
  process.env.QUANTUM_ALLOW_PRODUCTION_ACTIONS === "false" &&
  process.env.GITHUB_REF === "refs/heads/fix/capability-profile-audit";

test("live Groq request succeeds through the local authenticated QUANTUM API", {
  skip: !enabled && "requires the isolated sandbox gate and GROQ_API_KEY secret"
}, async t => {
  assertSandboxTestEnvironment(process.env);
  const apiKey = process.env.GROQ_API_KEY;
  const token = "6".repeat(64);
  const backend = await startBackend(t, {
    NODE_ENV: "test",
    QUANTUM_TEST_ENV: "sandbox",
    QUANTUM_ALLOW_PRODUCTION_ACTIONS: "false",
    GITHUB_REF: "refs/heads/fix/capability-profile-audit",
    GROQ_API_KEY: apiKey,
    GROQ_MODEL: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
    APP_ACCESS_TOKENS: token,
    RATE_LIMIT_STORE: "memory"
  });
  const response = await fetch(backend.base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(token) },
    body: JSON.stringify({
      prompt: "Reply with exactly QUANTUM_GROQ_LIVE_OK and no other words.",
      skipKnowledgeRetrieval: true,
      maxOutputTokens: 128
    }),
    signal: AbortSignal.timeout(90_000)
  });
  if (response.status !== 200) {
    const failureBody = (await response.text()).slice(0, 500);
    assert.fail("live Groq request failed with HTTP " + response.status + ": " + failureBody);
  }
  const payload = await response.json();
  assert.equal(typeof payload.text, "string");
  assert.match(payload.text, /QUANTUM_GROQ_LIVE_OK/);
  assert.equal(backend.logs().includes(apiKey), false, "provider secret leaked into backend logs");
});
