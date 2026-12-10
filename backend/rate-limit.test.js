import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter, RateLimitStoreError, rateLimitProfile } from "./rate-limit.js";

test("process-local sliding window enforces limits and expires old hits", async () => {
  let now = 1_000;
  const limiter = createRateLimiter({ clock: () => now, id: () => "fixed" });
  assert.equal(limiter.mode, "process-local");
  assert.equal((await limiter.consume({ key: "client-a", limit: 2 })).allowed, true);
  now += 1;
  assert.equal((await limiter.consume({ key: "client-a", limit: 2 })).allowed, true);
  assert.equal((await limiter.consume({ key: "client-a", limit: 2 })).allowed, false);
  now += 60_001;
  assert.equal((await limiter.consume({ key: "client-a", limit: 2 })).allowed, true);
});

test("separate identities receive independent local windows", async () => {
  const limiter = createRateLimiter({ clock: () => 10, id: () => "fixed" });
  assert.equal((await limiter.consume({ key: "ip:one", limit: 1 })).allowed, true);
  assert.equal((await limiter.consume({ key: "ip:two", limit: 1 })).allowed, true);
});

test("shared mode calls an atomic Redis sliding-window script", async () => {
  let request;
  const limiter = createRateLimiter({
    redisUrl: "https://redis.example.test",
    redisToken: "test-token",
    clock: () => 1234,
    id: () => "unique-member",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, json: async () => ({ result: 1 }) };
    }
  });
  assert.deepEqual(await limiter.consume({ key: "user:123:research", limit: 4 }), { allowed: true, backend: "shared" });
  assert.equal(request.url, "https://redis.example.test");
  assert.equal(request.options.headers.authorization, "Bearer test-token");
  const command = JSON.parse(request.options.body);
  assert.equal(command[0], "EVAL");
  assert.equal(command[2], "1");
  assert.match(command[3], /^quantum:rate-limit:[a-f0-9]{64}$/);
  assert.equal(command[4], "1234");
  assert.equal(command[6], "4");
});

test("shared store denies over-budget requests and fails closed on errors", async () => {
  const denied = createRateLimiter({ redisUrl: "https://redis.example.test", redisToken: "token", fetchImpl: async () => ({ ok: true, json: async () => ({ result: 0 }) }) });
  assert.equal((await denied.consume({ key: "ip:1", limit: 1 })).allowed, false);
  const unavailable = createRateLimiter({ redisUrl: "https://redis.example.test", redisToken: "token", fetchImpl: async () => ({ ok: false, json: async () => ({}) }) });
  await assert.rejects(unavailable.consume({ key: "ip:1", limit: 1 }), error => error instanceof RateLimitStoreError && error.statusCode === 503);
});

test("shared store requires complete HTTPS configuration", () => {
  assert.throws(() => createRateLimiter({ redisUrl: "https://redis.example.test" }), /Configure both/);
  assert.throws(() => createRateLimiter({ redisUrl: "http://redis.example.test", redisToken: "x" }), /HTTPS/);
});

test("costly routes receive stricter quotas", () => {
  assert.deepEqual(rateLimitProfile("/v1/research"), { name: "research", ipLimit: 4, userLimit: 8 });
  assert.deepEqual(rateLimitProfile("/v1/quantum/demo"), { name: "quantum-submit", ipLimit: 2, userLimit: 3 });
  assert.deepEqual(rateLimitProfile("/v1/agent/plan"), { name: "agent", ipLimit: 30, userLimit: 40 });
  assert.equal(rateLimitProfile("/v1/generate", 20).ipLimit, 20);
});
