import { isIP } from "node:net";

// Resolve the client IP used for rate limiting.
//
// A forwarded header is caller-controlled data unless the request really came
// from a trusted proxy. This module therefore trusts "cf-connecting-ip" only
// when TRUST_PROXY_HEADERS=true AND the socket address matches TRUSTED_PROXY_IPS.
// Every other request is keyed by its socket address, so a spoofed header
// cannot move a caller into another rate-limit bucket.

function normalizeIp(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.startsWith("::ffff:") && isIP(text.slice(7)) === 4) return text.slice(7);
  return isIP(text) ? text : "";
}

function ipv4ToBigInt(ip) {
  return ip
    .split(".")
    .reduce((total, part) => (total << 8n) + BigInt(Number(part)), 0n);
}

function ipv6ToBigInt(ip) {
  const [head, tail] = ip.split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = tail ? tail.split(":") : [];
  const missing = 8 - headParts.length - tailParts.length;
  const parts = [...headParts, ...Array(Math.max(0, missing)).fill("0"), ...tailParts];
  return parts.reduce((total, part) => (total << 16n) + BigInt(parseInt(part || "0", 16)), 0n);
}

// Exact address or CIDR match. IPv4 and IPv6 are supported.
export function isTrustedProxy(address, trustedProxies = []) {
  const ip = normalizeIp(address);
  if (!ip || !Array.isArray(trustedProxies)) return false;
  const version = isIP(ip);
  const toNumber = version === 4 ? ipv4ToBigInt : ipv6ToBigInt;
  const bits = version === 4 ? 32 : 128;
  for (const rawEntry of trustedProxies) {
    const entry = String(rawEntry || "").trim();
    if (!entry) continue;
    if (entry === ip) return true;
    const slash = entry.indexOf("/");
    const network = normalizeIp(slash === -1 ? entry : entry.slice(0, slash));
    if (!network || isIP(network) !== version) continue;
    const prefix = slash === -1 ? bits : Number(entry.slice(slash + 1));
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > bits) continue;
    const shift = BigInt(bits - prefix);
    if ((toNumber(ip) >> shift) === (toNumber(network) >> shift)) return true;
  }
  return false;
}

// Read the deployment configuration once. Trust stays off unless a proxy list
// is also present, so a typo cannot silently enable header trust.
export function trustedProxyConfig(env = process.env) {
  const requested = /^(1|true|yes|on)$/i.test(String(env.TRUST_PROXY_HEADERS || "").trim());
  const trustedProxies = String(env.TRUSTED_PROXY_IPS || "")
    .split(",")
    .map(entry => entry.trim())
    .filter(Boolean);
  return {
    requested,
    trustedProxies,
    trustForwardedHeaders: requested && trustedProxies.length > 0,
    misconfigured: requested && trustedProxies.length === 0
  };
}

export function clientAddress(req, options = {}) {
  // Local/dev fallback. Do not read X-Forwarded-For: clients can supply that
  // header themselves, which can bypass per-IP rate limits.
  const socketIp = normalizeIp(req.socket?.remoteAddress) || "unknown";
  const trustForwardedHeaders = options.trustForwardedHeaders === true;
  const trustedProxies = Array.isArray(options.trustedProxies) ? options.trustedProxies : [];
  if (!trustForwardedHeaders) return socketIp;
  if (!isTrustedProxy(socketIp, trustedProxies)) return socketIp;
  const cloudflareIp = normalizeIp(req.headers?.["cf-connecting-ip"]);
  if (cloudflareIp) return cloudflareIp;
  return socketIp;
}
