const REQUIRED_SANDBOX_VALUES = Object.freeze({
  NODE_ENV: "test",
  QUANTUM_TEST_ENV: "sandbox",
  QUANTUM_ALLOW_PRODUCTION_ACTIONS: "false",
  GITHUB_REF: "refs/heads/fix/capability-profile-audit"
});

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

/**
 * Proves the live Supabase integration target is the explicitly designated
 * test project and is different from the separately configured production
 * project. Both project refs are mandatory; URL naming alone is not proof.
 */
export function assertSupabaseTestProject({
  url, testProjectRef, productionProjectRef
} = {}) {
  const testRef = String(testProjectRef ?? "").trim();
  const productionRef = String(productionProjectRef ?? "").trim();
  if (!/^[a-z0-9]{20}$/.test(testRef) || !/^[a-z0-9]{20}$/.test(productionRef)) {
    throw new Error("Supabase sandbox gate requires valid test and production project references.");
  }
  if (testRef === productionRef) {
    throw new Error("Supabase sandbox gate rejected identical test and production project references.");
  }
  let target;
  try {
    target = new URL(String(url ?? ""));
  } catch {
    throw new Error("Supabase sandbox gate rejected an invalid project URL.");
  }
  if (target.protocol !== "https:" || target.hostname !== testRef + ".supabase.co" ||
      target.username || target.password || target.port ||
      (target.pathname !== "/" && target.pathname !== "") ||
      target.search || target.hash) {
    throw new Error("Supabase sandbox gate rejected a URL that does not exactly match the dedicated test project.");
  }
  return Object.freeze({ projectRef: testRef, environment: "supabase-test" });
}
