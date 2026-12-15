const REQUIRED_SANDBOX_VALUES = Object.freeze({
  NODE_ENV: "test",
  QUANTUM_TEST_ENV: "sandbox",
  QUANTUM_ALLOW_PRODUCTION_ACTIONS: "false",
  GITHUB_REF: "refs/heads/fix/capability-profile-audit"
});

/**
 * Fail-closed gate for test jobs. This is deliberately separate from runtime
 * production authorization: it only proves that a test process is isolated.
 */
export function assertSandboxTestEnvironment(env = process.env) {
  for (const [key, expected] of Object.entries(REQUIRED_SANDBOX_VALUES)) {
    if (String(env[key] ?? "") !== expected) {
      throw new Error("Sandbox safety gate rejected environment: " + key + " must equal " + expected + ".");
    }
  }
  if (String(env.QUANTUM_PRODUCTION_URL ?? "").trim() ||
      String(env.RENDER_EXTERNAL_URL ?? "").trim() ||
      String(env.PRODUCTION_API_URL ?? "").trim()) {
    throw new Error("Sandbox safety gate rejected a configured production target.");
  }
  return Object.freeze({
    environment: "sandbox",
    productionActionsAllowed: false,
    branch: REQUIRED_SANDBOX_VALUES.GITHUB_REF.slice("refs/heads/".length)
  });
}
