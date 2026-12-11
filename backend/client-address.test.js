import test from "node:test";
import assert from "node:assert/strict";
import { clientAddress, isTrustedProxy, trustedProxyConfig } from "./client-address.js";

const PROXY = { trustForwardedHeaders: true, trustedProxies: ["10.0.0.1", "172.16.0.0/12", "2001:db8:ffff::/48"] };

test("trusts Cloudflare's visitor IP from a configured trusted proxy", () => {
  const req = {
    headers: {
      "cf-connecting-ip": "203.0.113.25",
      "x-forwarded-for": "198.51.100.99, 203.0.113.8"
    },
    socket: { remoteAddress: "10.0.0.1" }
  };
  assert.equal(clientAddress(req, PROXY), "203.0.113.25");
});

test("ignores a forwarded header by default and uses the socket address", () => {
  const req = {
    headers: { "cf-connecting-ip": "203.0.113.25" },
    socket: { remoteAddress: "198.51.100.4" }
  };
  assert.equal(clientAddress(req), "198.51.100.4");
});

test("a spoofed Cloudflare header from an untrusted peer cannot change the limit key", () => {
  const spoofed = {
    headers: { "cf-connecting-ip": "203.0.113.25" },
    socket: { remoteAddress: "198.51.100.4" }
  };
  const plain = {
    headers: {},
    socket: { remoteAddress: "198.51.100.4" }
  };
  assert.equal(clientAddress(spoofed, PROXY), clientAddress(plain, PROXY));
  assert.equal(clientAddress(spoofed, PROXY), "198.51.100.4");
});

test("accepts a trusted proxy inside a configured CIDR range", () => {
  const req = {
    headers: { "cf-connecting-ip": "203.0.113.25" },
    socket: { remoteAddress: "172.20.5.9" }
  };
  assert.equal(clientAddress(req, PROXY), "203.0.113.25");
  assert.equal(isTrustedProxy("172.20.5.9", PROXY.trustedProxies), true);
  assert.equal(isTrustedProxy("172.32.5.9", PROXY.trustedProxies), false);
});

test("does not trust X-Forwarded-For even from a trusted proxy", () => {
  const req = {
    headers: { "x-forwarded-for": "198.51.100.99, 203.0.113.8" },
    socket: { remoteAddress: "10.0.0.1" }
  };
  assert.equal(clientAddress(req, PROXY), "10.0.0.1");
});

test("falls back to the socket address when the forwarded value is invalid", () => {
  const req = {
    headers: { "cf-connecting-ip": "not-an-ip" },
    socket: { remoteAddress: "10.0.0.1" }
  };
  assert.equal(clientAddress(req, PROXY), "10.0.0.1");
});

test("supports valid IPv6 Cloudflare addresses from an IPv6 proxy", () => {
  const req = {
    headers: { "cf-connecting-ip": "2001:db8::7" },
    socket: { remoteAddress: "2001:db8:ffff::1" }
  };
  assert.equal(clientAddress(req, PROXY), "2001:db8::7");
});

test("has a safe fallback for missing or invalid request address data", () => {
  assert.equal(clientAddress({ headers: {} }), "unknown");
  assert.equal(clientAddress({ headers: {}, socket: { remoteAddress: "bad" } }), "unknown");
});

test("proxy trust needs both the switch and a non-empty proxy list", () => {
  assert.deepEqual(trustedProxyConfig({}), {
    requested: false,
    trustedProxies: [],
    trustForwardedHeaders: false,
    misconfigured: false
  });
  const misconfigured = trustedProxyConfig({ TRUST_PROXY_HEADERS: "true" });
  assert.equal(misconfigured.trustForwardedHeaders, false, "an empty list must not enable header trust");
  assert.equal(misconfigured.misconfigured, true);
  const enabled = trustedProxyConfig({
    TRUST_PROXY_HEADERS: "true",
    TRUSTED_PROXY_IPS: "10.0.0.1, 172.16.0.0/12"
  });
  assert.equal(enabled.trustForwardedHeaders, true);
  assert.equal(enabled.misconfigured, false);
  assert.deepEqual(enabled.trustedProxies, ["10.0.0.1", "172.16.0.0/12"]);
});
