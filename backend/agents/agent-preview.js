import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { AgentController, AutonomousExecutionLoop } from "./agent-engine.js";
import { formatStructuredAgentPlan, validateStructuredAgentPlan } from "./agent-plan-schema.js";

const PLAN_TTL_MS = 10 * 60 * 1000;
const MAX_ACTIVE_PLANS = 500;
// Preview state is intentionally process-local and short-lived. A backend restart
// invalidates every outstanding preview; clients must request a fresh preview.
// Do not persist confirmation tokens or device-bound plans as a side effect.
const plans = new Map();
const audit = [];

// Deterministic, side-effect-free validation agents. Model text is untrusted
// display data and is never interpreted as a tool invocation.
const agentController = new AgentController({
  executor: new AutonomousExecutionLoop({ maxSteps: 6, maxTaskTimeoutMs: 1_500 })
});
agentController.registerAgent("request_guard", async ({ task }) => {
  const request = task.input?.request;
  if (typeof request !== "string" || !request.trim() || request.length > 500) throw new TypeError("Agent request validation failed.");
  return { requestLength: request.length, valid: true };
}, { description: "Validates bounded user request data." });
agentController.registerAgent("plan_auditor", async ({ task }) => {
  const planText = task.input?.planText;
  if (typeof planText !== "string" || !planText.trim() || planText.length > 12_000) throw new TypeError("Agent plan validation failed.");
  return { planCharacters: planText.length, treatedAsUntrustedData: true };
}, { description: "Checks plan bounds without interpreting instructions as tools." });
agentController.registerAgent("action_guard", async ({ task }) => {
  const action = task.input?.action;
  const allowed = new Set(["manual_review", "open_url", "dial_number", "compose_email", "save_note"]);
  if (!action || !allowed.has(action.type) || typeof action.value !== "string") throw new TypeError("Agent action policy rejected the preview.");
  return { actionType: action.type, requiresSystemConfirmation: action.requiresSystemConfirmation === true, authorizedForAndroidExecution: false };
}, { description: "Checks the fixed action allow-list; never executes device actions." });

function fail(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
}
function text(value, max, field) {
  if (typeof value !== "string") fail(field + " must be text.");
  const result = value.trim();
  if (!result || result.length > max) fail(field + " is empty or too long.");
  return result;
}
function hash(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
function safeEqual(left, right) {
  const a = Buffer.from(String(left), "utf8");
  const b = Buffer.from(String(right), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
function record(event) {
  audit.push({ event, at: new Date().toISOString() });
  if (audit.length > 1000) audit.splice(0, audit.length - 1000);
}

/**
 * Parse only explicit, narrow user commands. Never infer executable actions
 * from model-generated plan text. Unknown requests remain manual-review only.
 */
export function resolveAllowedAction(request) {
  const value = text(request, 500, "request");
  let match = value.match(/^(?:open|visit|browse|खोलो|खोलें)\s+(https?:\/\/[^\s]+)$/i);
  if (match) {
    let parsed;
    try { parsed = new URL(match[1]); } catch { fail("URL is invalid."); }
    const host = parsed.hostname.toLowerCase();
    const isIpv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
        !host || host === "localhost" || host.endsWith(".local") || isIpv4 || host.includes(":")) {
      fail("Only public HTTPS websites can be opened.");
    }
    return { type: "open_url", value: parsed.toString(), requiresSystemConfirmation: true };
  }
  match = value.match(/^(?:dial|call|डायल|कॉल)\s+([+0-9][0-9 ()-]{5,24})$/i);
  if (match) {
    const phone = match[1].replace(/[ ()-]/g, "");
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) fail("Phone number must contain 7 to 15 digits.");
    return { type: "dial_number", value: phone, requiresSystemConfirmation: true };
  }
  match = value.match(/^(?:compose email|email|ईमेल लिखें)\s+([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})$/i);
  if (match) return { type: "compose_email", value: match[1], requiresSystemConfirmation: true };
  match = value.match(/^(?:note|save note|नोट सेव करें)\s+(.+)$/i);
  if (match) return { type: "save_note", value: text(match[1], 2_000, "note"), requiresSystemConfirmation: false };
  return { type: "manual_review", value: "", requiresSystemConfirmation: true };
}

function prune(now = Date.now()) {
  for (const [id, plan] of plans) {
    if (plan.expiresAt <= now) {
      plans.delete(id);
      record("preview_expired");
    }
  }
  while (plans.size >= MAX_ACTIVE_PLANS) plans.delete(plans.keys().next().value);
}

/**
 * Creates a data-only preview. Device actions are described, not run, until
 * authenticated confirmation returns the immutable allowlisted descriptor.
 */
export function createAgentPreview({ request, planText, structuredPlan, deviceId }, now = Date.now()) {
  const safeRequest = text(request, 500, "request");
  const validatedStructuredPlan = structuredPlan == null ? null : validateStructuredAgentPlan(structuredPlan);
  const safePlanText = validatedStructuredPlan
    ? (typeof planText === "string" && planText.trim()
      ? text(planText, 12_000, "planText")
      : text(formatStructuredAgentPlan(validatedStructuredPlan), 12_000, "structuredPlan"))
    : text(planText, 12_000, "planText");
  const owner = text(deviceId, 80, "deviceId");
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(owner)) fail("deviceId format is invalid.");
  prune(now);
  const action = resolveAllowedAction(safeRequest);
  const normalizedTasks = agentController.planner.plan([
    { id: "request-check", agent: "request_guard", description: "Validate the bounded user request.", input: { request: safeRequest } },
    { id: "plan-check", agent: "plan_auditor", description: "Check the generated plan as untrusted display data.", dependsOn: ["request-check"], input: { planText: safePlanText } },
    { id: "action-policy", agent: "action_guard", description: "Validate the fixed allow-listed action descriptor.", dependsOn: ["plan-check"], input: { action } }
  ]);
  const canonical = JSON.stringify({ request: safeRequest, action, structuredPlan: validatedStructuredPlan, tasks: normalizedTasks.map(({ id, agent, description, dependsOn, input }) => ({ id, agent, description, dependsOn, input })) });
  const planHash = hash(canonical);
  const planId = randomUUID();
  const expiresAt = now + PLAN_TTL_MS;
  plans.set(planId, { planId, planHash, owner, request: safeRequest, planText: safePlanText, structuredPlan: validatedStructuredPlan, action, tasks: normalizedTasks, expiresAt, status: "preview" });
  record("preview_created");
  return {
    planId,
    planHash,
    status: "preview",
    request: safeRequest,
    planText: safePlanText,
    ...(validatedStructuredPlan ? { structuredPlan: validatedStructuredPlan } : {}),
    action,
    tasks: normalizedTasks.map(({ id, agent, description, dependsOn }) => ({ id, agent, description, dependsOn })),
    expiresAt: new Date(expiresAt).toISOString(),
    requiresConfirmation: true,
    executionStarted: false
  };
}

export async function confirmAgentPreview({ planId, planHash, deviceId }, now = Date.now()) {
  const id = text(planId, 80, "planId");
  const suppliedHash = text(planHash, 128, "planHash");
  const owner = text(deviceId, 80, "deviceId");
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(owner)) fail("deviceId format is invalid.");
  const plan = plans.get(id);
  if (!plan) fail("Preview not found or expired. Create a new preview.", 404);
  if (plan.expiresAt <= now) {
    plans.delete(id);
    record("preview_expired");
    fail("Preview expired. Create a new preview.", 410);
  }
  if (!safeEqual(plan.owner, owner)) fail("Preview belongs to another device.", 403);
  if (!safeEqual(plan.planHash, suppliedHash)) fail("Preview hash does not match.", 409);
  if (plan.status !== "preview") fail("Preview is already being confirmed or has been confirmed.", 409);
  // Lock the one-time preview before awaiting the engine to prevent replay.
  plan.status = "confirming";
  let engineResult;
  try {
    engineResult = await agentController.run(plan.tasks, { maxRetriesPerTask: 0 });
    if (engineResult.summary.completed !== plan.tasks.length || engineResult.summary.failed !== 0 ||
        engineResult.summary.blocked !== 0 || engineResult.summary.cancelled !== 0) {
      throw new Error("Agent Engine validation workflow did not complete.");
    }
  } catch {
    plan.status = "preview";
    record("engine_validation_failed");
    const failure = new Error("Agent Engine validation failed; no Android action was authorized.");
    failure.statusCode = 503;
    throw failure;
  }
  plan.status = "confirmed";
  plan.confirmedAt = now;
  record("preview_confirmed");
  record("agent_engine_validation_completed");
  return {
    planId: plan.planId,
    planHash: plan.planHash,
    status: "confirmed",
    action: plan.action,
    confirmedAt: new Date(now).toISOString(),
    executionStarted: false,
    actionAuthorized: true,
    agentEngine: {
      status: "completed",
      summary: engineResult.summary,
      tasks: engineResult.tasks.map(task => ({ id: task.id, agent: task.agent, status: task.status, result: task.result }))
    },
    message: "User confirmation recorded. The backend Agent Engine completed bounded validation; Android may now execute only the returned allowlisted action."
  };
}

// Deliberately expose only aggregate audit counts, never device identifiers or plan text.
export function agentPreviewDiagnostics() {
  return { activePreviews: plans.size, auditEvents: audit.length };
}
