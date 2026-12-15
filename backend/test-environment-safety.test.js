import test from "node:test";
import assert from "node:assert/strict";
import { assertSandboxTestEnvironment, assertSupabaseTestProject } from "./test-environment-safety.js";

const safe = {
  NODE_ENV: "test",
  QUANTUM_TEST_ENV: "sandbox",
  QUANTUM_ALLOW_PRODUCTION_ACTIONS: "false",
  GITHUB_REF: "refs/heads/fix/capability-profile-audit"
};
const testRef = "abcdefghijklmnopqrst";
const productionRef = "zyxwvutsrqponmlkjihg";

test("sandbox safety gate accepts only the isolated test environment", () => {
  assert.deepEqual(assertSandboxTestEnvironment(safe), {
    environment: "sandbox",
    productionActionsAllowed: false,
    branch: "fix/capability-profile-audit"
  });
});

test("sandbox safety gate rejects production, missing and wrong branch settings", () => {
  for (const patch of [
    { NODE_ENV: "production" }, { NODE_ENV: "development" },
    { QUANTUM_TEST_ENV: "production" }, { QUANTUM_ALLOW_PRODUCTION_ACTIONS: "true" },
    { GITHUB_REF: "refs/heads/main" }, { GITHUB_REF: "" }
  ]) {
    assert.throws(() => assertSandboxTestEnvironment({ ...safe, ...patch }), /Sandbox safety gate rejected/);
  }
});

test("sandbox safety gate rejects explicit production endpoint configuration", () => {
  assert.throws(() => assertSandboxTestEnvironment({ ...safe, QUANTUM_PRODUCTION_URL: "https://example.invalid" }), /production target/);
  assert.throws(() => assertSandboxTestEnvironment({ ...safe, RENDER_EXTERNAL_URL: "https://example.invalid" }), /production target/);
  assert.throws(() => assertSandboxTestEnvironment({ ...safe, PRODUCTION_API_URL: "https://example.invalid" }), /production target/);
});

test("Supabase gate accepts only the exact dedicated test project URL", () => {
  assert.deepEqual(assertSupabaseTestProject({
    url: "https://" + testRef + ".supabase.co",
    testProjectRef: testRef, productionProjectRef: productionRef
  }), { projectRef: testRef, environment: "supabase-test" });
});

test("Supabase gate rejects missing refs, production project, lookalike URLs and unsafe URLs", () => {
  const valid = { url: "https://" + testRef + ".supabase.co", testProjectRef: testRef, productionProjectRef: productionRef };
  for (const patch of [
    { testProjectRef: "" },
    { productionProjectRef: "" },
    { productionProjectRef: testRef },
    { url: "https://" + productionRef + ".supabase.co" },
    { url: "https://" + testRef + ".supabase.co.evil.invalid" },
    { url: "http://" + testRef + ".supabase.co" },
    { url: "https://" + testRef + ".supabase.co/other" },
    { url: "https://user:pass@" + testRef + ".supabase.co" }
  ]) {
    assert.throws(() => assertSupabaseTestProject({ ...valid, ...patch }), /Supabase sandbox gate rejected|Supabase sandbox gate requires/);
  }
});
