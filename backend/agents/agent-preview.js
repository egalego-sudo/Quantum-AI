import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { TaskPlanningEngine } from "./agent-engine.js";

const PLAN_TTL_MS = 10 * 60 * 1000;
const MAX_ACTIVE_PLANS = 500;
const plans = new Map();
const audit = [];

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
 * Creates a data-only preview. No agent handler or device tool is invoked here.
 * Confirmation is a server-side acknowledgement only, never task execution.
 */
export function createAgentPreview({ request, planText, deviceId }, now = Date.now()) {
  const safeRequest = text(request, 500, "request");
  const safePlanText = text(planText, 12_000, "planText");
  const owner = text(deviceId, 80, "deviceId");
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(owner)) fail("deviceId format is invalid.");
  prune(now);
  const normalizedTasks = new TaskPlanningEngine({ maxTasks: 1 }).plan([{
    id: "human-review",
    agent: "human-review",
    description: safeRequest,
    input: { planText: safePlanText }
  }]);
  const canonical = JSON.stringify({ request: safeRequest, tasks: normalizedTasks.map(({ id, agent, description, dependsOn, input }) => ({ id, agent, description, dependsOn, input })) });
  const planHash = hash(canonical);
  const planId = randomUUID();
  const expiresAt = now + PLAN_TTL_MS;
  plans.set(planId, { planId, planHash, owner, request: safeRequest, planText: safePlanText, tasks: normalizedTasks, expiresAt, status: "preview" });
  record("preview_created");
  return {
    planId,
    planHash,
    status: "preview",
    request: safeRequest,
    planText: safePlanText,
    tasks: normalizedTasks.map(({ id, agent, description, dependsOn }) => ({ id, agent, description, dependsOn })),
    expiresAt: new Date(expiresAt).toISOString(),
    requiresConfirmation: true,
    executionStarted: false
  };
}

export function confirmAgentPreview({ planId, planHash, deviceId }, now = Date.now()) {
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
  if (plan.status !== "preview") fail("Preview has already been confirmed.", 409);
  plan.status = "confirmed";
  plan.confirmedAt = now;
  record("preview_confirmed");
  return {
    planId: plan.planId,
    planHash: plan.planHash,
    status: "confirmed",
    confirmedAt: new Date(now).toISOString(),
    executionStarted: false,
    message: "User confirmation recorded. No task or device action was executed."
  };
}

// Deliberately expose only aggregate audit counts, never device identifiers or plan text.
export function agentPreviewDiagnostics() {
  return { activePreviews: plans.size, auditEvents: audit.length };
}
