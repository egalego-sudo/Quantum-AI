import test from "node:test";
import assert from "node:assert/strict";
import { assertSandboxTestEnvironment } from "./test-environment-safety.js";

const safe = {
  NODE_ENV: "test",
  QUANTUM_TEST_ENV: "sandbox",
  QUANTUM_ALLOW_PRODUCTION_ACTIONS: "false",
  GITHUB_REF: "refs/heads/fix/capability-profile-audit"
};

test("sandbox safety gate accepts only the isolated test environment", () => {
  assert.deepEqual(assertSandboxTestEnvironment(safe), {
    environment: "sandbox",
    productionActionsAllowed: false,
    branch: "fix/capability-profile-audit"
  });
});

test("sandbox safety gate rejects production, missing and wrong branch settings", () => {
  for (const patch of [
    { NODE_ENV: "production" },
    { NODE_ENV: "development" },
    { QUANTUM_TEST_ENV: "production" },
    { QUANTUM_ALLOW_PRODUCTION_ACTIONS: "true" },
    { GITHUB_REF: "refs/heads/main" },
    { GITHUB_REF: "" }
  ]) {
    assert.throws(() => assertSandboxTestEnvironment({ ...safe, ...patch }), /Sandbox safety gate rejected/);
  }
});

test("sandbox safety gate rejects explicit production endpoint configuration", () => {
  assert.throws(() => assertSandboxTestEnvironment({ ...safe, QUANTUM_PRODUCTION_URL: "https://example.invalid" }), /production target/);
  assert.throws(() => assertSandboxTestEnvironment({ ...safe, RENDER_EXTERNAL_URL: "https://example.invalid" }), /production target/);
});
