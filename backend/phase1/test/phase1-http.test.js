import test from "node:test";
import assert from "node:assert/strict";
import { bearer, startBackend } from "../../server-fixture.mjs";

const TOKEN = "7".repeat(64);

test("Phase 1 HTTP endpoint stays unavailable outside explicit test or sandbox mode", async t => {
  const { base } = await startBackend(t, {
    APP_ACCESS_TOKENS: TOKEN,
    QUANTUM_AI_ENV: "production",
    QUANTUM_AI_PHASE1_ENABLED: "true"
  });
  const response = await fetch(base + "/v1/phase1/execute", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(TOKEN) },
    body: JSON.stringify({ capability: "math", operation: "evaluate", expression: "2+2" })
  });
  assert.equal(response.status, 404);
});

test("Phase 1 HTTP endpoint requires authentication and the explicit test safety gate", async t => {
  const { base } = await startBackend(t, {
    APP_ACCESS_TOKENS: TOKEN,
    GROQ_API_KEY: "",
    QUANTUM_AI_ENV: "test",
    QUANTUM_AI_PHASE1_ENABLED: "true"
  });
  const payload = { capability: "math", operation: "evaluate", expression: "2+3*4" };
  const missingAuth = await fetch(base + "/v1/phase1/execute", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  assert.equal(missingAuth.status, 401);

  const wrongMethod = await fetch(base + "/v1/phase1/execute", { headers: bearer(TOKEN) });
  assert.equal(wrongMethod.status, 405);

  const response = await fetch(base + "/v1/phase1/execute", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(TOKEN) },
    body: JSON.stringify(payload)
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "completed");
  assert.equal(body.result.value, "14");
  assert.equal(body.agentEngine.summary.completed, 1);
  assert.equal(body.externalSideEffects, false);
});

test("Phase 1 HTTP endpoint serves logic and units without provider credentials", async t => {
  const { base } = await startBackend(t, {
    APP_ACCESS_TOKENS: TOKEN,
    GROQ_API_KEY: "",
    QUANTUM_AI_ENV: "test",
    QUANTUM_AI_PHASE1_ENABLED: "true"
  });
  const post = (payload) => fetch(base + "/v1/phase1/execute", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(TOKEN) },
    body: JSON.stringify(payload)
  });
  const logic = await post({ capability: "logic", operation: "analyze", expression: "p or not p" });
  assert.equal(logic.status, 200);
  assert.equal((await logic.json()).result.tautology, true);

  const units = await post({ capability: "units", operation: "convert", value: 5, from: "km", to: "m" });
  assert.equal(units.status, 200);
  assert.equal((await units.json()).result.value, 5000);

  const invalid = await post({ capability: "math", operation: "run-shell", command: "echo unsafe" });
  assert.equal(invalid.status, 400);
});
