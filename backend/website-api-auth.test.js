import test from "node:test";
import assert from "node:assert/strict";
import { isWebsiteGenerateAuthorized } from "./website-api-auth.js";

const token = "a".repeat(64);

test("accepts the dedicated website token for generate only", () => {
  assert.equal(isWebsiteGenerateAuthorized("/v1/generate", token, token), true);
});
test("does not authorize any other backend route", () => {
  for (const path of ["/v1/research", "/v1/analyze", "/v1/memory", "/v1/agent/plan", "/v1/quantum/backends"]) {
    assert.equal(isWebsiteGenerateAuthorized(path, token, token), false);
  }
});
test("rejects missing, malformed and incorrect tokens", () => {
  assert.equal(isWebsiteGenerateAuthorized("/v1/generate", "", token), false);
  assert.equal(isWebsiteGenerateAuthorized("/v1/generate", token, ""), false);
  assert.equal(isWebsiteGenerateAuthorized("/v1/generate", token, "x".repeat(64)), false);
  assert.equal(isWebsiteGenerateAuthorized("/v1/generate", "a".repeat(63), token), false);
  assert.equal(isWebsiteGenerateAuthorized("/v1/generate", "A".repeat(64), token), false);
});
