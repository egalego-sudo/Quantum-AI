import assert from "node:assert/strict";
import test from "node:test";
import { bearer, startBackend } from "./server-fixture.mjs";

const TOKEN = "5".repeat(64);

test("Coding Intelligence review route is private and POST-only", async t => {
  const { base } = await startBackend(t, { APP_ACCESS_TOKENS: TOKEN });
  assert.equal((await fetch(base + "/v1/coding/review")).status, 405);
  const denied = await fetch(base + "/v1/coding/review", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "server" })
  });
  assert.equal(denied.status, 401);
});

test("authenticated Coding Intelligence route returns bounded read-only evidence", async t => {
  const { base } = await startBackend(t, { APP_ACCESS_TOKENS: TOKEN });
  const response = await fetch(base + "/v1/coding/review", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(TOKEN) },
    body: JSON.stringify({ query: "runRepositoryEngineeringReview", root: "/etc" })
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "completed");
  assert.equal(body.evidenceOnly, true);
  assert.equal(body.sourceContentsReturned, false);
  assert.equal(body.testPlan.executionStatus, "not-run");
  assert.ok(body.architecture.files.some(file => file.path === "backend/server.js"));
  assert.ok(body.architecture.files.length <= 100);
  assert.ok(body.testPlan.relevantFiles.length <= 30);
  assert.equal("root" in body, false);
  assert.equal(JSON.stringify(body).includes("import http from"), false);
  assert.equal(JSON.stringify(body).includes("/etc/passwd"), false);
});

test("Coding Intelligence rejects non-text or overlong queries", async t => {
  const { base } = await startBackend(t, { APP_ACCESS_TOKENS: TOKEN });
  for (const query of [{ invalid: true }, "x".repeat(501)]) {
    const response = await fetch(base + "/v1/coding/review", {
      method: "POST",
      headers: { "content-type": "application/json", ...bearer(TOKEN) },
      body: JSON.stringify({ query })
    });
    assert.equal(response.status, 400);
  }
});
