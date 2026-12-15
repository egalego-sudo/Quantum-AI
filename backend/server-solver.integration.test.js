import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { assertSandboxTestEnvironment } from "./test-environment-safety.js";

const RUN_SANDBOX_HTTP_TESTS =
  process.env.NODE_ENV === "test" &&
  process.env.QUANTUM_TEST_ENV === "sandbox" &&
  process.env.QUANTUM_ALLOW_PRODUCTION_ACTIONS === "false" &&
  process.env.GITHUB_REF === "refs/heads/fix/capability-profile-audit";

test("authenticated solver API routes work end-to-end on localhost only", { skip: !RUN_SANDBOX_HTTP_TESTS }, async () => {
  assertSandboxTestEnvironment(process.env);
  const reservation = net.createServer();
  await new Promise((resolve, reject) => {
    reservation.once("error", reject);
    reservation.listen(0, "127.0.0.1", resolve);
  });
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));

  const token = "a".repeat(64);
  const backendDirectory = path.dirname(fileURLToPath(import.meta.url));
  const child = spawn(process.execPath, ["server.js"], {
    cwd: backendDirectory,
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "test",
      QUANTUM_TEST_ENV: "sandbox",
      QUANTUM_ALLOW_PRODUCTION_ACTIONS: "false",
      APP_ACCESS_TOKENS: token,
      GROQ_API_KEY: ""
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let logs = "";
  child.stdout.on("data", chunk => { logs += chunk.toString(); });
  child.stderr.on("data", chunk => { logs += chunk.toString(); });
  const baseUrl = "http://127.0.0.1:" + port;
  const headers = { "content-type": "application/json", authorization: "Bearer " + token };
  const request = (pathName, body, authorization = headers.authorization) => fetch(baseUrl + pathName, {
    method: "POST",
    headers: { "content-type": "application/json", ...(authorization ? { authorization } : {}) },
    body: JSON.stringify(body)
  });

  try {
    let ready = false;
    const deadline = Date.now() + 12_000;
    while (Date.now() < deadline && child.exitCode === null) {
      try {
        const response = await fetch(baseUrl + "/health");
        if (response.ok) { ready = true; break; }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    assert.equal(ready, true, "local backend did not start; logs: " + logs.slice(-2_000));

    const unauthenticated = await request("/v1/solve/math", { expression: "1 + 1" }, "");
    assert.equal(unauthenticated.status, 401);

    const arithmetic = await request("/v1/solve/math", { expression: "2 + 3 * 4" });
    assert.equal(arithmetic.status, 200);
    assert.equal((await arithmetic.json()).value, 14);

    const equation = await request("/v1/solve/math", { equation: "2*x + 3 = 11" });
    assert.equal(equation.status, 200);
    assert.equal((await equation.json()).value, 4);

    const quadratic = await request("/v1/solve/math", { quadratic: { a: 1, b: -3, c: 2 } });
    assert.equal(quadratic.status, 200);
    assert.deepEqual((await quadratic.json()).roots, [1, 2]);

    const complex = await request("/v1/solve/math", { quadratic: { a: 1, b: 0, c: 1 } });
    assert.equal(complex.status, 200);
    assert.equal((await complex.json()).status, "complex_roots");

    const logic = await request("/v1/solve/logic", { premises: ["P -> Q", "P"], conclusion: "Q" });
    assert.equal(logic.status, 200);
    assert.equal((await logic.json()).valid, true);

    const formulas = await fetch(baseUrl + "/v1/solve/science/formulas", { headers: { authorization: headers.authorization } });
    assert.equal(formulas.status, 200);
    assert.ok((await formulas.json()).formulas.length >= 7);

    const science = await request("/v1/solve/science", { formula: "newton_second_law", inputs: { massKg: 2, accelerationMPerS2: 3 } });
    assert.equal(science.status, 200);
    assert.equal((await science.json()).value, 6);

    const evidence = await request("/v1/solve/science-evidence", { claim: "A supplied claim", studies: [] });
    assert.equal(evidence.status, 200);
    const audit = await evidence.json();
    assert.equal(audit.verdict, "not_independently_verified");
    assert.equal(audit.claimTruthEstablished, false);

    const invalid = await request("/v1/solve/math", { expression: "1 / 0" });
    assert.equal(invalid.status, 400);
  } finally {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(resolve => child.once("exit", resolve));
    }
  }
});
