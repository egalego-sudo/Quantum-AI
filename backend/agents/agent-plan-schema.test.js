import test from "node:test";
import assert from "node:assert/strict";
import { formatStructuredAgentPlan, parseStructuredAgentPlanJson, validateStructuredAgentPlan } from "./agent-plan-schema.js";

const valid = () => ({
  schemaVersion: 1,
  goal: "Prepare a source-grounded research summary",
  tasks: [
    { id: "discover", title: "Discover sources", description: "Find relevant scholarly records.", dependsOn: [], expectedOutput: "A deduplicated source list." },
    { id: "review", title: "Review evidence", description: "Compare claims with source text.", dependsOn: ["discover"], expectedOutput: "An evidence matrix." }
  ]
});

test("accepts and normalizes a valid versioned data-only plan", () => {
  const plan = validateStructuredAgentPlan(valid());
  assert.equal(plan.schemaVersion, 1);
  assert.equal(plan.tasks.length, 2);
  assert.match(formatStructuredAgentPlan(plan), /Discover sources/);
});

test("rejects unsupported schema versions and unknown executable fields", () => {
  assert.throws(() => validateStructuredAgentPlan({ ...valid(), schemaVersion: 2 }), /schemaVersion/);
  assert.throws(() => validateStructuredAgentPlan({ ...valid(), tools: ["shell"] }), /unsupported field/);
  const plan = valid();
  plan.tasks[0].command = "rm -rf /";
  assert.throws(() => validateStructuredAgentPlan(plan), /unsupported field/);
});

test("rejects duplicate IDs, unknown dependencies, and dependency cycles", () => {
  const duplicate = valid();
  duplicate.tasks[1].id = "discover";
  assert.throws(() => validateStructuredAgentPlan(duplicate), /unique lowercase/);
  const unknown = valid();
  unknown.tasks[1].dependsOn = ["missing"];
  assert.throws(() => validateStructuredAgentPlan(unknown), /Unknown task dependency/);
  const cycle = valid();
  cycle.tasks[0].dependsOn = ["review"];
  assert.throws(() => validateStructuredAgentPlan(cycle), /dependency cycle/);
});

test("rejects oversized plans, malformed values, and control characters", () => {
  const tooMany = valid();
  tooMany.tasks = Array.from({ length: 9 }, (_, index) => ({
    id: "task" + index, title: "Task", description: "Do work", dependsOn: [], expectedOutput: "Result"
  }));
  assert.throws(() => validateStructuredAgentPlan(tooMany), /between 1 and 8/);
  const badText = valid();
  badText.goal = "unsafe\u0000text";
  assert.throws(() => validateStructuredAgentPlan(badText), /control characters/);
});

test("parses bounded JSON and rejects invalid or oversized JSON", () => {
  assert.equal(parseStructuredAgentPlanJson(JSON.stringify(valid())).tasks.length, 2);
  assert.throws(() => parseStructuredAgentPlanJson("{"), /valid JSON/);
  assert.throws(() => parseStructuredAgentPlanJson(" ".repeat(16_385)), /size limit/);
});
