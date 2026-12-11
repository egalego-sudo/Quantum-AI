import assert from "node:assert/strict";
import test from "node:test";
import { bearer, startBackend } from "./server-fixture.mjs";

const TOKEN = "4".repeat(64);

test("health exposes no provider identifiers or secrets", async t => {
  const { base } = await startBackend(t, { APP_ACCESS_TOKENS: TOKEN, GROQ_API_KEY: "test-placeholder" });
  const response = await fetch(base + "/health");
  const body = await response.json();
  assert.deepEqual(body, { ok: true, service: "QUANTUM AI backend" });
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("a missing provider key returns a clear error and no secret", async t => {
  const { base } = await startBackend(t, { APP_ACCESS_TOKENS: TOKEN, GROQ_API_KEY: "" });
  const response = await fetch(base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(TOKEN) },
    body: JSON.stringify({ prompt: "hello" })
  });
  assert.equal(response.status, 502);
  const body = await response.json();
  assert.match(body.error, /GROQ_API_KEY/);
});

test("IBM routes fail safely without credentials and keep submissions disabled", async t => {
  const { base } = await startBackend(t, {
    APP_ACCESS_TOKENS: TOKEN,
    GROQ_API_KEY: "test-placeholder",
    IBM_QUANTUM_API_KEY: "",
    IBM_QUANTUM_SERVICE_CRN: ""
  });
  const backends = await fetch(base + "/v1/quantum/backends", { headers: bearer(TOKEN) });
  assert.equal(backends.status, 502);
  assert.match((await backends.json()).error, /IBM_QUANTUM_API_KEY/);

  const submit = await fetch(base + "/v1/quantum/demo", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(TOKEN) },
    body: JSON.stringify({ backend: "ibm_brisbane" })
  });
  assert.equal(submit.status, 403, "job submission must stay disabled by default");
  assert.match((await submit.json()).error, /disabled by default/);
});

test("unknown routes and methods are rejected without a token", async t => {
  const { base } = await startBackend(t, { APP_ACCESS_TOKENS: TOKEN, GROQ_API_KEY: "test-placeholder" });
  assert.equal((await fetch(base + "/v1/unknown")).status, 404);
  assert.equal((await fetch(base + "/v1/generate")).status, 404, "GET on a POST-only route is not routed");
  assert.equal((await fetch(base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt: "x" })
  })).status, 401);
});
