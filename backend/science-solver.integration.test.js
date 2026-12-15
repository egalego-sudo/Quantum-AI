import test from "node:test";
import assert from "node:assert/strict";
import { bearer, startBackend } from "./server-fixture.mjs";
import { assertSandboxTestEnvironment } from "./test-environment-safety.js";

test("authenticated local API exposes bounded scientific formulas", async t => {
  assertSandboxTestEnvironment(process.env);
  const token = "7".repeat(64);
  const backend = await startBackend(t, {
    NODE_ENV: "test",
    QUANTUM_TEST_ENV: "sandbox",
    QUANTUM_ALLOW_PRODUCTION_ACTIONS: "false",
    GITHUB_REF: "refs/heads/fix/capability-profile-audit",
    APP_ACCESS_TOKENS: token,
    GROQ_API_KEY: "",
    RATE_LIMIT_STORE: "memory"
  });
  const headers = { "content-type": "application/json", ...bearer(token) };
  const list = await fetch(backend.base + "/v1/solve/science/formulas", { headers });
  assert.equal(list.status, 200);
  const formulas = await list.json();
  assert.ok(formulas.formulas.some(item => item.id === "ideal_gas"));
  const invalid = await fetch(backend.base + "/v1/solve/science", {
    method: "POST", headers,
    body: JSON.stringify({ formula: "density", inputs: { massKg: 1, volumeM3: 0 } })
  });
  assert.equal(invalid.status, 400);
  const unauthorized = await fetch(backend.base + "/v1/solve/science/formulas");
  assert.equal(unauthorized.status, 401);
});
