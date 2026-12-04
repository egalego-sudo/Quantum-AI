const SCHEMA_VERSION = 1;
const MAX_JSON_BYTES = 16_384;
const MAX_TASKS = 8;
const ID_PATTERN = /^[a-z][a-z0-9_-]{0,39}$/;
const ALLOWED_PLAN_KEYS = new Set(["schemaVersion", "goal", "tasks"]);
const ALLOWED_TASK_KEYS = new Set(["id", "title", "description", "dependsOn", "expectedOutput"]);

function object(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
    throw new TypeError(label + " must be a plain object.");
  }
}

function exactKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) throw new TypeError(label + " contains unsupported field: " + key);
  }
}

function boundedString(value, label, max) {
  if (typeof value !== "string") throw new TypeError(label + " must be text.");
  const result = value.trim();
  if (!result || result.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(result)) {
    throw new TypeError(label + " is empty, too long, or contains control characters.");
  }
  return result;
}

/**
 * Validate a versioned, data-only plan. The schema intentionally has no
 * tool, command, URL, file, permission, or execution fields.
 */
export function validateStructuredAgentPlan(input) {
  object(input, "Agent plan");
  exactKeys(input, ALLOWED_PLAN_KEYS, "Agent plan");
  if (input.schemaVersion !== SCHEMA_VERSION) {
    throw new TypeError("Unsupported agent plan schemaVersion.");
  }
  const goal = boundedString(input.goal, "Agent plan goal", 500);
  if (!Array.isArray(input.tasks) || input.tasks.length < 1 || input.tasks.length > MAX_TASKS) {
    throw new TypeError("Agent plan must contain between 1 and " + MAX_TASKS + " tasks.");
  }

  const ids = new Set();
  const tasks = input.tasks.map((task, index) => {
    object(task, "Agent plan task " + (index + 1));
    exactKeys(task, ALLOWED_TASK_KEYS, "Agent plan task");
    const id = boundedString(task.id, "Task id", 40);
    if (!ID_PATTERN.test(id) || ids.has(id)) throw new TypeError("Task IDs must be unique lowercase identifiers.");
    ids.add(id);
    const title = boundedString(task.title, "Task title", 120);
    const description = boundedString(task.description, "Task description", 1_000);
    const expectedOutput = boundedString(task.expectedOutput, "Task expectedOutput", 300);
    if (!Array.isArray(task.dependsOn) || task.dependsOn.length > MAX_TASKS) {
      throw new TypeError("Task dependsOn must be an array with at most " + MAX_TASKS + " entries.");
    }
    const dependsOn = task.dependsOn.map(value => boundedString(value, "Dependency ID", 40));
    if (new Set(dependsOn).size !== dependsOn.length || dependsOn.includes(id)) {
      throw new TypeError("Task dependencies must be unique and cannot include the task itself.");
    }
    return { id, title, description, dependsOn, expectedOutput };
  });

  const byId = new Map(tasks.map(task => [task.id, task]));
  for (const task of tasks) {
    for (const dependency of task.dependsOn) {
      if (!byId.has(dependency)) throw new TypeError("Unknown task dependency: " + dependency);
    }
  }
  const visiting = new Set();
  const visited = new Set();
  function visit(id) {
    if (visiting.has(id)) throw new TypeError("Agent plan contains a dependency cycle.");
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of byId.get(id).dependsOn) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  }
  for (const task of tasks) visit(task.id);

  return { schemaVersion: SCHEMA_VERSION, goal, tasks };
}

export function parseStructuredAgentPlanJson(raw) {
  if (typeof raw !== "string" || !raw.trim() || Buffer.byteLength(raw, "utf8") > MAX_JSON_BYTES) {
    throw new TypeError("Structured agent plan JSON is empty or exceeds the size limit.");
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new TypeError("Structured agent plan is not valid JSON.");
  }
  return validateStructuredAgentPlan(parsed);
}

export function formatStructuredAgentPlan(plan) {
  const validated = validateStructuredAgentPlan(plan);
  return [
    validated.goal,
    ...validated.tasks.map((task, index) =>
      (index + 1) + ". " + task.title + ": " + task.description +
      (task.dependsOn.length ? " (depends on " + task.dependsOn.join(", ") + ")" : "") +
      " — expected: " + task.expectedOutput
    )
  ].join("\n");
}
