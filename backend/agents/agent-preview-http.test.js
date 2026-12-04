import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

const backendRoot = fileURLToPath(new URL("../", import.meta.url));
const accessToken = "a".repeat(64);
const deviceId = "quantum-device-1234567890";

async function reservePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

async function waitForHealth(child, baseUrl) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) throw new Error("Backend exited before becoming healthy.");
    try {
      const response = await fetch(baseUrl + "/health", { signal: AbortSignal.timeout(500) });
      if (response.ok) return;
    } catch {
      // The child may still be starting; retry within the bounded startup window.
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("Backend did not become healthy within 8 seconds.");
}

test("HTTP Agent Preview and Confirmation enforce authentication and one-time device-bound confirmation", async () => {
  const port = await reservePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ["server.js"], {
    cwd: backendRoot,
    env: { ...process.env, PORT: String(port), APP_ACCESS_TOKEN: accessToken },
    stdio: "ignore"
  });

  try {
    await waitForHealth(child, baseUrl);

    const payload = {
      request: "Prepare a research summary",
      planText: "1. Gather sources\n2. Compare evidence\n3. Draft summary",
      deviceId
    };
    const post = (path, body, token = accessToken) => fetch(baseUrl + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: "Bearer " + token } : {})
      },
      body: JSON.stringify(body)
    });

    const missingAuth = await post("/v1/agent/plan", payload, "");
    assert.equal(missingAuth.status, 401, "plan endpoint must reject missing bearer authentication");

    const wrongAuth = await post("/v1/agent/plan", payload, "f".repeat(64));
    assert.equal(wrongAuth.status, 401, "plan endpoint must reject an incorrect bearer token");

    const createdResponse = await post("/v1/agent/plan", payload);
    assert.equal(createdResponse.status, 201);
    const preview = await createdResponse.json();
    assert.equal(preview.status, "preview");
    assert.equal(preview.requiresConfirmation, true);
    assert.equal(preview.executionStarted, false);
    assert.equal(preview.tasks.length, 3);
    assert.deepEqual(preview.tasks.map(task => task.agent), ["request_guard", "plan_auditor", "action_guard"]);
    assert.equal(preview.action.type, "manual_review");

    const confirmPayload = {
      planId: preview.planId,
      planHash: preview.planHash,
      deviceId
    };
    const wrongDevice = await post("/v1/agent/confirm", { ...confirmPayload, deviceId: "another-device-123456" });
    assert.equal(wrongDevice.status, 403, "confirmation must be bound to the device that created the preview");

    const wrongHash = await post("/v1/agent/confirm", { ...confirmPayload, planHash: "0".repeat(64) });
    assert.equal(wrongHash.status, 409, "confirmation must match the exact preview hash");

    const confirmedResponse = await post("/v1/agent/confirm", confirmPayload);
    assert.equal(confirmedResponse.status, 200);
    const confirmed = await confirmedResponse.json();
    assert.equal(confirmed.status, "confirmed");
    assert.equal(confirmed.executionStarted, false, "backend confirmation must not itself execute Android actions");
    assert.equal(confirmed.actionAuthorized, true);
    assert.equal(confirmed.action.type, "manual_review");
    assert.equal(confirmed.agentEngine.status, "completed");
    assert.equal(confirmed.agentEngine.summary.completed, 3);
    assert.equal(confirmed.agentEngine.summary.failed, 0);
    assert.equal(confirmed.agentEngine.tasks[2].result.authorizedForAndroidExecution, false);

    const replay = await post("/v1/agent/confirm", confirmPayload);
    assert.equal(replay.status, 409, "a confirmed preview must not be replayable");

    const actionPreviewResponse = await post("/v1/agent/plan", {
      ...payload,
      request: "open https://example.com"
    });
    assert.equal(actionPreviewResponse.status, 201);
    const actionPreview = await actionPreviewResponse.json();
    assert.equal(actionPreview.action.type, "open_url");
    assert.equal(actionPreview.action.value, "https://example.com/");
    const actionConfirmationResponse = await post("/v1/agent/confirm", {
      planId: actionPreview.planId,
      planHash: actionPreview.planHash,
      deviceId
    });
    assert.equal(actionConfirmationResponse.status, 200);
    const actionConfirmation = await actionConfirmationResponse.json();
    assert.equal(actionConfirmation.actionAuthorized, true);
    assert.equal(actionConfirmation.action.type, "open_url");
    assert.equal(actionConfirmation.agentEngine.summary.completed, 3);
    assert.equal(actionConfirmation.executionStarted, false,
      "server authorizes the action but Android remains responsible for executing it");

    const invalidDevice = await post("/v1/agent/plan", { ...payload, deviceId: "short" });
    assert.equal(invalidDevice.status, 400);

    const oversized = await fetch(baseUrl + "/v1/agent/plan", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + accessToken },
      body: JSON.stringify({ ...payload, planText: "x".repeat(33 * 1024) })
    });
    assert.equal(oversized.status, 413, "Agent endpoints must enforce the 32 KiB request-body limit");
  } finally {
    child.kill("SIGTERM");
    if (child.exitCode === null) {
      await Promise.race([
        once(child, "exit"),
        new Promise(resolve => setTimeout(resolve, 1500))
      ]);
    }
  }
});
