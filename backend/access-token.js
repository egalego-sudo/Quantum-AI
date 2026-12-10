import { timingSafeEqual } from "node:crypto";

// QUANTUM AI accepts a rotating list of private app access tokens so a token
// can be replaced without a client outage. APP_ACCESS_TOKENS is the current
// list; APP_ACCESS_TOKEN stays supported for existing installations.
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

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
