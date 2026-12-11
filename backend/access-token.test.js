import assert from "node:assert/strict";
import test from "node:test";
import {
  expectedTokensForRequest,
  isAccessTokenValid,
  isLegacyAppTokenActive,
  isStrongTokenFormat,
  readAccessTokens,
  readModernTokens
} from "./access-token.js";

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

test("modern tokens are read without the legacy value", () => {
  assert.deepEqual(readModernTokens({ APP_ACCESS_TOKENS: NEXT, APP_ACCESS_TOKEN: CURRENT }), [NEXT]);
  assert.deepEqual(readModernTokens({}), []);
});

test("the legacy token can expire without breaking modern tokens", () => {
  const env = {
    APP_ACCESS_TOKEN: CURRENT,
    APP_ACCESS_TOKENS: NEXT,
    APP_ACCESS_TOKEN_EXPIRES_AT: "2026-06-01T00:00:00Z"
  };
  const before = Date.parse("2026-05-31T23:59:00Z");
  const after = Date.parse("2026-06-01T00:00:01Z");
  assert.equal(isLegacyAppTokenActive(env, before), true);
  assert.equal(isLegacyAppTokenActive(env, after), false);
  assert.deepEqual(expectedTokensForRequest(env, before), [NEXT, CURRENT]);
  assert.deepEqual(expectedTokensForRequest(env, after), [NEXT]);
  assert.equal(isAccessTokenValid(CURRENT, expectedTokensForRequest(env, after)), false);
  assert.equal(isAccessTokenValid(NEXT, expectedTokensForRequest(env, after)), true);
});

test("the legacy token can be switched off explicitly", () => {
  const env = { APP_ACCESS_TOKEN: CURRENT, APP_ACCESS_TOKENS: NEXT, ALLOW_LEGACY_APP_TOKEN: "false" };
  assert.equal(isLegacyAppTokenActive(env), false);
  assert.deepEqual(expectedTokensForRequest(env), [NEXT]);
  assert.deepEqual(expectedTokensForRequest({ APP_ACCESS_TOKEN: CURRENT, ALLOW_LEGACY_APP_TOKEN: "FALSE" }), []);
});

test("a malformed expiry date fails closed and disables the legacy token", () => {
  const env = { APP_ACCESS_TOKEN: CURRENT, APP_ACCESS_TOKENS: NEXT, APP_ACCESS_TOKEN_EXPIRES_AT: "not-a-date" };
  assert.equal(isLegacyAppTokenActive(env), false);
  assert.deepEqual(expectedTokensForRequest(env), [NEXT]);
  const legacyOnly = { APP_ACCESS_TOKEN: CURRENT, APP_ACCESS_TOKEN_EXPIRES_AT: "not-a-date" };
  assert.deepEqual(expectedTokensForRequest(legacyOnly), []);
  assert.equal(isAccessTokenValid(CURRENT, expectedTokensForRequest(legacyOnly)), false);
});

test("invalid and empty expiry values never keep the legacy token active", () => {
  for (const value of ["not-a-date", "2026-13-45T99:99:99Z", "tomorrow"]) {
    assert.equal(isLegacyAppTokenActive({ APP_ACCESS_TOKEN_EXPIRES_AT: value }), false, value);
  }
  assert.equal(isLegacyAppTokenActive({ APP_ACCESS_TOKEN_EXPIRES_AT: "   " }), true,
    "an unset expiry keeps the migration default");
});

test("a token listed in both variables is accepted once", () => {
  const env = { APP_ACCESS_TOKEN: CURRENT, APP_ACCESS_TOKENS: CURRENT };
  assert.deepEqual(expectedTokensForRequest(env), [CURRENT]);
});

test("an empty configuration accepts no token", () => {
  assert.deepEqual(expectedTokensForRequest({}), []);
  assert.equal(isAccessTokenValid("", []), false);
});
