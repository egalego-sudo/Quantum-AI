import { timingSafeEqual } from "node:crypto";

// QUANTUM AI accepts a rotating list of private app access tokens so a token
// can be replaced without a client outage. APP_ACCESS_TOKENS is the current
// list; APP_ACCESS_TOKEN stays supported for existing installations.
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

// Modern, rotatable tokens only. The legacy single token is handled by
// expectedTokensForRequest so it can be expired or switched off.
export function readModernTokens(env = process.env) {
  const tokens = [];
  for (const part of String(env.APP_ACCESS_TOKENS || "").split(",")) {
    const token = part.trim();
    if (token && !tokens.includes(token)) tokens.push(token);
  }
  return tokens;
}

// True while the legacy shared token may still authenticate. An administrator
// ends the migration by setting APP_ACCESS_TOKEN_EXPIRES_AT to a past instant
// or ALLOW_LEGACY_APP_TOKEN=false, then removing APP_ACCESS_TOKEN.
// A malformed expiry fails closed: a typo must never keep the legacy token
// active forever. Use ALLOW_LEGACY_APP_TOKEN=false to switch the token off.
export function isLegacyAppTokenActive(env = process.env, nowMs = Date.now()) {
  if (String(env.ALLOW_LEGACY_APP_TOKEN || "").trim().toLowerCase() === "false") return false;
  const raw = String(env.APP_ACCESS_TOKEN_EXPIRES_AT || "").trim();
  if (!raw) return true;
  const expiresAt = Date.parse(raw);
  if (!Number.isFinite(expiresAt)) return false;
  return nowMs < expiresAt;
}

// The token list a request is checked against right now.
export function expectedTokensForRequest(env = process.env, nowMs = Date.now()) {
  const tokens = readModernTokens(env);
  const legacy = String(env.APP_ACCESS_TOKEN || "").trim();
  if (legacy && !tokens.includes(legacy) && isLegacyAppTokenActive(env, nowMs)) tokens.push(legacy);
  return tokens;
}

export function readAccessTokens(env = process.env) {
  const tokens = [];
  for (const raw of [env.APP_ACCESS_TOKENS, env.APP_ACCESS_TOKEN]) {
    for (const part of String(raw || "").split(",")) {
      const token = part.trim();
      if (token && !tokens.includes(token)) tokens.push(token);
    }
  }
  return tokens;
}

export function isStrongTokenFormat(token) {
  return typeof token === "string" && TOKEN_PATTERN.test(token);
}

export function isAccessTokenValid(suppliedToken, expectedTokens) {
  if (typeof suppliedToken !== "string" || suppliedToken.length === 0) return false;
  if (!Array.isArray(expectedTokens) || expectedTokens.length === 0) return false;
  const supplied = Buffer.from(suppliedToken, "utf8");
  let valid = false;
  for (const token of expectedTokens) {
    if (typeof token !== "string") continue;
    const expected = Buffer.from(token, "utf8");
    if (expected.length !== supplied.length) continue;
    if (timingSafeEqual(expected, supplied)) valid = true;
  }
  return valid;
}
