import test from "node:test";
import assert from "node:assert/strict";
import {
  AgentController,
  AgentTestingFramework,
  AutonomousExecutionLoop,
  MultiAgentCommunication,
  SelfCorrectionLoop,
  SharedMemory,
  TaskPlanningEngine,
  ToolCallingEngine
} from "./agent-engine.js";

test("planner orders dependencies and rejects cycles", () => {
  const planner = new TaskPlanningEngine();
  const plan = planner.plan([
    { id: "second", agent: "worker", description: "second", dependsOn: ["first"] },
    { id: "first", agent: "worker", description: "first" }
  ]);
  assert.deepEqual(plan.map(task => task.id), ["first", "second"]);
  assert.throws(() => planner.plan([
    { id: "a", agent: "worker", description: "A", dependsOn: ["b"] },
    { id: "b", agent: "worker", description: "B", dependsOn: ["a"] }
  ]), /cycle/i);
});

test("planner rejects unknown dependencies and duplicate IDs", () => {
  const planner = new TaskPlanningEngine();
  assert.throws(() => planner.plan([{ id: "a", agent: "worker", description: "A", dependsOn: ["missing"] }]), /Unknown dependency/);
  assert.throws(() => planner.plan([
    { id: "a", agent: "worker", description: "A" },
    { id: "a", agent: "worker", description: "B" }
  ]), /unique ID/);
});

test("tool engine requires host-verified, action-bound approval tokens", async () => {
  const tools = new ToolCallingEngine({
    verifyApproval: async ({ toolName, input, approvalToken }) =>
      toolName === "danger.write" && input.confirmed === true && approvalToken === "host-issued-token"
  });
  tools.register("safe.read", async input => ({ value: input.value }), { inputSchema: input => typeof input.value === "string" });
  tools.register("danger.write", async () => "written", { requiresApproval: true });
  assert.deepEqual(await tools.call("safe.read", { value: "ok" }), { value: "ok" });
  await assert.rejects(() => tools.call("danger.write", {}), error => error.code === "APPROVAL_REQUIRED");
  await assert.rejects(() => tools.call("danger.write", { confirmed: true }, { approved: true }), error => error.code === "APPROVAL_REQUIRED");
  await assert.rejects(() => tools.call("danger.write", { confirmed: true }, { approvalToken: "forged" }), error => error.code === "APPROVAL_REQUIRED");
  assert.equal(await tools.call("danger.write", { confirmed: true }, { approvalToken: "host-issued-token" }), "written");
  await assert.rejects(() => tools.call("node.shell", {}), /not allow-listed/);
  await assert.rejects(() => tools.call("safe.read", { value: 1 }), /validation/);
});

test("shared memory is namespaced, replaceable and bounded", () => {
  const memory = new SharedMemory({ maxEntries: 2 });
  memory.remember({ key: "profile", namespace: "user", value: { language: "hi" }, tags: ["pref"] });
  memory.remember({ key: "profile", namespace: "project", value: { name: "Quantum AI" } });
  assert.deepEqual(memory.recall({ key: "profile", namespace: "user" }).value, { language: "hi" });
  memory.remember({ key: "profile", namespace: "user", value: { language: "en" } });
  assert.deepEqual(memory.recall({ key: "profile", namespace: "user" }).value, { language: "en" });
  memory.remember({ key: "latest", value: "bounded" });
  assert.equal(memory.snapshot().length, 2);
  // The project entry was the oldest and must have been evicted by the bound.
  assert.equal(memory.recall({ key: "profile", namespace: "project" }), null);
  assert.equal(memory.forget({ key: "profile", namespace: "project" }), false);
  // A still-retained entry can be explicitly forgotten.
  assert.equal(memory.forget({ key: "profile", namespace: "user" }), true);
});

test("memory text retrieval ranks key and tag matches above value-only matches", () => {
  const memory = new SharedMemory();
  memory.remember({ key: "project: QUANTUM AI", namespace: "projects", value: "Android application", tags: ["assistant", "mobile"] });
  memory.remember({ key: "notes: ideas", namespace: "projects", value: "QUANTUM AI Android assistant roadmap" });
  memory.remember({ key: "private profile", namespace: "users", value: "QUANTUM AI assistant" });

  const results = memory.searchText({ query: "QUANTUM AI assistant", namespace: "projects", limit: 5 });
  assert.equal(results.length, 2);
  assert.equal(results[0].key, "project: QUANTUM AI");
  assert.ok(results.every(entry => entry.namespace === "projects"));
});

test("memory text retrieval supports Hindi Unicode and enforces result bounds", () => {
  const memory = new SharedMemory();
  memory.remember({ key: "विज्ञान परियोजना", value: "प्रकाश की गति", namespace: "hi" });
  memory.remember({ key: "दूसरी परियोजना", value: "जीव विज्ञान", namespace: "hi" });
  memory.remember({ key: "science project", value: "speed of light", namespace: "en" });

  const results = memory.searchText({ query: "प्रकाश की गति", namespace: "hi", limit: 1000 });
  assert.equal(results.length, 1);
  assert.equal(results[0].key, "विज्ञान परियोजना");
  assert.deepEqual(memory.searchText({ query: "   " }), []);
  assert.deepEqual(memory.searchText({ query: "unmatched-token" }), []);
});

test("memory text retrieval returns cloned records and does not mutate stored values", () => {
  const memory = new SharedMemory();
  memory.remember({ key: "settings", value: { language: "Hindi" }, tags: ["preference"] });
  const [result] = memory.searchText({ query: "Hindi preference" });
  result.value.language = "changed";
  assert.equal(memory.recall({ key: "settings" }).value.language, "Hindi");
});

test("message bus delivers cloned messages and rejects unknown recipients", async () => {
  const bus = new MultiAgentCommunication();
  bus.register("critic", async message => ({ accepted: message.payload.ok }));
  const result = await bus.send({ from: "planner", to: "critic", payload: { ok: true } });
  assert.deepEqual(result.result, { accepted: true });
  await assert.rejects(() => bus.send({ from: "planner", to: "missing", payload: {} }), /Unknown recipient/);
});

test("execution loop runs dependency order and reports truthful task states", async () => {
  const planner = new TaskPlanningEngine();
  const plan = planner.plan([
    { id: "b", agent: "worker", description: "B", dependsOn: ["a"] },
    { id: "a", agent: "worker", description: "A" }
  ]);
  const loop = new AutonomousExecutionLoop();
  const result = await loop.run(plan, { executeTask: async task => task.id.toUpperCase() });
  assert.equal(result.summary.completed, 2);
  assert.deepEqual(result.tasks.map(task => task.result), ["A", "B"]);
});

test("execution loop blocks downstream tasks after dependency failure", async () => {
  const plan = new TaskPlanningEngine().plan([
    { id: "a", agent: "worker", description: "A" },
    { id: "b", agent: "worker", description: "B", dependsOn: ["a"] }
  ]);
  const result = await new AutonomousExecutionLoop().run(plan, {
    maxRetriesPerTask: 0,
    executeTask: async () => { throw new Error("root failure"); }
  });
  assert.equal(result.summary.failed, 1);
  assert.equal(result.summary.blocked, 1);
});

test("self-correction retries only through the injected repair callback", async () => {
  const loop = new SelfCorrectionLoop({ maxRepairs: 1 });
  let calls = 0;
  const result = await loop.run({
    task: { value: 0 },
    execute: async task => {
      calls++;
      if (task.value !== 1) throw new Error("bad value");
      return "ok";
    },
    repair: async ({ task }) => ({ ...task, value: 1 }),
    validate: output => output === "ok"
  });
  assert.equal(result.status, "completed");
  assert.equal(calls, 2);
  assert.equal(result.history.length, 1);
});

test("controller wires registered agents to planning, execution, tools and memory", async () => {
  const controller = new AgentController();
  controller.tools.register("sum", async ({ a, b }) => a + b);
  controller.registerAgent("worker", async ({ kind, task }, context) => {
    if (kind === "test") return "ready";
    context.memory.remember({ key: task.id, value: task.description, namespace: "tasks" });
    return await context.tools.call("sum", { a: 2, b: 3 });
  }, { description: "Test worker", capabilities: ["compute"], allowedTools: ["sum"] });
  const result = await controller.run([{ id: "one", agent: "worker", description: "calculate" }]);
  assert.equal(result.summary.completed, 1);
  assert.equal(result.tasks[0].result, 5);
  assert.equal(controller.memory.recall({ key: "one", namespace: "tasks" }).value, "calculate");
  const tests = await new AgentTestingFramework(controller).runCases([{ name: "worker contract", agent: "worker", input: {}, expected: "ready" }]);
  assert.equal(tests.passed, 1);
});

test("execution loop enforces task timeout even when a handler ignores AbortSignal", async () => {
  const plan = new TaskPlanningEngine().plan([
    { id: "slow", agent: "worker", description: "slow task" }
  ]);
  const result = await new AutonomousExecutionLoop({ maxTaskTimeoutMs: 40 }).run(plan, {
    maxRetriesPerTask: 0,
    executeTask: async () => await new Promise(() => {})
  });
  assert.equal(result.summary.failed, 1);
  assert.match(result.tasks[0].error, /timed out/i);
});

test("execution loop runs explicitly parallel-safe tasks concurrently", async () => {
  const plan = new TaskPlanningEngine().plan([
    { id: "a", agent: "worker", description: "A", parallelSafe: true },
    { id: "b", agent: "worker", description: "B", parallelSafe: true }
  ]);
  let active = 0;
  let peak = 0;
  const result = await new AutonomousExecutionLoop().run(plan, {
    executeTask: async task => {
      active++;
      peak = Math.max(peak, active);
      await new Promise(resolve => setTimeout(resolve, 20));
      active--;
      return task.id;
    }
  });
  assert.equal(result.summary.completed, 2);
  assert.equal(peak, 2);
});

test("agent controller enforces declared capabilities and per-agent tool allowlists", async () => {
  const controller = new AgentController();
  controller.tools.register("read.safe", async () => "read");
  controller.tools.register("write.unsafe", async () => "write");
  controller.registerAgent("reader", async ({ task }, context) => {
    return await context.tools.call(task.input.tool, {});
  }, { capabilities: ["read"], allowedTools: ["read.safe"] });

  const result = await controller.run([{
    id: "read-task", agent: "reader", description: "read",
    requiredCapabilities: ["read"], input: { tool: "read.safe" }
  }]);
  assert.equal(result.summary.completed, 1);
  assert.equal(result.tasks[0].result, "read");

  await assert.rejects(() => controller.run([{
    id: "admin-task", agent: "reader", description: "admin",
    requiredCapabilities: ["admin"]
  }]), /lacks required capabilities/);

  const denied = await controller.run([{
    id: "write-task", agent: "reader", description: "write",
    input: { tool: "write.unsafe" }
  }]);
  assert.equal(denied.summary.failed, 1);
  assert.match(denied.tasks[0].error, /not permitted/);
});

test("execution loop never exceeds its global step cap under parallel load", async () => {
  const plan = new TaskPlanningEngine().plan(Array.from({ length: 5 }, (_, index) => ({
    id: "parallel-" + index, agent: "worker", description: "parallel", parallelSafe: true
  })));
  const result = await new AutonomousExecutionLoop({ maxSteps: 1 }).run(plan, {
    executeTask: async task => task.id
  });
  assert.equal(result.summary.steps, 1);
  assert.equal(result.summary.completed, 1);
  assert.equal(result.summary.blocked, 4);
});

test("execution loop respects maxTaskAttempts even when a higher retry count is requested", async () => {
  const plan = new TaskPlanningEngine().plan([{ id: "retry", agent: "worker", description: "retry" }]);
  const result = await new AutonomousExecutionLoop({ maxTaskAttempts: 1 }).run(plan, {
    maxRetriesPerTask: 5,
    executeTask: async () => { throw new Error("still failing"); }
  });
  assert.equal(result.summary.failed, 1);
  assert.equal(result.tasks[0].attempts, 1);
});
