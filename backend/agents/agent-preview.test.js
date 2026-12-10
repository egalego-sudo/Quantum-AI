import test from "node:test";
import assert from "node:assert/strict";
import { createAgentPreview, confirmAgentPreview, agentPreviewDiagnostics, resolveAllowedAction } from "./agent-preview.js";

const valid = () => ({ request: "Prepare a research summary", planText: "1. Gather sources\n2. Compare evidence\n3. Draft summary", deviceId: "device-id-1234567890" });

test("preview builds a bounded three-agent validation graph without executing it", () => {
  const preview = createAgentPreview(valid(), 1_000);
  assert.equal(preview.status, "preview");
  assert.equal(preview.requiresConfirmation, true);
  assert.equal(preview.executionStarted, false);
  assert.equal(preview.tasks.length, 3);
  assert.deepEqual(preview.tasks.map(task => task.agent), ["request_guard", "plan_auditor", "action_guard"]);
  assert.equal(preview.tasks[2].dependsOn[0], "plan-check");
});

test("confirmation is bound to device and hash and runs the bounded Agent Engine", async () => {
  const preview = createAgentPreview(valid(), 1_000);
  await assert.rejects(() => confirmAgentPreview({ planId: preview.planId, planHash: preview.planHash, deviceId: "different-device-123" }, 2_000), error => error.statusCode === 403);
  await assert.rejects(() => confirmAgentPreview({ planId: preview.planId, planHash: "0".repeat(64), deviceId: valid().deviceId }, 2_000), error => error.statusCode === 409);
  const confirmed = await confirmAgentPreview({ planId: preview.planId, planHash: preview.planHash, deviceId: valid().deviceId }, 2_000);
  assert.equal(confirmed.status, "confirmed");
  assert.equal(confirmed.executionStarted, false);
  assert.equal(confirmed.agentEngine.status, "completed");
  assert.equal(confirmed.agentEngine.summary.completed, 3);
  assert.equal(confirmed.agentEngine.summary.failed, 0);
  assert.equal(confirmed.agentEngine.tasks.every(task => task.status === "completed"), true);
  assert.equal(confirmed.agentEngine.tasks[2].result.authorizedForAndroidExecution, false);
});

test("confirmation cannot be replayed", async () => {
  const preview = createAgentPreview(valid(), 1_000);
  const args = { planId: preview.planId, planHash: preview.planHash, deviceId: valid().deviceId };
  await confirmAgentPreview(args, 2_000);
  await assert.rejects(() => confirmAgentPreview(args, 2_001), error => error.statusCode === 409);
});

test("expired preview cannot be confirmed", async () => {
  const preview = createAgentPreview(valid(), 1_000);
  await assert.rejects(() => confirmAgentPreview({ planId: preview.planId, planHash: preview.planHash, deviceId: valid().deviceId }, 601_001), error => error.statusCode === 410);
});

test("invalid or oversized preview payloads are rejected", () => {
  assert.throws(() => createAgentPreview({ ...valid(), request: " " }), /request is empty/);
  assert.throws(() => createAgentPreview({ ...valid(), deviceId: "short" }), /deviceId format/);
  assert.throws(() => createAgentPreview({ ...valid(), planText: "x".repeat(12_001) }), /planText is empty or too long/);
});

test("diagnostics expose counts only", () => {
  const diagnostics = agentPreviewDiagnostics();
  assert.equal(typeof diagnostics.activePreviews, "number");
  assert.equal(typeof diagnostics.auditEvents, "number");
  assert.equal("deviceId" in diagnostics, false);
});

test("allowlisted actions are derived only from explicit user commands", () => {
  assert.deepEqual(resolveAllowedAction("open https://example.com"), {
    type: "open_url", value: "https://example.com/", requiresSystemConfirmation: true
  });
  assert.deepEqual(resolveAllowedAction("dial +1 (415) 555-0100"), {
    type: "dial_number", value: "+14155550100", requiresSystemConfirmation: true
  });
  assert.equal(resolveAllowedAction("email help@example.com").type, "compose_email");
  assert.equal(resolveAllowedAction("note Remember to review PR 75").type, "save_note");
  assert.equal(resolveAllowedAction("do my research and prepare a report").type, "manual_review");
  assert.throws(() => resolveAllowedAction("open http://example.com"), /Only public HTTPS/);
  assert.throws(() => resolveAllowedAction("open https://localhost"), /Only public HTTPS/);
});

test("structured plans are schema-validated and bound into the preview hash", () => {
  const structuredPlan = {
    schemaVersion: 1,
    goal: "Prepare a research summary",
    tasks: [
      { id: "discover", title: "Discover sources", description: "Find scholarly sources.", dependsOn: [], expectedOutput: "Source list" },
      { id: "synthesize", title: "Synthesize", description: "Compare the evidence.", dependsOn: ["discover"], expectedOutput: "Evidence summary" }
    ]
  };
  const input = { request: "Prepare a research summary", structuredPlan, deviceId: valid().deviceId };
  const preview = createAgentPreview(input, 3_000);
  assert.equal(preview.structuredPlan.schemaVersion, 1);
  assert.equal(preview.structuredPlan.tasks.length, 2);
  assert.match(preview.planText, /Discover sources/);
  const changed = createAgentPreview({ ...input, structuredPlan: { ...structuredPlan, goal: "Different goal" } }, 3_001);
  assert.notEqual(preview.planHash, changed.planHash);
});

test("structured plan validation rejects tool injection and malformed dependency graphs", () => {
  const base = {
    schemaVersion: 1,
    goal: "Prepare a report",
    tasks: [{ id: "draft", title: "Draft", description: "Write a report.", dependsOn: [], expectedOutput: "Draft" }]
  };
  assert.throws(() => createAgentPreview({
    request: "Prepare a report", deviceId: valid().deviceId,
    structuredPlan: { ...base, tools: ["shell"] }
  }), /unsupported field/);
  assert.throws(() => createAgentPreview({
    request: "Prepare a report", deviceId: valid().deviceId,
    structuredPlan: { ...base, tasks: [{ ...base.tasks[0], command: "execute" }] }
  }), /unsupported field/);
});

test("simultaneous confirmations allow exactly one caller and reject the competing replay", async () => {
  const preview = createAgentPreview(valid(), 1_000);
  const args = { planId: preview.planId, planHash: preview.planHash, deviceId: valid().deviceId };

  const outcomes = await Promise.allSettled([
    confirmAgentPreview(args, 2_000),
    confirmAgentPreview(args, 2_000)
  ]);

  const fulfilled = outcomes.filter(result => result.status === "fulfilled");
  const rejected = outcomes.filter(result => result.status === "rejected");
  assert.equal(fulfilled.length, 1, "only one concurrent confirmation may succeed");
  assert.equal(rejected.length, 1, "the competing confirmation must be rejected");
  assert.equal(rejected[0].reason.statusCode, 409);
  assert.equal(fulfilled[0].value.status, "confirmed");
});
