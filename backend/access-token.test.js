import assert from "node:assert/strict";
import test from "node:test";
import { isAccessTokenValid, isStrongTokenFormat, readAccessTokens } from "./access-token.js";

const CURRENT = "a".repeat(64);
const NEXT = "b".repeat(64);

test("reads one legacy token and deduplicates it", () => {
  assert.deepEqual(readAccessTokens({ APP_ACCESS_TOKEN: CURRENT }), [CURRENT]);
  assert.deepEqual(readAccessTokens({ APP_ACCESS_TOKENS: CURRENT, APP_ACCESS_TOKEN: CURRENT }), [CURRENT]);
});

test("reads a rotating comma-separated list with whitespace", () => {
  const tokens = readAccessTokens({ APP_ACCESS_TOKENS: ` ${CURRENT} , ${NEXT} ,, `, APP_ACCESS_TOKEN: "" });
  assert.deepEqual(tokens, [CURRENT, NEXT]);
  assert.equal(tokens.includes(""), false);
});

test("returns an empty list when nothing is configured", () => {
  assert.deepEqual(readAccessTokens({}), []);
  assert.deepEqual(readAccessTokens({ APP_ACCESS_TOKEN: "   " }), []);
});

test("accepts any current token so rotation does not break clients", () => {
  assert.equal(isAccessTokenValid(CURRENT, [CURRENT, NEXT]), true);
  assert.equal(isAccessTokenValid(NEXT, [CURRENT, NEXT]), true);
});

test("rejects wrong, empty and length-mismatched tokens without throwing", () => {
  assert.equal(isAccessTokenValid("c".repeat(64), [CURRENT]), false);
  assert.equal(isAccessTokenValid("", [CURRENT]), false);
  assert.equal(isAccessTokenValid(CURRENT.slice(1), [CURRENT]), false);
  assert.equal(isAccessTokenValid(CURRENT, []), false);
  assert.equal(isAccessTokenValid(CURRENT, null), false);
});

test("flags legacy token formats that are not 64 lowercase hex characters", () => {
  assert.equal(isStrongTokenFormat(CURRENT), true);
  assert.equal(isStrongTokenFormat("test-only-secret-token"), false);
  assert.equal(isStrongTokenFormat(CURRENT.toUpperCase()), false);
  assert.equal(isStrongTokenFormat(null), false);
});
