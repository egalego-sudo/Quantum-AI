import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const backendDir = dirname(fileURLToPath(import.meta.url));

async function reserveEphemeralPort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

async function startBackend(t, extraEnv) {
  let lastFailure = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    const port = await reserveEphemeralPort();
    const child = spawn(process.execPath, ["server.js"], {
      cwd: backendDir,
      env: { ...process.env, ...extraEnv, PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", chunk => { stderr += chunk; });
    const base = "http://127.0.0.1:" + port;
    for (let poll = 0; poll < 60; poll++) {
      try {
        const response = await fetch(base + "/health");
        if (response.ok) {
          t.after(() => { if (child.exitCode === null) child.kill("SIGTERM"); });
          return { base, child };
        }
      } catch {}
      if (child.exitCode !== null) break;
      await sleep(100);
    }
    lastFailure = stderr || "server exited before health check";
    if (child.exitCode === null) child.kill("SIGTERM");
    if (!/EADDRINUSE/.test(stderr)) {
      throw new Error("server should start: " + lastFailure);
    }
  }
  throw new Error("could not reserve a free backend port after retries: " + lastFailure);
}

test("private API requires bearer token and keeps health response minimal", async t => {
  const { base } = await startBackend(t, {
    APP_ACCESS_TOKEN: "test-only-secret-token",
    ALLOWED_ORIGINS: "https://allowed.example",
    GROQ_API_KEY: "test-placeholder"
  });

  const health = await fetch(base + "/health");
  assert.equal(health.status, 200);
  const healthBody = await health.json();
  assert.equal(healthBody.ok, true);
  assert.equal("model" in healthBody, false);
  assert.equal("provider" in healthBody, false);

  const noToken = await fetch(base + "/v1/generate", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt: "test" })
  });
  assert.equal(noToken.status, 401);

  const wrongToken = await fetch(base + "/v1/generate", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer wrong" },
    body: JSON.stringify({ prompt: "test" })
  });
  assert.equal(wrongToken.status, 401);

  const authorizedButInvalid = await fetch(base + "/v1/generate", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer test-only-secret-token" },
    body: JSON.stringify({})
  });
  assert.equal(authorizedButInvalid.status, 400, "valid token should pass authentication and reach input validation");

  const invalidTaskRoute = await fetch(base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer test-only-secret-token" },
    body: JSON.stringify({ prompt: "test", taskType: "execute-command" })
  });
  assert.equal(invalidTaskRoute.status, 400, "unknown task types must be rejected before provider calls");
  assert.match((await invalidTaskRoute.json()).error, /taskType/);

  const disallowedOrigin = await fetch(base + "/health", { headers: { origin: "https://evil.example" } });
  assert.equal(disallowedOrigin.headers.get("access-control-allow-origin"), null);

  const allowedOrigin = await fetch(base + "/health", { headers: { origin: "https://allowed.example" } });
  assert.equal(allowedOrigin.headers.get("access-control-allow-origin"), "https://allowed.example");
});

test("private API fails closed when APP_ACCESS_TOKEN is not configured", async t => {
  const { base } = await startBackend(t, {
    APP_ACCESS_TOKEN: "",
    GROQ_API_KEY: "test-placeholder"
  });

  const response = await fetch(base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt: "test" })
  });
  assert.equal(response.status, 503, "missing private API token must fail closed");
});

test("cloud account routes fail closed until Supabase Auth and database are configured", async t => {
  const { base } = await startBackend(t, {
    APP_ACCESS_TOKEN: "",
    SUPABASE_URL: "",
    SUPABASE_ANON_KEY: "",
    SUPABASE_SERVICE_ROLE_KEY: "",
    GROQ_API_KEY: "test-placeholder"
  });

  const signup = await fetch(base + "/v1/auth/signup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "user@example.com", password: "a-long-test-password" })
  });
  assert.equal(signup.status, 503);
  assert.match((await signup.json()).error, /not configured/i);

  const privateRoute = await fetch(base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt: "test" })
  });
  assert.equal(privateRoute.status, 503);
});
