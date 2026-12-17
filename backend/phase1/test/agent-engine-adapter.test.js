import test from "node:test";
import assert from "node:assert/strict";
import { AgentController } from "../../agents/agent-engine.js";
import { createPhase1AgentController, runPhase1Capability } from "../src/agent-engine-adapter.js";

test("Phase 1 adapter registers with the existing QUANTUM AI AgentController", async () => {
  const controller = createPhase1AgentController();
  assert.ok(controller instanceof AgentController);
  assert.deepEqual(controller.listAgents().map(agent => agent.id).sort(), [
    "phase1_logic", "phase1_math", "phase1_units"
  ]);
});

test("Agent Engine executes exact math through the Phase 1 adapter", async () => {
  const result = await runPhase1Capability(createPhase1AgentController(), {
    capability: "math", operation: "evaluate", expression: "2+3*4"
  });
  assert.equal(result.status, "completed");
  assert.equal(result.result.value, "14");
  assert.equal(result.agentEngine.summary.completed, 1);
  assert.equal(result.externalSideEffects, false);
});

test("Agent Engine executes logic analysis through the Phase 1 adapter", async () => {
  const result = await runPhase1Capability(createPhase1AgentController(), {
    capability: "logic", operation: "analyze", expression: "p or not p"
  });
  assert.equal(result.status, "completed");
  assert.equal(result.result.tautology, true);
  assert.equal(result.agentEngine.task.agent, "phase1_logic");
});

test("Agent Engine executes dimension-safe unit conversion through the Phase 1 adapter", async () => {
  const result = await runPhase1Capability(createPhase1AgentController(), {
    capability: "units", operation: "convert", value: 5, from: "km", to: "m"
  });
  assert.equal(result.status, "completed");
  assert.equal(result.result.value, 5000);
  assert.equal(result.result.unit, "m");
});

test("adapter rejects unknown capabilities, operations and malformed payloads", async () => {
  const controller = createPhase1AgentController();
  await assert.rejects(() => runPhase1Capability(controller, {
    capability: "shell", operation: "execute", command: "echo unsafe"
  }), /Unsupported Phase 1/);
  await assert.rejects(() => runPhase1Capability(controller, {
    capability: "math", operation: "execute", expression: "2+2"
  }), /Unsupported Phase 1/);
  await assert.rejects(() => runPhase1Capability(controller, null), /request must be an object/);
});
