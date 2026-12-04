import test from "node:test";
import assert from "node:assert/strict";
import { createAgentPreview, confirmAgentPreview, agentPreviewDiagnostics, resolveAllowedAction } from "./agent-preview.js";

const valid = () => ({ request: "Prepare a research summary", planText: "1. Gather sources\n2. Compare evidence\n3. Draft summary", deviceId: "device-id-1234567890" });

test("preview returns validated data and does not execute tasks", () => {
  const preview = createAgentPreview(valid(), 1_000);
  assert.equal(preview.status, "preview");
  assert.equal(preview.requiresConfirmation, true);
  assert.equal(preview.executionStarted, false);
  assert.equal(preview.tasks.length, 1);
  assert.equal(preview.tasks[0].agent, "human-review");
});

test("confirmation is bound to device and exact preview hash", () => {
  const preview = createAgentPreview(valid(), 1_000);
  assert.throws(() => confirmAgentPreview({ planId: preview.planId, planHash: preview.planHash, deviceId: "different-device-123" }, 2_000), error => error.statusCode === 403);
  assert.throws(() => confirmAgentPreview({ planId: preview.planId, planHash: "0".repeat(64), deviceId: valid().deviceId }, 2_000), error => error.statusCode === 409);
  const confirmed = confirmAgentPreview({ planId: preview.planId, planHash: preview.planHash, deviceId: valid().deviceId }, 2_000);
  assert.equal(confirmed.status, "confirmed");
  assert.equal(confirmed.executionStarted, false);
});

test("confirmation cannot be replayed", () => {
  const preview = createAgentPreview(valid(), 1_000);
  const args = { planId: preview.planId, planHash: preview.planHash, deviceId: valid().deviceId };
  confirmAgentPreview(args, 2_000);
  assert.throws(() => confirmAgentPreview(args, 2_001), error => error.statusCode === 409);
});

test("expired preview cannot be confirmed", () => {
  const preview = createAgentPreview(valid(), 1_000);
  assert.throws(() => confirmAgentPreview({ planId: preview.planId, planHash: preview.planHash, deviceId: valid().deviceId }, 601_001), error => error.statusCode === 410);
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
