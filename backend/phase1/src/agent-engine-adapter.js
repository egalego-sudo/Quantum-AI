import { AgentController, AutonomousExecutionLoop, TaskPlanningEngine } from "../../agents/agent-engine.js";
import { evaluateMath, differentiateMath, formatMath } from "./math-engine.js";
import { analyzeLogic, entails, equivalent, evaluateLogic, truthTable } from "./logic.js";
import { convert, convertExpression, listUnits } from "./units.js";

const AGENTS = Object.freeze({
  math: "phase1_math",
  logic: "phase1_logic",
  units: "phase1_units"
});
const OPERATIONS = Object.freeze({
  math: new Set(["evaluate", "differentiate"]),
  logic: new Set(["evaluate", "truthTable", "analyze", "equivalent", "entails"]),
  units: new Set(["convert", "convertExpression", "list"])
});

function plainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    const error = new TypeError(label + " must be an object.");
    error.statusCode = 400;
    throw error;
  }
  return value;
}
function requiredText(value, label, max = 1000) {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    const error = new TypeError(label + " must be non-empty text within the length limit.");
    error.statusCode = 400;
    throw error;
  }
  return value.trim();
}
function optionalObject(value, label) {
  if (value === undefined) return {};
  return plainObject(value, label);
}
function runMath(input) {
  const operation = input.operation;
  if (operation === "evaluate") {
    const expression = requiredText(input.expression, "expression");
    return { value: evaluateMath(expression, optionalObject(input.variables, "variables")).toString() };
  }
  if (operation === "differentiate") {
    const expression = requiredText(input.expression, "expression");
    const variable = input.variable === undefined ? "x" : requiredText(input.variable, "variable", 80);
    return { expression, variable, derivative: formatMath(differentiateMath(expression, variable)) };
  }
  throw new TypeError("Unsupported math operation.");
}
function runLogic(input) {
  const operation = input.operation;
  if (operation === "evaluate") {
    return { value: evaluateLogic(requiredText(input.expression, "expression"), optionalObject(input.assignment, "assignment")) };
  }
  if (operation === "truthTable") return truthTable(requiredText(input.expression, "expression"));
  if (operation === "analyze") return analyzeLogic(requiredText(input.expression, "expression"));
  if (operation === "equivalent") {
    return { equivalent: equivalent(requiredText(input.left, "left"), requiredText(input.right, "right")) };
  }
  if (operation === "entails") {
    const premises = Array.isArray(input.premises)
      ? input.premises.map((item, index) => requiredText(item, "premises[" + index + "]"))
      : requiredText(input.premises, "premises");
    return { entails: entails(premises, requiredText(input.conclusion, "conclusion")) };
  }
  throw new TypeError("Unsupported logic operation.");
}
function runUnits(input) {
  const operation = input.operation;
  if (operation === "convert") {
    if (typeof input.value !== "number" || !Number.isFinite(input.value)) {
      throw new TypeError("value must be a finite number.");
    }
    return { value: convert(input.value, requiredText(input.from, "from", 40), requiredText(input.to, "to", 40)), unit: input.to.trim() };
  }
  if (operation === "convertExpression") {
    return convertExpression(requiredText(input.expression, "expression"), requiredText(input.to, "to", 40));
  }
  if (operation === "list") {
    if (input.dimension !== undefined) requiredText(input.dimension, "dimension", 40);
    return { units: listUnits(input.dimension) };
  }
  throw new TypeError("Unsupported units operation.");
}

function register(controller, capability, handler, description) {
  controller.registerAgent(AGENTS[capability], ({ kind, task, input }) => {
    const payload = kind === "test" ? input : task?.input;
    return handler(plainObject(payload, "Phase 1 task input"));
  }, { description, capabilities: [capability, "deterministic", "no-external-side-effects"] });
}

export function createPhase1AgentController() {
  const controller = new AgentController({
    planner: new TaskPlanningEngine({ maxTasks: 1 }),
    executor: new AutonomousExecutionLoop({ maxSteps: 2, maxTaskTimeoutMs: 2_000 })
  });
  register(controller, "math", runMath, "Exact rational math and symbolic differentiation.");
  register(controller, "logic", runLogic, "Propositional logic evaluation and analysis.");
  register(controller, "units", runUnits, "Dimension-safe unit conversion.");
  return controller;
}

/**
 * Execute one explicitly selected Phase 1 operation through QUANTUM AI's
 * existing AgentController. This adapter never calls providers, tools,
 * filesystem, databases, device actions, or production services.
 */
export async function runPhase1Capability(controller, request) {
  if (!(controller instanceof AgentController)) throw new TypeError("A QUANTUM AI AgentController is required.");
  const input = plainObject(request, "request");
  const capability = requiredText(input.capability, "capability", 20);
  const operation = requiredText(input.operation, "operation", 40);
  if (!Object.hasOwn(AGENTS, capability) || !OPERATIONS[capability].has(operation)) {
    const error = new TypeError("Unsupported Phase 1 capability or operation.");
    error.statusCode = 400;
    throw error;
  }
  const taskInput = { ...input, operation };
  const execution = await controller.run([{
    id: "phase1-" + capability,
    agent: AGENTS[capability],
    description: "Execute one allow-listed Phase 1 " + capability + " operation.",
    dependsOn: [],
    input: taskInput
  }], { maxRetriesPerTask: 0 });
  const task = execution.tasks[0];
  if (execution.summary.completed !== 1 || task?.status !== "completed") {
    const error = new Error("Phase 1 Agent Engine execution did not complete.");
    error.statusCode = 422;
    throw error;
  }
  return {
    status: "completed",
    capability,
    operation,
    result: task.result,
    agentEngine: {
      summary: execution.summary,
      task: { id: task.id, agent: task.agent, status: task.status }
    },
    executionStarted: true,
    externalSideEffects: false
  };
}
