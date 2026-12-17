import test from "node:test";
import assert from "node:assert/strict";
import { createProviderRouter, validateRequest, resolveChain, redact } from "../src/provider-router.js";

const request = { messages: [{ role: "user", content: "Hello" }] };
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json" }
});
const groqEnv = { GROQ_API_KEY: "gsk_test_key_1234567890" };

test("no credentials means no provider network request", async () => {
  let calls = 0;
  const router = createProviderRouter({ env: {}, fetchImpl: async () => { calls++; } });
  await assert.rejects(router.route(request), error => error.statusCode === 503);
  assert.equal(calls, 0);
});

test("provider resolution keeps local/free chain order and reports skipped providers", () => {
  const resolved = resolveChain({
    OLLAMA_MODEL: "llama3",
    GROQ_API_KEY: "groq-test-key",
    OPENROUTER_API_KEY: "openrouter-test-key"
  });
  assert.deepEqual(resolved.chain.map(item => item.provider), ["ollama", "groq", "openrouter"]);
  assert.equal(resolved.skipped.length, 0);
  assert.equal("key" in resolved.chain[1], false);
  assert.equal(JSON.stringify(resolved).includes("groq-test-key"), false);
});

test("successful provider call sends its key and returns usage only when supplied", async () => {
  let headers;
  const router = createProviderRouter({
    env: groqEnv,
    retries: 0,
    fetchImpl: async (_url, options) => {
      headers = options.headers;
      return json({ choices: [{ message: { content: "OK" } }], usage: { total_tokens: 7 } });
    }
  });
  const result = await router.route(request);
  assert.equal(result.provider, "groq");
  assert.equal(result.content, "OK");
  assert.equal(headers.authorization, "Bearer " + groqEnv.GROQ_API_KEY);
  assert.equal(result.usage.total_tokens, 7);
});

test("transient status retries before accepting success", async () => {
  let calls = 0;
  const router = createProviderRouter({
    env: groqEnv,
    retries: 1,
    backoffMs: 0,
    fetchImpl: async () => ++calls === 1 ? json({ message: "busy" }, 429) : json({ choices: [{ message: { content: "recovered" } }] })
  });
  const result = await router.route(request);
  assert.equal(calls, 2);
  assert.equal(result.content, "recovered");
});

test("provider fallback occurs after retries are exhausted", async () => {
  const calls = [];
  const router = createProviderRouter({
    env: { GROQ_API_KEY: "groq-test-key", OPENROUTER_API_KEY: "openrouter-test-key" },
    retries: 1,
    backoffMs: 0,
    fetchImpl: async url => {
      calls.push(url);
      if (url.includes("groq")) return json({ message: "temporarily unavailable" }, 503);
      return json({ choices: [{ message: { content: "fallback" } }] });
    }
  });
  const result = await router.route(request);
  assert.equal(calls.length, 3);
  assert.equal(result.provider, "openrouter");
  assert.equal(result.content, "fallback");
});

test("401 falls back without retrying the rejected provider", async () => {
  const calls = [];
  const router = createProviderRouter({
    env: { GROQ_API_KEY: "groq-test-key", OPENROUTER_API_KEY: "openrouter-test-key" },
    retries: 3,
    backoffMs: 0,
    fetchImpl: async url => {
      calls.push(url);
      return url.includes("groq")
        ? json({ message: "unauthorized" }, 401)
        : json({ choices: [{ message: { content: "backup" } }] });
    }
  });
  const result = await router.route(request);
  assert.equal(calls.filter(url => url.includes("groq")).length, 1);
  assert.equal(result.provider, "openrouter");
});

test("400 is not retried or silently routed to another provider", async () => {
  let calls = 0;
  const router = createProviderRouter({
    env: { GROQ_API_KEY: "groq-test-key", OPENROUTER_API_KEY: "openrouter-test-key" },
    retries: 2,
    fetchImpl: async () => { calls++; return json({ message: "bad request" }, 400); }
  });
  await assert.rejects(router.route(request), error => error.statusCode === 400);
  assert.equal(calls, 1);
});

test("network timeout is bounded and reported after retry policy", async () => {
  let calls = 0;
  const router = createProviderRouter({
    env: groqEnv,
    retries: 1,
    backoffMs: 0,
    fetchImpl: async () => { calls++; throw new Error("simulated timeout"); }
  });
  await assert.rejects(router.route(request), error => error.statusCode === 503 && Array.isArray(error.attempts));
  assert.equal(calls, 2);
});

test("malformed successful provider payload is rejected", async () => {
  const router = createProviderRouter({
    env: groqEnv,
    retries: 0,
    fetchImpl: async () => json({ choices: [] })
  });
  await assert.rejects(router.route(request), error => error.statusCode === 502);
});

test("request validation rejects unsafe shape, role, size and token settings", () => {
  assert.throws(() => validateRequest(null), error => error.statusCode === 400);
  assert.throws(() => validateRequest({ messages: [{ role: "tool", content: "x" }] }), error => error.statusCode === 400);
  assert.throws(() => validateRequest({ messages: [{ role: "user", content: "x" }], temperature: 3 }), error => error.statusCode === 400);
  assert.throws(() => validateRequest({ messages: [{ role: "user", content: "x" }], maxTokens: 0 }), error => error.statusCode === 400);
  assert.throws(() => validateRequest({ messages: [{ role: "user", content: "x".repeat(100001) }] }), error => error.statusCode === 413);
});

test("provider errors and bearer tokens are redacted", () => {
  assert.equal(redact("Bearer abc.def token gsk_1234567890"), "Bearer [REDACTED] token [REDACTED]");
});

test("provider diagnostics redact configured credentials even when keys use custom formats", async () => {
  const secret = "custom-provider-secret-value";
  const router = createProviderRouter({
    env: { GROQ_API_KEY: secret },
    retries: 0,
    fetchImpl: async () => json({ message: "upstream echoed " + secret }, 502)
  });
  await assert.rejects(router.route(request), error => {
    const serialized = JSON.stringify({ message: error.message, attempts: error.attempts });
    assert.equal(serialized.includes(secret), false);
    assert.equal(serialized.includes("[REDACTED]"), true);
    return error.statusCode === 502;
  });
});
